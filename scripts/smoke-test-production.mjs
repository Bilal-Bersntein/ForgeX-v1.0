#!/usr/bin/env node
/**
 * ThreadForge Quartz — Phase 3 End-to-End Smoke Test Runner
 *
 * Usage:
 *   node scripts/smoke-test-production.mjs --target local   # Tests http://127.0.0.1:3000
 *   node scripts/smoke-test-production.mjs --target prod    # Tests threadforgeofficial.com, threadforge.live, threadforge.cloud
 *
 * Exits non-zero if any required assertion fails. Never fakes passes.
 */

const args = process.argv.slice(2);
const targetIdx = args.indexOf('--target');
const target = targetIdx !== -1 && args[targetIdx + 1] ? args[targetIdx + 1] : 'local';

const checks = [];

async function runCheck(name, fn) {
  const start = Date.now();
  try {
    const detail = await fn();
    checks.push({ name, status: 'PASS', ms: Date.now() - start, detail });
  } catch (err) {
    checks.push({
      name,
      status: 'FAIL',
      ms: Date.now() - start,
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function testLocal() {
  const base = process.env.QUARTZ_LOCAL_URL || 'http://127.0.0.1:3000';

  await runCheck('GET /api/health', async () => {
    const res = await fetchWithTimeout(`${base}/api/health`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data.ok) throw new Error('ok !== true');
    return `version=${data.version}, model=${data.model}, geminiConfigured=${data.geminiConfigured}`;
  });

  await runCheck('GET /api/auth/me', async () => {
    const res = await fetchWithTimeout(`${base}/api/auth/me`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return `entitlementMode=${data.entitlementMode}, surface=${data.surface}`;
  });

  await runCheck('GET /api/quartz/license (fecef81a7f13b2de + zero-charge)', async () => {
    const res = await fetchWithTimeout(`${base}/api/quartz/license`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.policyKeyId !== 'fecef81a7f13b2de') {
      throw new Error(`Unexpected policyKeyId: ${data.policyKeyId}`);
    }
    if (!data.zeroChargeOnFailure) throw new Error('zeroChargeOnFailure must be true');
    return `policyKeyId=${data.policyKeyId}, spentMicroUsd=${data.sessionSpentMicroUsd}`;
  });

  await runCheck('GET /api/quartz/domains', async () => {
    const res = await fetchWithTimeout(`${base}/api/quartz/domains`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const domains = (data.domains || []).map((d) => d.domain).join(', ');
    return `domains=[${domains}]`;
  });

  await runCheck('GET /downloads/quartz/manifest.json', async () => {
    const res = await fetchWithTimeout(`${base}/downloads/quartz/manifest.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const nosniff = res.headers.get('x-content-type-options');
    const data = await res.json();
    return `versionName=${data.versionName}, signingStatus=${data.signingStatus}, nosniff=${nosniff}`;
  });

  await runCheck('POST /api/quartz/stream (0n waiver on simulated 429)', async () => {
    const before = await (await fetchWithTimeout(`${base}/api/quartz/license`)).json();
    const res = await fetchWithTimeout(`${base}/api/quartz/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: `smoke_${Date.now()}`,
        modeId: 'chat',
        prompt: 'Verify zero-charge failure path',
        simulateFault: 'rate_limit',
      }),
    });
    if (res.status !== 429) throw new Error(`Expected HTTP 429, got ${res.status}`);
    const payload = await res.json();
    if (payload.costMicroUsd !== 0 || payload.billed !== false) {
      throw new Error('Failed turn must record costMicroUsd=0 and billed=false');
    }
    const after = await (await fetchWithTimeout(`${base}/api/quartz/license`)).json();
    if (after.sessionSpentMicroUsd !== before.sessionSpentMicroUsd) {
      throw new Error('Session spend increased on failed request');
    }
    return `HTTP 429 classified (${payload.category}), charged=$0.0000`;
  });
}

async function testProd() {
  for (const domain of ['threadforgeofficial.com', 'threadforge.live', 'threadforge.cloud']) {
    await runCheck(`HTTPS Redirect: ${domain}`, async () => {
      const res = await fetchWithTimeout(`http://${domain}`, { redirect: 'manual' });
      const loc = res.headers.get('location') || '';
      if (![301, 302, 308].includes(res.status) || !loc.startsWith('https://')) {
        throw new Error(`Expected HTTPS redirect, got HTTP ${res.status} (${loc})`);
      }
      return `HTTP ${res.status} -> ${loc}`;
    });
  }

  await runCheck('COOP/COEP Headers: https://threadforge.cloud', async () => {
    const res = await fetchWithTimeout('https://threadforge.cloud', { method: 'HEAD' });
    const coop = res.headers.get('cross-origin-opener-policy');
    const coep = res.headers.get('cross-origin-embedder-policy');
    if (coop !== 'same-origin' || coep !== 'credentialless') {
      throw new Error(`Expected COOP=same-origin & COEP=credentialless, got COOP=${coop}, COEP=${coep}`);
    }
    return `COOP=${coop}, COEP=${coep}`;
  });

  await runCheck('Asset Links: https://threadforgeofficial.com/.well-known/assetlinks.json', async () => {
    const res = await fetchWithTimeout('https://threadforgeofficial.com/.well-known/assetlinks.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const json = JSON.parse(text);
    if (!text.includes('com.threadforge.quartz')) {
      throw new Error('Missing com.threadforge.quartz package_name');
    }
    if (text.includes('REPLACE_WITH') || text.includes('<PLAY_APP_SIGNING_SHA256>')) {
      throw new Error('SHA-256 placeholder still present');
    }
    return `Valid JSON entries=${Array.isArray(json) ? json.length : 1}`;
  });

  await runCheck('Gateway Health: https://threadforge.live/api/health', async () => {
    const res = await fetchWithTimeout('https://threadforge.live/api/health');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return `ok=${data.ok}, version=${data.version}`;
  });

  await runCheck('Auth Session Contract: https://threadforge.live/api/auth/me', async () => {
    const res = await fetchWithTimeout('https://threadforge.live/api/auth/me');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return `entitlementMode=${data.entitlementMode}, oidcIssuerConfigured=${data.oidcIssuerConfigured}`;
  });

  await runCheck('Owner Policy Key: https://threadforge.live/api/quartz/license', async () => {
    const res = await fetchWithTimeout('https://threadforge.live/api/quartz/license');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.policyKeyId !== 'fecef81a7f13b2de') {
      throw new Error(`Unexpected policyKeyId: ${data.policyKeyId}`);
    }
    return `policyKeyId=${data.policyKeyId}, zeroChargeOnFailure=${data.zeroChargeOnFailure}`;
  });

  await runCheck('Installer Manifest: https://threadforge.live/downloads/quartz/manifest.json', async () => {
    const res = await fetchWithTimeout('https://threadforge.live/downloads/quartz/manifest.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return `versionName=${data.versionName}, signingStatus=${data.signingStatus}`;
  });

  await runCheck('ForgeCore Proxy: https://threadforge.live/forgecore/', async () => {
    const res = await fetchWithTimeout('https://threadforge.live/forgecore/', { method: 'HEAD' });
    if (res.status >= 500) throw new Error(`Upstream HTTP ${res.status}`);
    return `Reachable (HTTP ${res.status})`;
  });
}

if (target === 'prod') {
  await testProd();
} else {
  await testLocal();
}

console.log(`\nThreadForge Quartz — Smoke Test Results (target: ${target})`);
console.log('------------------------------------------------------------');
let failCount = 0;
for (const c of checks) {
  if (c.status === 'FAIL') failCount += 1;
  console.log(`[${c.status}] ${c.name} (${c.ms}ms) -> ${c.detail}`);
}
console.log('------------------------------------------------------------');
console.log(`Verdict: ${failCount === 0 ? 'GO (All checks passed)' : `NO-GO (${failCount} failed)`}\n`);

if (failCount > 0) {
  process.exit(1);
}
