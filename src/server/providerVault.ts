import type { VaultProviderId, VaultProviderStatus, VaultTestResult } from '../types/quartz.ts';

interface VaultProviderDefinition {
  id: VaultProviderId;
  label: string;
  envVars: string[];
  baseUrlEnvVar?: string;
  defaultBaseUrl: string;
  supportsBaseUrlOverride: boolean;
  allowLocalHttp?: boolean;
}

interface RuntimeVaultEntry {
  apiKey?: string;
  baseUrl?: string;
  lastTestedAt?: number;
  lastTestOk?: boolean;
  lastTestStatus?: number;
  lastTestMessage?: string;
}

export const VAULT_PROVIDER_DEFS: Record<VaultProviderId, VaultProviderDefinition> = {
  openai: {
    id: 'openai',
    label: 'OpenAI',
    envVars: ['OPENAI_API_KEY'],
    baseUrlEnvVar: 'OPENAI_BASE_URL',
    defaultBaseUrl: 'https://api.openai.com/v1',
    supportsBaseUrlOverride: true,
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    envVars: ['ANTHROPIC_API_KEY'],
    baseUrlEnvVar: 'ANTHROPIC_BASE_URL',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    supportsBaseUrlOverride: false,
  },
  gemini: {
    id: 'gemini',
    label: 'Google (Gemini)',
    envVars: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
    defaultBaseUrl: 'https://generativelanguage.googleapis.com',
    supportsBaseUrlOverride: false,
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    envVars: ['OPENROUTER_API_KEY'],
    baseUrlEnvVar: 'OPENROUTER_BASE_URL',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    supportsBaseUrlOverride: true,
  },
  nvidia: {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    envVars: ['NVIDIA_API_KEY'],
    baseUrlEnvVar: 'NVIDIA_BASE_URL',
    defaultBaseUrl: 'https://integrate.api.nvidia.com/v1',
    supportsBaseUrlOverride: true,
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama (Local & Cloud)',
    envVars: ['OLLAMA_API_KEY'],
    baseUrlEnvVar: 'OLLAMA_BASE_URL',
    defaultBaseUrl: 'http://localhost:11434',
    supportsBaseUrlOverride: true,
    allowLocalHttp: true,
  },
};

export const VAULT_PROVIDER_ORDER: VaultProviderId[] = [
  'openrouter',
  'nvidia',
  'openai',
  'anthropic',
  'gemini',
  'ollama',
];

const PLACEHOLDER_KEYS = new Set([
  'MY_GEMINI_API_KEY',
  'MY_OLLAMA_API_KEY',
  'YOUR_API_KEY',
  'REPLACE_ME',
]);

// Runtime keys stay strictly in server process memory (never written to plaintext disk or sent raw to browsers)
const runtimeVault = new Map<VaultProviderId, RuntimeVaultEntry>();

export function isVaultProviderId(raw: unknown): raw is VaultProviderId {
  return (
    typeof raw === 'string' &&
    Object.prototype.hasOwnProperty.call(VAULT_PROVIDER_DEFS, raw)
  );
}

export function maskSecretKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 8) return '••••••••';
  const prefix = trimmed.slice(0, 4);
  const suffix = trimmed.slice(-4);
  return `${prefix}••••••••${suffix}`;
}

function isPrivateOrMetadataHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host === '0.0.0.0' ||
    host === '::' ||
    host.startsWith('169.254.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80:')
  ) {
    return true;
  }
  const m172 = /^172\.(\d+)\./.exec(host);
  if (m172) {
    const octet = Number(m172[1]);
    if (octet >= 16 && octet <= 31) return true;
  }
  return false;
}

function isLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === 'host.docker.internal'
  );
}

export function validateProviderBaseUrl(
  provider: VaultProviderId,
  rawUrl: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: true, url: '' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Base URL must be a valid URL (e.g. https://api.openai.com/v1).' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Embedded URL credentials are not allowed.' };
  }
  if (isPrivateOrMetadataHost(parsed.hostname)) {
    return { ok: false, error: 'Private network and cloud metadata endpoints are blocked.' };
  }
  const def = VAULT_PROVIDER_DEFS[provider];
  if (def.allowLocalHttp) {
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: 'Only http:// and https:// endpoints are allowed.' };
    }
    if (parsed.protocol === 'http:' && !isLoopbackHost(parsed.hostname)) {
      return { ok: false, error: 'Plain HTTP is only allowed for localhost / 127.0.0.1 Ollama.' };
    }
  } else {
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: `${def.label} base URL must use HTTPS.` };
    }
    if (isLoopbackHost(parsed.hostname)) {
      return { ok: false, error: `Loopback endpoints are not allowed for ${def.label}.` };
    }
  }
  return { ok: true, url: parsed.toString().replace(/\/+$/, '') };
}

function readEnvKey(provider: VaultProviderId): string | null {
  const def = VAULT_PROVIDER_DEFS[provider];
  for (const envName of def.envVars) {
    const val = process.env[envName]?.trim();
    if (val && !PLACEHOLDER_KEYS.has(val)) {
      return val;
    }
  }
  return null;
}

export function resolveProviderKey(provider: VaultProviderId): {
  key: string | null;
  source: 'env' | 'vault' | 'missing';
} {
  const runtime = runtimeVault.get(provider);
  if (runtime?.apiKey && runtime.apiKey.trim()) {
    return { key: runtime.apiKey.trim(), source: 'vault' };
  }
  const envKey = readEnvKey(provider);
  if (envKey) {
    return { key: envKey, source: 'env' };
  }
  return { key: null, source: 'missing' };
}

export function resolveProviderBaseUrl(provider: VaultProviderId): string {
  const def = VAULT_PROVIDER_DEFS[provider];
  const runtime = runtimeVault.get(provider);
  if (runtime?.baseUrl) {
    return runtime.baseUrl;
  }
  if (def.baseUrlEnvVar) {
    const envRaw = process.env[def.baseUrlEnvVar]?.trim();
    if (envRaw) {
      const validated = validateProviderBaseUrl(provider, envRaw);
      if (validated.ok && validated.url) {
        return validated.url;
      }
    }
  }
  return def.defaultBaseUrl;
}

export function updateVaultProvider(params: {
  provider: VaultProviderId;
  apiKey?: string;
  baseUrl?: string;
  clearKey?: boolean;
}): { ok: true; status: VaultProviderStatus } | { ok: false; error: string } {
  const { provider, apiKey, baseUrl, clearKey } = params;
  const def = VAULT_PROVIDER_DEFS[provider];
  const current = runtimeVault.get(provider) ?? {};

  if (clearKey) {
    delete current.apiKey;
    current.lastTestedAt = undefined;
    current.lastTestOk = undefined;
    current.lastTestStatus = undefined;
    current.lastTestMessage = undefined;
  } else if (typeof apiKey === 'string' && apiKey.trim().length > 0) {
    const cleaned = apiKey.trim();
    if (cleaned.length < 6 || cleaned.length > 256 || /[\r\n\0]/.test(cleaned)) {
      return {
        ok: false,
        error: 'API key must be 6–256 printable characters with no line breaks.',
      };
    }
    current.apiKey = cleaned;
  }

  if (typeof baseUrl === 'string' && def.supportsBaseUrlOverride) {
    const check = validateProviderBaseUrl(provider, baseUrl);
    if (!check.ok) {
      return { ok: false, error: check.error };
    }
    current.baseUrl = check.url || undefined;
  }

  runtimeVault.set(provider, current);
  return { ok: true, status: getVaultProviderStatus(provider) };
}

export function getVaultProviderStatus(provider: VaultProviderId): VaultProviderStatus {
  const def = VAULT_PROVIDER_DEFS[provider];
  const resolved = resolveProviderKey(provider);
  const runtime = runtimeVault.get(provider);
  return {
    id: provider,
    label: def.label,
    envVars: def.envVars,
    configured: Boolean(resolved.key),
    source: resolved.source,
    maskedKey: maskSecretKey(resolved.key),
    baseUrl: resolveProviderBaseUrl(provider),
    defaultBaseUrl: def.defaultBaseUrl,
    supportsBaseUrlOverride: def.supportsBaseUrlOverride,
    lastTestedAt: runtime?.lastTestedAt,
    lastTestOk: runtime?.lastTestOk,
    lastTestStatus: runtime?.lastTestStatus,
    lastTestMessage: runtime?.lastTestMessage,
  };
}

export function getAllVaultStatuses(): VaultProviderStatus[] {
  return VAULT_PROVIDER_ORDER.map((id) => getVaultProviderStatus(id));
}

function recordTestOutcome(provider: VaultProviderId, result: VaultTestResult) {
  const current = runtimeVault.get(provider) ?? {};
  current.lastTestedAt = result.checkedAt;
  current.lastTestOk = result.ok;
  current.lastTestStatus = result.status;
  current.lastTestMessage = result.message;
  runtimeVault.set(provider, current);
}

export async function testVaultProviderConnection(
  provider: VaultProviderId
): Promise<VaultTestResult> {
  const startedAt = Date.now();
  const { key } = resolveProviderKey(provider);
  const baseUrl = resolveProviderBaseUrl(provider);

  const finish = (ok: boolean, status: number, message: string, endpoint: string): VaultTestResult => {
    const result: VaultTestResult = {
      ok,
      provider,
      status,
      latencyMs: Date.now() - startedAt,
      message,
      endpoint,
      checkedAt: Date.now(),
    };
    recordTestOutcome(provider, result);
    return result;
  };

  if (provider !== 'ollama' && !key) {
    const envHint = VAULT_PROVIDER_DEFS[provider].envVars.join(' / ');
    return finish(
      false,
      401,
      `Missing ${envHint}. Save a key in the API Key Vault or set it in server environment.`,
      baseUrl
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    if (provider === 'openai') {
      const endpoint = `${baseUrl}/models`;
      const resp = await fetch(endpoint, {
        method: 'GET',
        headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
        signal: controller.signal,
      });
      if (resp.ok) {
        return finish(true, resp.status, 'Connected to OpenAI API (models verified).', endpoint);
      }
      if (resp.status === 401 || resp.status === 403) {
        return finish(false, resp.status, 'Invalid or unauthorized OpenAI API key.', endpoint);
      }
      if (resp.status === 429) {
        return finish(false, resp.status, 'OpenAI rate limit or quota exceeded (HTTP 429).', endpoint);
      }
      return finish(false, resp.status, `OpenAI endpoint returned HTTP ${resp.status}.`, endpoint);
    }

    if (provider === 'anthropic') {
      const endpoint = `${baseUrl}/models`;
      const resp = await fetch(endpoint, {
        method: 'GET',
        headers: {
          'x-api-key': key!,
          'anthropic-version': '2023-06-01',
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      if (resp.ok) {
        return finish(true, resp.status, 'Connected to Anthropic Claude API.', endpoint);
      }
      if (resp.status === 401 || resp.status === 403) {
        return finish(false, resp.status, 'Invalid or unauthorized Anthropic API key.', endpoint);
      }
      if (resp.status === 429) {
        return finish(false, resp.status, 'Anthropic rate limit reached (HTTP 429).', endpoint);
      }
      return finish(false, resp.status, `Anthropic API returned HTTP ${resp.status}.`, endpoint);
    }

    if (provider === 'openrouter') {
      const endpoint = `${baseUrl}/auth/key`;
      const resp = await fetch(endpoint, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: 'application/json',
          'HTTP-Referer': 'https://threadforge.live',
          'X-Title': 'FORGEX v1.0',
        },
        signal: controller.signal,
      });
      if (resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as {
          data?: { label?: string; is_free_tier?: boolean; limit_remaining?: number | null };
        };
        const tierNote = data.data?.is_free_tier ? 'Free tier active' : 'Paid credits active';
        return finish(true, resp.status, `Connected to OpenRouter (${tierNote}).`, endpoint);
      }
      if (resp.status === 401 || resp.status === 403) {
        return finish(false, resp.status, 'Invalid or revoked OpenRouter API key.', endpoint);
      }
      if (resp.status === 429) {
        return finish(false, resp.status, 'OpenRouter rate limit reached (HTTP 429).', endpoint);
      }
      return finish(false, resp.status, `OpenRouter returned HTTP ${resp.status}.`, endpoint);
    }

    if (provider === 'nvidia') {
      const endpoint = `${baseUrl}/models`;
      const resp = await fetch(endpoint, {
        method: 'GET',
        headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
        signal: controller.signal,
      });
      if (resp.ok) {
        return finish(true, resp.status, 'Connected to NVIDIA NIM API.', endpoint);
      }
      if (resp.status === 401 || resp.status === 403) {
        return finish(false, resp.status, 'Invalid or unauthorized NVIDIA NIM API key.', endpoint);
      }
      if (resp.status === 429) {
        return finish(false, resp.status, 'NVIDIA NIM rate limit reached (HTTP 429).', endpoint);
      }
      return finish(false, resp.status, `NVIDIA NIM returned HTTP ${resp.status}.`, endpoint);
    }

    if (provider === 'gemini') {
      const endpoint = `${baseUrl}/v1beta/models`;
      const resp = await fetch(endpoint, {
        method: 'GET',
        headers: {
          'x-goog-api-key': key!,
          Accept: 'application/json',
          'User-Agent': 'aistudio-build',
        },
        signal: controller.signal,
      });
      if (resp.ok) {
        return finish(true, resp.status, 'Connected to Google Gemini API.', endpoint);
      }
      if (resp.status === 400 || resp.status === 401 || resp.status === 403) {
        return finish(false, resp.status, 'Invalid or unauthorized Gemini / Google API key.', endpoint);
      }
      if (resp.status === 429) {
        return finish(false, resp.status, 'Gemini quota / rate limit reached (HTTP 429).', endpoint);
      }
      return finish(false, resp.status, `Gemini API returned HTTP ${resp.status}.`, endpoint);
    }

    // Ollama: test local daemon first, and if OLLAMA_API_KEY is present also report Cloud readiness
    const localEndpoint = `${baseUrl}/api/tags`;
    try {
      const resp = await fetch(localEndpoint, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as { models?: unknown[] };
        const count = Array.isArray(data.models) ? data.models.length : 0;
        const cloudNote = key ? ' · Ollama Cloud key configured' : '';
        return finish(
          true,
          resp.status,
          `Local Ollama online (${count} installed tags)${cloudNote}.`,
          localEndpoint
        );
      }
    } catch {
      // Local daemon not running; check if Ollama Cloud key is saved
    }

    if (key) {
      const cloudUrl = (process.env.OLLAMA_CLOUD_URL?.trim() || 'https://ollama.com/api').replace(
        /\/+$/,
        ''
      );
      const cloudEndpoint = `${cloudUrl}/tags`;
      const cloudResp = await fetch(cloudEndpoint, {
        method: 'GET',
        headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
        signal: controller.signal,
      });
      if (cloudResp.ok) {
        return finish(
          true,
          cloudResp.status,
          'Ollama Cloud connected (local daemon offline).',
          cloudEndpoint
        );
      }
      return finish(
        false,
        cloudResp.status,
        `Local Ollama offline; Ollama Cloud returned HTTP ${cloudResp.status}.`,
        cloudEndpoint
      );
    }

    return finish(
      false,
      503,
      `Local Ollama unreachable at ${baseUrl} and OLLAMA_API_KEY is not configured.`,
      localEndpoint
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    const isTimeout = msg.toLowerCase().includes('abort');
    return finish(
      false,
      isTimeout ? 504 : 503,
      isTimeout ? 'Connection test timed out after 6s.' : `Connection failed: ${msg.slice(0, 120)}`,
      baseUrl
    );
  } finally {
    clearTimeout(timer);
  }
}
