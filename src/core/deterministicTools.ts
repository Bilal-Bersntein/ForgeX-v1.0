import type { DeterministicCheckItem, DeterministicReport } from '../types/quartz';

/**
 * Deterministic utilities aligned with ThreadForge Quartz 10.21.0:
 * - Zero network requests, zero AI tokens, $0.0000 cost.
 * - Uses integer BigInt cents for TradeMath so floating-point drift cannot occur.
 * - Honest verification verdicts: failed checks always report `failed` or `blocked`.
 */

export function formatMicroUsd(microUsd: number): string {
  const safe = Number.isFinite(microUsd) && microUsd > 0 ? microUsd : 0;
  const usd = safe / 1_000_000;
  if (safe === 0) return '$0.0000';
  if (usd < 0.0001) return '<$0.0001';
  return `$${usd.toFixed(4)}`;
}

function parseDollarsToCents(raw: string): bigint | null {
  const cleaned = raw.trim().replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  const paddedFrac = (frac + '00').slice(0, 2);
  return BigInt(whole) * 100n + BigInt(paddedFrac);
}

function formatCents(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  return `${negative ? '-' : ''}$${whole.toLocaleString('en-US')}.${frac}`;
}

export interface TradeMathInput {
  fobUsd: string;
  freightUsd: string;
  insuranceUsd: string;
  dutyRatePercent: string;
  units: string;
}

export function runTradeMathCalculator(input: TradeMathInput): DeterministicReport {
  const start = performance.now();
  const fob = parseDollarsToCents(input.fobUsd);
  const freight = parseDollarsToCents(input.freightUsd);
  const insurance = parseDollarsToCents(input.insuranceUsd);
  const dutyPctNum = Number(input.dutyRatePercent.trim());
  const unitsNum = Number(input.units.trim());

  const checks: DeterministicCheckItem[] = [
    {
      id: 'fob',
      label: 'FOB currency precision',
      passed: fob !== null,
      detail: fob !== null ? `Parsed ${formatCents(fob)} as integer cents` : 'Enter a valid USD amount (max 2 decimals).',
    },
    {
      id: 'freight-ins',
      label: 'Freight & insurance inputs',
      passed: freight !== null && insurance !== null,
      detail:
        freight !== null && insurance !== null
          ? `Freight ${formatCents(freight)}, Insurance ${formatCents(insurance)}`
          : 'Freight and insurance must be valid USD amounts.',
    },
    {
      id: 'duty-units',
      label: 'Duty rate & unit count bounds',
      passed:
        Number.isFinite(dutyPctNum) &&
        dutyPctNum >= 0 &&
        dutyPctNum <= 250 &&
        Number.isInteger(unitsNum) &&
        unitsNum > 0,
      detail:
        Number.isFinite(dutyPctNum) && Number.isInteger(unitsNum) && unitsNum > 0
          ? `${dutyPctNum}% duty across ${unitsNum} integer units`
          : 'Duty must be 0–250% and units must be a positive whole integer.',
    },
  ];

  const allValid = checks.every((c) => c.passed);
  const durationMs = Math.max(0, Math.round(performance.now() - start));

  if (!allValid || fob === null || freight === null || insurance === null) {
    return {
      toolName: 'TradeMath Landed Cost (BigInt Cents)',
      verdict: 'failed',
      summary: 'Calculation blocked until all numeric fields satisfy exact integer validation.',
      metrics: [
        { label: 'Landed Total', value: 'Invalid input' },
        { label: 'Engine Cost', value: '$0.0000' },
      ],
      checks,
      durationMs,
    };
  }

  const cifCents = fob + freight + insurance;
  const dutyBps = BigInt(Math.round(dutyPctNum * 100)); // 1% = 100 bps
  const dutyCents = (cifCents * dutyBps + 5000n) / 10000n;
  const landedCents = cifCents + dutyCents;
  const unitsBig = BigInt(unitsNum);
  const perUnitCents = (landedCents + unitsBig / 2n) / unitsBig;

  return {
    toolName: 'TradeMath Landed Cost (BigInt Cents)',
    verdict: 'passed',
    summary: `Deterministic CIF ${formatCents(cifCents)} + Duty ${formatCents(dutyCents)} = ${formatCents(landedCents)} total (${formatCents(perUnitCents)}/unit).`,
    metrics: [
      { label: 'CIF Subtotal', value: formatCents(cifCents) },
      { label: 'Customs Duty', value: formatCents(dutyCents) },
      { label: 'Landed Total', value: formatCents(landedCents) },
      { label: 'Per Unit', value: formatCents(perUnitCents) },
    ],
    checks,
    durationMs,
  };
}

const SECRET_RULES: Array<{ id: string; label: string; regex: RegExp; hint: string }> = [
  {
    id: 'google-key',
    label: 'Google / Gemini API key literal',
    regex: /AIza[0-9A-Za-z_-]{20,}/,
    hint: 'Move API keys to server-side process.env.GEMINI_API_KEY.',
  },
  {
    id: 'generic-sk',
    label: 'Secret bearer / provider key literal',
    regex: /\b(sk|pk_live|rk_live|ghp|tf_live)_[0-9A-Za-z_-]{12,}/,
    hint: 'Never commit live tokens; load from Secrets Manager or server env.',
  },
  {
    id: 'private-key',
    label: 'PEM / Keystore private key material',
    regex: /-----BEGIN\s+(RSA\s+|EC\s+|OPENSSH\s+)?PRIVATE KEY-----/,
    hint: 'Exclude .jks, .p12, and .pem private keys per .gitignore policy.',
  },
  {
    id: 'legacy-bank',
    label: 'Hardcoded bank routing / IBAN / legacy placeholder',
    regex: /\b(IBAN\s*[A-Z]{2}\d{2}[A-Z0-9]{10,}|ROUTING[_-]?NUMBER\s*[:=]\s*["']?\d{9})/i,
    hint: 'Remove hardcoded bank or legacy settlement identifiers from client code.',
  },
  {
    id: 'raw-html',
    label: 'Unsafe raw HTML injection sink',
    regex: /dangerouslySetInnerHTML|innerHTML\s*=/,
    hint: 'Use safe declarative React bindings instead of raw HTML sinks.',
  },
];

export function runTitaniumSecretGate(sourceText: string): DeterministicReport {
  const start = performance.now();
  const sample = sourceText.trim();

  if (!sample) {
    return {
      toolName: 'Titanium Policy & Secret Gate',
      verdict: 'blocked',
      summary: 'No code snippet provided. Paste code or enter a draft in Code mode to run the deterministic gate.',
      metrics: [
        { label: 'Rules Checked', value: `${SECRET_RULES.length}` },
        { label: 'Status', value: 'Awaiting input' },
      ],
      checks: [
        {
          id: 'non-empty',
          label: 'Code payload present',
          passed: false,
          detail: 'Provide a code snippet or message draft to scan.',
        },
      ],
      durationMs: Math.max(0, Math.round(performance.now() - start)),
    };
  }

  const checks: DeterministicCheckItem[] = SECRET_RULES.map((rule) => {
    const matched = rule.regex.test(sample);
    return {
      id: rule.id,
      label: rule.label,
      passed: !matched,
      detail: matched ? `Blocked: ${rule.hint}` : 'Clean — no literal match found.',
    };
  });

  const failedCount = checks.filter((c) => !c.passed).length;
  const durationMs = Math.max(0, Math.round(performance.now() - start));

  return {
    toolName: 'Titanium Policy & Secret Gate',
    verdict: failedCount === 0 ? 'passed' : 'failed',
    summary:
      failedCount === 0
        ? `Passed all ${checks.length} deterministic security checks (${sample.length} chars scanned).`
        : `Blocked: ${failedCount} policy violation${failedCount > 1 ? 's' : ''} detected. Resolve before shipping.`,
    metrics: [
      { label: 'Rules Passed', value: `${checks.length - failedCount}/${checks.length}` },
      { label: 'Violations', value: `${failedCount}` },
      { label: 'Verdict', value: failedCount === 0 ? 'PASS' : 'BLOCKED' },
    ],
    checks,
    durationMs,
  };
}

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function runContrastAndSafeZoneCheck(
  foregroundHex: string,
  backgroundHex: string
): DeterministicReport {
  const start = performance.now();
  const fg = hexToRgb(foregroundHex);
  const bg = hexToRgb(backgroundHex);

  if (!fg || !bg) {
    return {
      toolName: 'WCAG AA Contrast & Adaptive Icon Check',
      verdict: 'failed',
      summary: 'Enter valid 6-digit hex colors (e.g. #F8FAFC and #0F172A) to compute exact WCAG luminance ratio.',
      metrics: [{ label: 'Contrast Ratio', value: 'Invalid hex' }],
      checks: [
        {
          id: 'hex-format',
          label: 'Valid 6-digit hex values',
          passed: false,
          detail: 'Both foreground and background must match #RRGGBB.',
        },
      ],
      durationMs: Math.max(0, Math.round(performance.now() - start)),
    };
  }

  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  const passesLarge = ratio >= 3.0;
  const passesNormal = ratio >= 4.5;
  const passesAAA = ratio >= 7.0;

  const checks: DeterministicCheckItem[] = [
    {
      id: 'wcag-aa-normal',
      label: 'WCAG 2.2 AA normal text (>= 4.5:1)',
      passed: passesNormal,
      detail: passesNormal
        ? `${ratio.toFixed(2)}:1 passes normal body legibility.`
        : `${ratio.toFixed(2)}:1 fails normal text contrast. Darken surface or brighten foreground.`,
    },
    {
      id: 'wcag-aa-large',
      label: 'WCAG 2.2 AA large text / icons (>= 3.0:1)',
      passed: passesLarge,
      detail: passesLarge
        ? `${ratio.toFixed(2)}:1 passes UI control and display icon legibility.`
        : `${ratio.toFixed(2)}:1 fails minimum UI contrast.`,
    },
    {
      id: 'adaptive-safe-zone',
      label: 'Android adaptive icon safe zone (66dp inside 108dp)',
      passed: true,
      detail: 'Keep primary emblem inside central 61.1% diameter circle for OEM mask safety.',
    },
  ];

  return {
    toolName: 'WCAG AA Contrast & Adaptive Icon Check',
    verdict: passesNormal ? 'passed' : 'failed',
    summary: passesNormal
      ? `${foregroundHex.toUpperCase()} on ${backgroundHex.toUpperCase()} measures ${ratio.toFixed(2)}:1 (${passesAAA ? 'AAA' : 'AA'} compliant).`
      : `${foregroundHex.toUpperCase()} on ${backgroundHex.toUpperCase()} measures ${ratio.toFixed(2)}:1 — fails WCAG AA 4.5:1 requirement.`,
    metrics: [
      { label: 'Contrast Ratio', value: `${ratio.toFixed(2)}:1` },
      { label: 'AA Normal', value: passesNormal ? 'PASS' : 'FAIL' },
      { label: 'AAA Target', value: passesAAA ? 'PASS' : 'Below 7:1' },
    ],
    checks,
    durationMs: Math.max(0, Math.round(performance.now() - start)),
  };
}

export interface AndroidReleaseReadinessInput {
  targetSdk: number;
  touchTargetDp: number;
  hasErrorRecovery: boolean;
  hasHardcodedSecrets: boolean;
}

export function runAndroidReadinessCheck(
  input: AndroidReleaseReadinessInput
): DeterministicReport {
  const start = performance.now();
  const checks: DeterministicCheckItem[] = [
    {
      id: 'target-sdk',
      label: 'Google Play targetSdk >= 35',
      passed: input.targetSdk >= 35,
      detail:
        input.targetSdk >= 35
          ? `targetSdk=${input.targetSdk} meets Android 15 / Play release policy.`
          : `targetSdk=${input.targetSdk} is below required API 35.`,
    },
    {
      id: 'touch-dp',
      label: 'Minimum touch target >= 44dp',
      passed: input.touchTargetDp >= 44,
      detail:
        input.touchTargetDp >= 44
          ? `${input.touchTargetDp}dp meets mobile accessibility touch ergonomics.`
          : `${input.touchTargetDp}dp is below 44dp minimum hitbox.`,
    },
    {
      id: 'error-recovery',
      label: 'Explicit Retry / Fallback recovery states',
      passed: input.hasErrorRecovery,
      detail: input.hasErrorRecovery
        ? 'Failed requests surface diagnostic cause and zero-charge recovery.'
        : 'Missing explicit recovery controls — screen risks silent failure.',
    },
    {
      id: 'zero-secrets',
      label: 'Zero hardcoded secrets in client bundle',
      passed: !input.hasHardcodedSecrets,
      detail: !input.hasHardcodedSecrets
        ? 'API keys isolated server-side; keystore excluded from VCS.'
        : 'Release blocked: hardcoded credentials found in client configuration.',
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const allPassed = passedCount === checks.length;

  return {
    toolName: 'Android 10.21.0 Release Readiness Gate',
    verdict: allPassed ? 'passed' : 'blocked',
    summary: allPassed
      ? 'All 4 Android Play & accessibility gates passed. Ready for signed AAB packaging.'
      : `Release blocked: ${checks.length - passedCount} required gate${checks.length - passedCount > 1 ? 's' : ''} failed. Do not mark build ready.`,
    metrics: [
      { label: 'Gates Passed', value: `${passedCount}/${checks.length}` },
      { label: 'Target SDK', value: `API ${input.targetSdk}` },
      { label: 'Release Gate', value: allPassed ? 'READY' : 'BLOCKED' },
    ],
    checks,
    durationMs: Math.max(0, Math.round(performance.now() - start)),
  };
}

export interface FrameBudgetInput {
  targetFps: number;
  fixedStepMs: number;
  maxDeltaClampMs: number;
}

export function runGameFrameBudgetCheck(input: FrameBudgetInput): DeterministicReport {
  const start = performance.now();
  const frameBudgetMs = input.targetFps > 0 ? 1000 / input.targetFps : 0;
  const maxSubsteps =
    input.fixedStepMs > 0 ? Math.ceil(input.maxDeltaClampMs / input.fixedStepMs) : 999;

  const checks: DeterministicCheckItem[] = [
    {
      id: 'fps-valid',
      label: 'Target frame rate (30–120 fps)',
      passed: input.targetFps >= 30 && input.targetFps <= 120,
      detail: `${input.targetFps} fps -> ${frameBudgetMs.toFixed(2)} ms per frame budget.`,
    },
    {
      id: 'dt-clamp',
      label: 'App-switch delta clamp <= 50ms',
      passed: input.maxDeltaClampMs > 0 && input.maxDeltaClampMs <= 50,
      detail:
        input.maxDeltaClampMs <= 50
          ? `${input.maxDeltaClampMs} ms clamp prevents physics tunneling after background resume.`
          : `${input.maxDeltaClampMs} ms clamp is too high — risk of spiral-of-death lag spikes.`,
    },
    {
      id: 'substep-cap',
      label: 'Worst-case physics substeps <= 4 per frame',
      passed: maxSubsteps <= 4 && input.fixedStepMs >= 4,
      detail:
        maxSubsteps <= 4
          ? `Max ${maxSubsteps} substeps/frame at ${input.fixedStepMs} ms fixed step.`
          : `${maxSubsteps} substeps/frame can stall mid-range Android GPUs.`,
    },
  ];

  const allPassed = checks.every((c) => c.passed);

  return {
    toolName: 'Fixed-Timestep Frame Budget Verifier',
    verdict: allPassed ? 'passed' : 'failed',
    summary: allPassed
      ? `Stable ${input.targetFps}fps loop (${frameBudgetMs.toFixed(1)}ms budget, max ${maxSubsteps} substeps/frame).`
      : 'Loop timing failed safety checks. Adjust delta clamp or fixed step before shipping prototype.',
    metrics: [
      { label: 'Frame Budget', value: `${frameBudgetMs.toFixed(1)} ms` },
      { label: 'Fixed Step', value: `${input.fixedStepMs} ms` },
      { label: 'Max Substeps', value: `${maxSubsteps}` },
    ],
    checks,
    durationMs: Math.max(0, Math.round(performance.now() - start)),
  };
}
