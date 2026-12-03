export interface QuartzDomainBoundary {
  id: 'official' | 'live' | 'cloud';
  domain: string;
  role: string;
  summary: string;
  responsibilities: string[];
  installerPath: string;
}

export const QUARTZ_RELEASE_META = {
  productName: 'FORGEX v1.0',
  versionName: '10.21.0',
  versionCode: 10210,
  targetSdk: 35,
  minSdk: 26,
  kernelProtocol: 'Titanium-Rust v1.100',
  ownerPolicyKeyId: 'fecef81a7f13b2de',
  installerBasePath: '/downloads/quartz/',
  apkFilename: 'threadforge-quartz-10.21.0-universal.apk',
  aabFilename: 'threadforge-quartz-10.21.0-release.aab',
} as const;

export const QUARTZ_DOMAINS: QuartzDomainBoundary[] = [
  {
    id: 'official',
    domain: 'threadforgeofficial.com',
    role: 'Parent Hub & Core Operational Suite',
    summary:
      'Primary brand home, 20 Core Operational Desks, 57 deterministic calculators, and canonical Android installer distribution.',
    responsibilities: [
      'Canonical product hub & documentation',
      'Core Operational Desks & deterministic TradeMath suite',
      'Verified Android APK / checksums under /downloads/quartz/',
    ],
    installerPath: 'https://threadforgeofficial.com/downloads/quartz/',
  },
  {
    id: 'live',
    domain: 'threadforge.live',
    role: 'Commercial SaaS, Credits & BYOK Gateway',
    summary:
      'Managed multi-model routing, zero-charge-on-failure credit metering, AES-256-GCM BYOK vault, and commercial tenant delivery.',
    responsibilities: [
      'Managed /api/quartz/* streaming, grounded search & media specs',
      'Deterministic micro-USD credit ledger & zero-charge failure guardrails',
      'Commercial installer mirror under /downloads/quartz/',
    ],
    installerPath: 'https://threadforge.live/downloads/quartz/',
  },
  {
    id: 'cloud',
    domain: 'threadforge.cloud',
    role: 'Open-Core Runtime, Studio & Registry Primitives',
    summary:
      'Titanium-Rust kernel (v1.100), forgecore-server, Craft Forge WCAG 2.2 AA registry, and PostgreSQL 18 workspace memory.',
    responsibilities: [
      'COOP/COEP isolated browser runtimes & Craft Forge UI registry',
      'forgecore-server & titanium-mcp loopback/self-hosted runtime',
      'PostgreSQL 18 (pgvector + RLS) session & memory persistence',
    ],
    installerPath: 'https://threadforge.cloud/downloads/quartz/',
  },
];
