import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileCode2,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { NEMOTRON_LLMS_TXT_URL } from '../../config/models';
import {
  fetchNemotronLlmsTxtRef,
  fetchVaultStatus,
  saveVaultProviderKey,
  testVaultProvider,
} from '../../services/quartzApiClient';
import type {
  LlmsTxtReferenceResponse,
  VaultProviderId,
  VaultProviderStatus,
} from '../../types/quartz';

interface ApiKeyVaultPanelProps {
  attachNemotronLlmsTxt: boolean;
  onToggleAttachNemotronLlmsTxt: (next: boolean) => void;
  onVaultChanged: () => void;
}

const PROVIDER_HINTS: Record<
  VaultProviderId,
  { subtitle: string; keyPlaceholder: string; tierNote: string }
> = {
  openrouter: {
    subtitle: 'Unified API for NVIDIA: Nemotron 3.5 Lightning (:free & paid), DeepSeek, Qwen3, Claude & GPT',
    keyPlaceholder: 'sk-or-v1-...',
    tierNote: 'Free & Paid Frontier',
  },
  nvidia: {
    subtitle: 'Direct NVIDIA NIM API for Nemotron 3.5 Lightning, Super 49B, and Ultra 253B',
    keyPlaceholder: 'nvapi-...',
    tierNote: 'Free Dev Credits & Enterprise',
  },
  openai: {
    subtitle: 'GPT-5, GPT-4.1 Mini, and o3 (supports OpenAI-compatible HTTPS base URL override)',
    keyPlaceholder: 'sk-...',
    tierNote: 'Paid Frontier',
  },
  anthropic: {
    subtitle: 'Claude Sonnet 4.5, Claude Opus 4.1, and Claude Haiku 4.5 via Messages API',
    keyPlaceholder: 'sk-ant-...',
    tierNote: 'Paid Frontier',
  },
  gemini: {
    subtitle: 'Google Gemini API (GEMINI_API_KEY / GOOGLE_API_KEY) for Free & Paid Frontier tiers',
    keyPlaceholder: 'AIza...',
    tierNote: 'Free Preview + Paid Frontier',
  },
  ollama: {
    subtitle: 'Local Ollama host (http://localhost:11434) and optional Ollama Cloud bearer token',
    keyPlaceholder: 'Optional OLLAMA_API_KEY for cloud',
    tierNote: 'Local $0.00 + Cloud',
  },
};

export function ApiKeyVaultPanel({
  attachNemotronLlmsTxt,
  onToggleAttachNemotronLlmsTxt,
  onVaultChanged,
}: ApiKeyVaultPanelProps) {
  const [providers, setProviders] = useState<VaultProviderStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyDrafts, setKeyDrafts] = useState<Partial<Record<VaultProviderId, string>>>({});
  const [baseUrlDrafts, setBaseUrlDrafts] = useState<Partial<Record<VaultProviderId, string>>>({});
  const [busyProvider, setBusyProvider] = useState<VaultProviderId | null>(null);
  const [testingProvider, setTestingProvider] = useState<VaultProviderId | null>(null);
  const [feedbackByProvider, setFeedbackByProvider] = useState<
    Partial<Record<VaultProviderId, { ok: boolean; text: string }>>
  >({});

  // Nemotron llms.txt reference state
  const [llmsRef, setLlmsRef] = useState<LlmsTxtReferenceResponse | null>(null);
  const [loadingLlms, setLoadingLlms] = useState(false);
  const [showLlmsBody, setShowLlmsBody] = useState(false);

  const loadVault = useCallback(async () => {
    setLoading(true);
    const res = await fetchVaultStatus();
    if (res?.ok) {
      setProviders(res.providers);
      setBaseUrlDrafts((prev) => {
        const next = { ...prev };
        for (const p of res.providers) {
          if (next[p.id] === undefined) {
            next[p.id] = p.baseUrl;
          }
        }
        return next;
      });
    }
    setLoading(false);
  }, []);

  const loadLlmsTxt = useCallback(async (forceRefresh = false) => {
    setLoadingLlms(true);
    const data = await fetchNemotronLlmsTxtRef(forceRefresh);
    if (data) setLlmsRef(data);
    setLoadingLlms(false);
  }, []);

  useEffect(() => {
    void loadVault();
    void loadLlmsTxt(false);
  }, [loadVault, loadLlmsTxt]);

  const handleSave = async (provider: VaultProviderStatus) => {
    const rawKey = (keyDrafts[provider.id] ?? '').trim();
    const rawBaseUrl = provider.supportsBaseUrlOverride
      ? (baseUrlDrafts[provider.id] ?? provider.baseUrl).trim()
      : undefined;

    if (!rawKey && rawBaseUrl === provider.baseUrl) {
      setFeedbackByProvider((prev) => ({
        ...prev,
        [provider.id]: {
          ok: false,
          text: 'Enter a new API key or update the endpoint URL before saving.',
        },
      }));
      return;
    }

    setBusyProvider(provider.id);
    const res = await saveVaultProviderKey({
      provider: provider.id,
      apiKey: rawKey || undefined,
      baseUrl: rawBaseUrl,
    });
    setBusyProvider(null);

    if (!res.ok) {
      setFeedbackByProvider((prev) => ({
        ...prev,
        [provider.id]: { ok: false, text: res.error || 'Failed to save provider settings.' },
      }));
      return;
    }

    if (res.providers) {
      setProviders(res.providers);
    }
    // Clear plaintext input immediately after saving on server
    setKeyDrafts((prev) => ({ ...prev, [provider.id]: '' }));
    setFeedbackByProvider((prev) => ({
      ...prev,
      [provider.id]: {
        ok: true,
        text: rawKey
          ? `Saved securely on server (${res.provider?.maskedKey ?? 'masked'}).`
          : 'Endpoint updated on server.',
      },
    }));
    onVaultChanged();
  };

  const handleClearKey = async (providerId: VaultProviderId) => {
    setBusyProvider(providerId);
    const res = await saveVaultProviderKey({ provider: providerId, clearKey: true });
    setBusyProvider(null);
    if (res.ok && res.providers) {
      setProviders(res.providers);
      setKeyDrafts((prev) => ({ ...prev, [providerId]: '' }));
      setFeedbackByProvider((prev) => ({
        ...prev,
        [providerId]: {
          ok: true,
          text: 'Runtime vault key cleared (falls back to server env if set).',
        },
      }));
      onVaultChanged();
    }
  };

  const handleTest = async (providerId: VaultProviderId) => {
    setTestingProvider(providerId);
    const res = await testVaultProvider(providerId);
    setTestingProvider(null);
    if (res.providers) {
      setProviders(res.providers);
    }
    setFeedbackByProvider((prev) => ({
      ...prev,
      [providerId]: {
        ok: res.ok,
        text: `${res.message} (HTTP ${res.status} · ${res.latencyMs}ms)`,
      },
    }));
    onVaultChanged();
  };

  return (
    <div className="space-y-6">
      {/* Security Guarantee Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-4">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--q-accent)]" aria-hidden="true" />
        <div className="min-w-0 flex-1 text-xs leading-relaxed text-[var(--q-fg-muted)]">
          <p className="font-semibold text-[var(--q-fg)]">
            Server-Side Multi-Provider API Key Vault
          </p>
          <p className="mt-1">
            Keys saved here stay strictly in server memory (or server environment variables in{' '}
            <code className="font-mono text-[var(--q-fg)]">.env</code>), are never stored in browser
            storage or client bundles, and are always masked after saving. Free &amp; local models
            work immediately; add provider keys below to unlock Paid Frontier models.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadVault()}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--q-border)] text-[var(--q-fg-subtle)] transition-colors hover:border-[var(--q-accent)] hover:text-[var(--q-fg)]"
          aria-label="Refresh vault status"
          title="Refresh provider status"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
        </button>
      </div>

      {/* Provider Cards */}
      <div className="space-y-3">
        {providers.map((prov) => {
          const hint = PROVIDER_HINTS[prov.id];
          const isBusy = busyProvider === prov.id;
          const isTesting = testingProvider === prov.id;
          const feedback = feedbackByProvider[prov.id];

          const statusTone =
            prov.source === 'vault'
              ? 'text-emerald-400 border-emerald-500/35 bg-emerald-500/10'
              : prov.source === 'env'
                ? 'text-cyan-300 border-cyan-500/35 bg-cyan-500/10'
                : 'text-[var(--q-fg-subtle)] border-[var(--q-border)] bg-[var(--q-canvas)]';

          const statusLabel =
            prov.source === 'vault'
              ? 'Vault Active'
              : prov.source === 'env'
                ? 'Env Configured'
                : 'Not Set';

          return (
            <div
              key={prov.id}
              className="rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <KeyRound className="h-3.5 w-3.5 text-[var(--q-accent)]" aria-hidden="true" />
                    <h4 className="text-sm font-semibold text-[var(--q-fg)]">{prov.label}</h4>
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium ${statusTone}`}
                    >
                      {statusLabel}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--q-fg-subtle)]">
                      {hint.tierNote}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--q-fg-subtle)]">{hint.subtitle}</p>
                </div>

                {prov.maskedKey && (
                  <span
                    className="rounded-md border border-[var(--q-border-subtle)] bg-[var(--q-canvas)] px-2 py-1 font-mono text-[11px] text-[var(--q-fg-muted)]"
                    title={`Masked key (${prov.envVars.join(' / ')})`}
                  >
                    {prov.maskedKey}
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className={prov.supportsBaseUrlOverride ? '' : 'sm:col-span-2'}>
                  <label
                    htmlFor={`vault-key-${prov.id}`}
                    className="block font-mono text-[10px] uppercase tracking-wider text-[var(--q-fg-subtle)]"
                  >
                    {prov.envVars.join(' / ')}
                  </label>
                  <input
                    id={`vault-key-${prov.id}`}
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    value={keyDrafts[prov.id] ?? ''}
                    onChange={(e) =>
                      setKeyDrafts((prev) => ({ ...prev, [prov.id]: e.target.value }))
                    }
                    placeholder={
                      prov.maskedKey
                        ? `Replace saved key (${prov.maskedKey})`
                        : hint.keyPlaceholder
                    }
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-3 font-mono text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:border-[var(--q-accent)] focus:outline-none"
                  />
                </div>

                {prov.supportsBaseUrlOverride && (
                  <div>
                    <label
                      htmlFor={`vault-url-${prov.id}`}
                      className="block font-mono text-[10px] uppercase tracking-wider text-[var(--q-fg-subtle)]"
                    >
                      Endpoint Base URL (Optional)
                    </label>
                    <input
                      id={`vault-url-${prov.id}`}
                      type="url"
                      spellCheck={false}
                      value={baseUrlDrafts[prov.id] ?? prov.baseUrl}
                      onChange={(e) =>
                        setBaseUrlDrafts((prev) => ({ ...prev, [prov.id]: e.target.value }))
                      }
                      placeholder={prov.defaultBaseUrl}
                      className="mt-1 min-h-[36px] w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-3 font-mono text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:border-[var(--q-accent)] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSave(prov)}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[var(--q-accent)] px-3 py-1 text-xs font-semibold text-[var(--q-accent-fg)] transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    <span>Save</span>
                  </button>

                  <button
                    type="button"
                    disabled={isTesting}
                    onClick={() => void handleTest(prov.id)}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 py-1 text-xs font-medium text-[var(--q-fg)] transition-colors hover:border-[var(--q-accent)] disabled:opacity-50"
                  >
                    {isTesting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--q-accent)]" aria-hidden="true" />
                    ) : (
                      <Zap className="h-3.5 w-3.5 text-[var(--q-accent)]" aria-hidden="true" />
                    )}
                    <span>Test Connection</span>
                  </button>

                  {prov.source === 'vault' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleClearKey(prov.id)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-red-400 transition-colors hover:bg-red-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Clear Vault Key</span>
                    </button>
                  )}
                </div>

                {prov.lastTestedAt && !feedback && (
                  <span
                    className={`font-mono text-[11px] ${
                      prov.lastTestOk ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {prov.lastTestMessage}
                  </span>
                )}
              </div>

              {feedback && (
                <div
                  className={`mt-2.5 flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                    feedback.ok
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  {feedback.ok ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                  )}
                  <span className="leading-snug">{feedback.text}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* NVIDIA: Nemotron 3.5 Lightning llms.txt Reference Context */}
      <section className="rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <FileCode2 className="h-4 w-4 text-[var(--q-accent)]" aria-hidden="true" />
              <h4 className="text-sm font-semibold text-[var(--q-fg)]">
                NVIDIA: Nemotron 3.5 Lightning · <code className="font-mono text-xs">llms.txt</code>
              </h4>
              {llmsRef && (
                <span className="rounded-md border border-[var(--q-border)] bg-[var(--q-canvas)] px-2 py-0.5 font-mono text-[10px] text-[var(--q-accent)]">
                  {llmsRef.sourceMode === 'live'
                    ? 'Live Fetched'
                    : llmsRef.sourceMode === 'cached'
                      ? 'Cached'
                      : 'Built-in Snapshot'}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--q-fg-subtle)]">
              Automatically fetch, cache, and attach OpenRouter&apos;s official model reference spec
              when running <code className="font-mono">nvidia/nemotron-3.5-lightning:free</code> or{' '}
              <code className="font-mono">nvidia/nemotron-3.5-lightning</code>.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleAttachNemotronLlmsTxt(!attachNemotronLlmsTxt)}
              aria-pressed={attachNemotronLlmsTxt}
              className={`min-h-[30px] rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                attachNemotronLlmsTxt
                  ? 'border-[var(--q-accent)] bg-[var(--q-accent-soft)] text-[var(--q-accent)]'
                  : 'border-[var(--q-border)] bg-[var(--q-canvas)] text-[var(--q-fg-subtle)]'
              }`}
            >
              {attachNemotronLlmsTxt ? 'Auto-Attach: ON' : 'Auto-Attach: OFF'}
            </button>

            <button
              type="button"
              disabled={loadingLlms}
              onClick={() => void loadLlmsTxt(true)}
              className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-2.5 text-xs font-medium text-[var(--q-fg)] hover:border-[var(--q-accent)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingLlms ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Fetch</span>
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--q-fg-subtle)]">
          <a
            href={NEMOTRON_LLMS_TXT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-mono text-[var(--q-accent)] hover:underline"
          >
            <span>{NEMOTRON_LLMS_TXT_URL}</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>

          {llmsRef && (
            <button
              type="button"
              onClick={() => setShowLlmsBody((prev) => !prev)}
              className="font-medium text-[var(--q-fg-muted)] hover:text-[var(--q-fg)]"
            >
              {showLlmsBody ? 'Hide reference preview' : 'Inspect llms.txt reference'}
            </button>
          )}
        </div>

        {llmsRef?.warning && (
          <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
            {llmsRef.warning}
          </p>
        )}

        {showLlmsBody && llmsRef && (
          <pre className="quartz-scroll mt-3 max-h-56 overflow-auto rounded-lg border border-[var(--q-border-subtle)] bg-[var(--q-canvas)] p-3 font-mono text-[11px] leading-relaxed text-[var(--q-fg-muted)] whitespace-pre-wrap">
            {llmsRef.content}
          </pre>
        )}
      </section>
    </div>
  );
}
