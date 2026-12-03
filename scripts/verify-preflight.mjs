#!/usr/bin/env node
/**
 * ThreadForge Quartz — Phase 1 Local Preflight & Security Gate
 *
 * Verifies:
 *  1. .gitignore protects .env, .keys-local/, and keystore/private-key extensions
 *  2. Zero secret literals or private key blocks in tracked source directories
 *  3. No duplicate apps/official-web/.well-known/assetlinks.json
 *  4. Honest status of canonical /.well-known/assetlinks.json, .keys-local/, and .env (12-value check)
 *
 * Never prints secret values or fabricates passes.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

const SECRET_PATTERNS = [
  { name: 'Google API key literal', regex: /AIza[0-9A-Za-z_-]{20,}/ },
  { name: 'Private key PEM block', regex: /-----BEGIN\s+(RSA\s+|EC\s+|OPENSSH\s+)?PRIVATE KEY-----/ },
  { name: 'Provider secret token', regex: /\b(sk|pk_live|rk_live|ghp|tf_live)_[0-9A-Za-z_-]{12,}/ },
];

const results = [];
let hardFailures = 0;

function record(gate, status, detail) {
  results.push({ gate, status, detail });
  if (status === 'FAIL') hardFailures += 1;
}

// 1. Check .gitignore rules
const gitignorePath = path.join(ROOT, '.gitignore');
if (fs.existsSync(gitignorePath)) {
  const gitignore = fs.readFileSync(gitignorePath, 'utf8');
  const hasEnv = /^\.env\*?$/m.test(gitignore);
  const hasKeysLocal = /^\.keys-local\/?$/m.test(gitignore);
  const hasJks = /^\*\.jks$/m.test(gitignore);
  if (hasEnv && hasKeysLocal && hasJks) {
    record('gitignore-hygiene', 'PASS', '.gitignore blocks .env*, .keys-local/, and *.jks');
  } else {
    record(
      'gitignore-hygiene',
      'FAIL',
      `Missing ignore entries (env:${hasEnv}, .keys-local:${hasKeysLocal}, *.jks:${hasJks})`
    );
  }
} else {
  record('gitignore-hygiene', 'FAIL', '.gitignore file is missing');
}

// 2. Scan source trees for hardcoded secrets
function scanDir(dirPath, hits = []) {
  if (!fs.existsSync(dirPath)) return hits;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git', '.keys-local', 'build'].includes(entry.name)) continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      scanDir(full, hits);
    } else if (/\.(ts|tsx|js|mjs|kt|kts|json|xml|conf|sh|ps1|md)$/.test(entry.name)) {
      const text = fs.readFileSync(full, 'utf8');
      for (const pat of SECRET_PATTERNS) {
        if (pat.regex.test(text)) {
          hits.push(`${path.relative(ROOT, full)} (${pat.name})`);
        }
      }
    }
  }
  return hits;
}

const secretHits = [
  ...scanDir(path.join(ROOT, 'src')),
  ...scanDir(path.join(ROOT, 'android')),
  ...scanDir(path.join(ROOT, 'deploy')),
  ...scanDir(path.join(ROOT, 'scripts')),
];
if (secretHits.length === 0) {
  record('secret-scan', 'PASS', 'Zero hardcoded API keys or PEM private keys found in src/android/deploy/scripts');
} else {
  record('secret-scan', 'FAIL', `Potential secret literals detected: ${secretHits.join(', ')}`);
}

// 3. Duplicate assetlinks.json check
const duplicateAssetlinks = path.join(ROOT, 'apps', 'official-web', '.well-known', 'assetlinks.json');
if (fs.existsSync(duplicateAssetlinks)) {
  record('duplicate-assetlinks', 'FAIL', 'Duplicate apps/official-web/.well-known/assetlinks.json still exists — remove it');
} else {
  record('duplicate-assetlinks', 'PASS', 'No duplicate apps/official-web/.well-known/assetlinks.json present');
}

// 4. Canonical assetlinks.json check (PENDING if not yet populated with real SHA-256)
const canonicalAssetlinks = path.join(ROOT, 'public', '.well-known', 'assetlinks.json');
const SHA256_FINGERPRINT_RE = /^([0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}$/;
if (!fs.existsSync(canonicalAssetlinks)) {
  record(
    'canonical-assetlinks',
    'PENDING',
    'public/.well-known/assetlinks.json not yet created with <PLAY_APP_SIGNING_SHA256>'
  );
} else {
  try {
    const raw = fs.readFileSync(canonicalAssetlinks, 'utf8');
    const parsed = JSON.parse(raw);
    const entry = Array.isArray(parsed) ? parsed[0] : null;
    const pkg = entry?.target?.package_name;
    const fingerprints = Array.isArray(entry?.target?.sha256_cert_fingerprints)
      ? entry.target.sha256_cert_fingerprints
      : [];
    const hasPlaceholder = raw.includes('REPLACE_WITH') || raw.includes('<PLAY_APP_SIGNING_SHA256>');
    const allValidSha256 =
      fingerprints.length > 0 && fingerprints.every((fp) => typeof fp === 'string' && SHA256_FINGERPRINT_RE.test(fp));

    if (hasPlaceholder) {
      record('canonical-assetlinks', 'PENDING', 'Canonical assetlinks.json still contains SHA-256 placeholder');
    } else if (pkg !== 'com.threadforge.quartz') {
      record('canonical-assetlinks', 'FAIL', `Expected package_name com.threadforge.quartz, got ${pkg}`);
    } else if (!allValidSha256) {
      record('canonical-assetlinks', 'FAIL', 'sha256_cert_fingerprints must contain valid 32-byte AA:BB:... SHA-256 fingerprint(s)');
    } else {
      record('canonical-assetlinks', 'PASS', 'Canonical assetlinks.json valid for com.threadforge.quartz');
    }
  } catch (err) {
    record('canonical-assetlinks', 'FAIL', `Invalid JSON in assetlinks.json: ${err.message}`);
  }
}

// 5. Local .env and .keys-local/ readiness (honest PENDING on CI/preview environments)
const envPath = path.join(ROOT, '.env');
if (!fs.existsSync(envPath)) {
  record('local-env', 'PENDING', '.env not present in this environment (populate 12 values locally before release)');
} else {
  const lines = fs
    .readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Za-z_][A-Za-z0-9_]*=.+/.test(l) && !/(CHANGE_ME|MY_|REPLACE_)/.test(l));
  record(
    'local-env',
    lines.length >= 12 ? 'PASS' : 'PENDING',
    `${lines.length} non-placeholder .env entries detected (target: 12)`
  );
}

const keysLocalDir = path.join(ROOT, '.keys-local');
const hasKeystore =
  fs.existsSync(keysLocalDir) &&
  fs.readdirSync(keysLocalDir).some((f) => /\.(jks|keystore|p12)$/.test(f));
record(
  'android-keystore',
  hasKeystore ? 'PASS' : 'PENDING',
  hasKeystore ? 'Release keystore detected inside .keys-local/' : 'Place release keystore in .keys-local/ before building signed .aab'
);

// Print structured Go/No-Go preflight table
const strictMode = process.argv.includes('--strict');
console.log('\nThreadForge Quartz — Phase 1 Preflight Gate');
console.log('-------------------------------------------');
for (const r of results) {
  console.log(`[${r.status.padEnd(7)}] ${r.gate.padEnd(22)} ${r.detail}`);
}
console.log('-------------------------------------------');
const pendingCount = results.filter((r) => r.status === 'PENDING').length;
const passCount = results.length - hardFailures - pendingCount;
console.log(`Summary: ${passCount} PASS, ${pendingCount} PENDING, ${hardFailures} FAIL${strictMode ? ' (strict GO mode)' : ''}\n`);

if (hardFailures > 0 || (strictMode && pendingCount > 0)) {
  process.exit(1);
}
