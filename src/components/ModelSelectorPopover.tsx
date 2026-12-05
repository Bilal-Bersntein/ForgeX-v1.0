import {
  Check,
  ChevronDown,
  Cloud,
  Cpu,
  FileCode2,
  HardDrive,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Server,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PROVIDER_META,
  isModelTierLocked,
  pricingTierLabel,
} from '../config/models';
import type {
  ModelCatalogEntry,
  ProviderId,
  ProviderStatusSummary,
} from '../types/quartz';

interface ModelSelectorPopoverProps {
  models: ModelCatalogEntry[];
  selectedModel: ModelCatalogEntry;
  providerStatus: ProviderStatusSummary | null;
  onSelectModel: (entry: ModelCatalogEntry) => void;
  onRefreshModels: () => void;
  onAddCustomModel?: (entry: ModelCatalogEntry) => void;
  onOpenVault?: () => void;
}

type TierFilter = 'all' | 'free_local' | 'paid_frontier';
type ProviderFilter =
  | 'all'
  | 'openrouter'
  | 'nvidia'
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'forgecore'
  | 'ollama';

const TIER_FILTERS: Array<{ id: TierFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'free_local', label: 'Free / Local' },
  { id: 'paid_frontier', label: 'Paid Frontier' },
];

const PROVIDER_FILTERS: Array<{ id: ProviderFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'openrouter', label: 'OpenRouter' },
  { id: 'nvidia', label: 'NVIDIA' },
  { id: 'gemini', label: 'Gemini' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'anthropic', label: 'Claude' },
  { id: 'forgecore', label: 'Forgecore' },
  { id: 'ollama', label: 'Ollama' },
];

function matchesProviderFilter(provider: ProviderId, filter: ProviderFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'ollama') return provider === 'ollama_local' || provider === 'ollama_cloud';
  return provider === filter;
}

export function ModelSelectorPopover({
  models,
  selectedModel,
  providerStatus,
  onSelectModel,
  onRefreshModels,
  onAddCustomModel,
  onOpenVault,
}: ModelSelectorPopoverProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [providerFilter, setProviderFilter] = useState<ProviderFilter>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [customProvider, setCustomProvider] = useState<ProviderId>('openrouter');
  const [customModelId, setCustomModelId] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [customTier, setCustomTier] = useState<'free' | 'local' | 'paid-frontier'>('free');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const handleSaveCustomModel = () => {
    const id = customModelId.trim();
    if (!id || !onAddCustomModel) return;
    const label = customLabel.trim() || id.split('/').pop() || id;
    const vaultProvider =
      customProvider === 'ollama_local' || customProvider === 'ollama_cloud'
        ? 'ollama'
        : customProvider === 'openrouter' ||
            customProvider === 'nvidia' ||
            customProvider === 'openai' ||
            customProvider === 'anthropic' ||
            customProvider === 'gemini'
          ? customProvider
          : undefined;
    const entry: ModelCatalogEntry = {
      id,
      label,
      provider: customProvider,
      summary: `Custom ${PROVIDER_META[customProvider]?.shortLabel ?? customProvider} model`,
      pricingTier: customProvider === 'ollama_local' ? 'local' : customTier,
      contextWindow: '128K',
      capabilities: ['chat', 'code'],
      supportsCode: true,
      supportsReasoning: true,
      costHint: customProvider === 'ollama_local' ? 'Local' : customTier === 'free' ? 'Free / BYOK' : 'Provider key',
      vaultProvider,
    };
    onAddCustomModel(entry);
    onSelectModel(entry);
    setCustomModelId('');
    setCustomLabel('');
    setShowAddForm(false);
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    window.setTimeout(() => searchInputRef.current?.focus(), 30);
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return models.filter((m) => {
      if (tierFilter === 'free_local' && m.pricingTier === 'paid-frontier') return false;
      if (tierFilter === 'paid_frontier' && m.pricingTier !== 'paid-frontier') return false;
      if (!matchesProviderFilter(m.provider, providerFilter)) return false;
      if (!q) return true;
      const haystack = [
        m.id,
        m.label,
        m.provider,
        PROVIDER_META[m.provider]?.label ?? '',
        m.summary,
        m.costHint,
        ...(m.capabilities ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [models, providerFilter, searchQuery, tierFilter]);

  const ProviderIcon =
    selectedModel.provider === 'forgecore'
      ? Cpu
      : selectedModel.provider === 'ollama_local'
        ? Server
        : selectedModel.provider === 'local_fallback'
          ? HardDrive
          : selectedModel.provider === 'nvidia' || selectedModel.provider === 'openrouter'
            ? Zap
            : selectedModel.provider === 'anthropic' || selectedModel.provider === 'openai'
              ? Sparkles
              : Cloud;

  const selectedLocked = isModelTierLocked(selectedModel, providerStatus);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-2.5 py-1 text-xs font-medium text-[var(--q-fg)] transition-colors hover:border-[var(--q-accent)] hover:bg-[var(--q-muted)] whitespace-nowrap shrink-0"
        title={`Active model: ${selectedModel.label} (${PROVIDER_META[selectedModel.provider]?.shortLabel ?? selectedModel.provider})`}
      >
        <ProviderIcon className="h-3.5 w-3.5 shrink-0 text-[var(--q-accent)]" aria-hidden="true" />
        <span className="max-w-[164px] truncate">{selectedModel.label}</span>
        {selectedLocked ? (
          <Lock className="h-3 w-3 shrink-0 text-amber-400" aria-hidden="true" />
        ) : selectedModel.tier ? (
          <span className="font-mono text-[10px] text-[var(--q-fg-subtle)]">
            T{selectedModel.tier}
          </span>
        ) : (
          <span className="font-mono text-[10px] text-[var(--q-fg-subtle)]">
            {selectedModel.pricingTier === 'paid-frontier'
              ? 'Pro'
              : selectedModel.pricingTier === 'local'
                ? 'Local'
                : 'Free'}
          </span>
        )}
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--q-fg-subtle)]" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="FORGEX Multi-Provider Model Registry"
          className="absolute bottom-full left-0 z-50 mb-2 w-[min(440px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-[var(--q-border)] bg-[var(--q-surface)] shadow-2xl"
        >
          {/* Search + Refresh Header */}
          <div className="flex items-center gap-2 border-b border-[var(--q-border)] bg-[var(--q-canvas)] px-3 py-2.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--q-fg-subtle)]" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Nemotron, Claude, GPT-5, Gemini, Ollama…"
              className="w-full bg-transparent text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:outline-none"
            />
            <button
              type="button"
              onClick={onRefreshModels}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--q-fg-subtle)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
              aria-label="Refresh provider registry"
              title="Refresh models and API Key Vault status"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Tier Filter Bar: All | Free / Local | Paid Frontier */}
          <div className="flex items-center justify-between gap-2 border-b border-[var(--q-border-subtle)] bg-[var(--q-card)] px-3 py-2">
            <div className="inline-flex rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] p-0.5">
              {TIER_FILTERS.map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTierFilter(tf.id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    tierFilter === tf.id
                      ? 'bg-[var(--q-accent)] text-[var(--q-accent-fg)]'
                      : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>
            <span className="font-mono text-[10px] text-[var(--q-fg-subtle)] whitespace-nowrap">
              {filteredModels.length} model{filteredModels.length === 1 ? '' : 's'}
            </span>
          </div>

          {/* Provider Filter Strip */}
          <div className="quartz-scroll flex items-center gap-1 overflow-x-auto border-b border-[var(--q-border-subtle)] bg-[var(--q-canvas)]/70 px-2.5 py-1.5">
            {PROVIDER_FILTERS.map((pf) => (
              <button
                key={pf.id}
                type="button"
                onClick={() => setProviderFilter(pf.id)}
                className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  providerFilter === pf.id
                    ? 'bg-[var(--q-accent-soft)] text-[var(--q-accent)]'
                    : 'text-[var(--q-fg-subtle)] hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]'
                }`}
              >
                {pf.label}
              </button>
            ))}
          </div>

          {/* Model List */}
          <ul className="quartz-scroll max-h-80 space-y-1 overflow-y-auto p-2">
            {filteredModels.length === 0 ? (
              <li className="px-3 py-6 text-center text-xs text-[var(--q-fg-subtle)]">
                No models match &ldquo;{searchQuery}&rdquo;. Clear filters to see all providers.
              </li>
            ) : (
              filteredModels.map((entry) => {
                const isSelected =
                  entry.id === selectedModel.id && entry.provider === selectedModel.provider;
                const locked = isModelTierLocked(entry, providerStatus);
                const tierColor =
                  entry.pricingTier === 'paid-frontier'
                    ? 'text-amber-300'
                    : entry.pricingTier === 'local'
                      ? 'text-emerald-300'
                      : 'text-[var(--q-accent)]';

                return (
                  <li key={`${entry.provider}:${entry.id}`}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectModel(entry);
                        setOpen(false);
                      }}
                      className={`flex w-full items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                        isSelected
                          ? 'border-[var(--q-accent)] bg-[var(--q-accent-soft)] text-[var(--q-fg)]'
                          : 'border-transparent bg-transparent text-[var(--q-fg-muted)] hover:border-[var(--q-border)] hover:bg-[var(--q-card)]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="truncate font-mono text-xs font-semibold text-[var(--q-fg)]">
                            {entry.label}
                          </span>
                          <span className={`text-[10px] font-medium whitespace-nowrap ${tierColor}`}>
                            {pricingTierLabel(entry.pricingTier)}
                          </span>
                          {entry.llmsTxtUrl && (
                            <span
                              className="inline-flex items-center gap-0.5 font-mono text-[9px] text-[var(--q-accent)] whitespace-nowrap"
                              title="Built-in OpenRouter llms.txt reference supported"
                            >
                              <FileCode2 className="h-2.5 w-2.5" aria-hidden="true" />
                              llms.txt
                            </span>
                          )}
                          {locked && (
                            <span
                              className="inline-flex items-center gap-0.5 font-mono text-[9px] text-amber-300 whitespace-nowrap"
                              title={`Configure ${entry.requiresKeyEnv ?? 'API key'} in Settings → API Key Vault`}
                            >
                              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                              Key Required
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug text-[var(--q-fg-subtle)]">
                          {entry.summary}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-[var(--q-fg-subtle)]">
                          <span>{PROVIDER_META[entry.provider]?.shortLabel ?? entry.provider}</span>
                          <span aria-hidden="true">·</span>
                          <span>Ctx {entry.contextWindow}</span>
                          <span aria-hidden="true">·</span>
                          <span>{entry.costHint}</span>
                        </div>
                      </div>
                      {isSelected && (
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--q-accent)]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          {/* Quick Inline Add / Edit Custom Model Drawer */}
          {showAddForm && onAddCustomModel && (
            <div
              role="group"
              aria-label="Install or Edit Custom Model"
              className="space-y-2 border-t border-[var(--q-border)] bg-[var(--q-card)] px-3 py-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-[var(--q-fg)]">
                  Install or Edit Custom Model
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="text-[11px] text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Model provider"
                  value={customProvider}
                  onChange={(e) => setCustomProvider(e.target.value as ProviderId)}
                  className="min-h-[32px] rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2 text-xs text-[var(--q-fg)]"
                >
                  <option value="openrouter">OpenRouter</option>
                  <option value="ollama_local">Ollama Local</option>
                  <option value="ollama_cloud">Ollama Cloud</option>
                  <option value="nvidia">NVIDIA NIM</option>
                  <option value="openai">OpenAI / Compatible</option>
                  <option value="anthropic">Anthropic Claude</option>
                  <option value="gemini">Google Gemini</option>
                </select>
                <select
                  aria-label="Model tier"
                  value={customTier}
                  onChange={(e) =>
                    setCustomTier(e.target.value as 'free' | 'local' | 'paid-frontier')
                  }
                  className="min-h-[32px] rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2 text-xs text-[var(--q-fg)]"
                >
                  <option value="free">Free / Open</option>
                  <option value="local">Local Runtime</option>
                  <option value="paid-frontier">Paid Frontier</option>
                </select>
              </div>
              <input
                type="text"
                value={customModelId}
                onChange={(e) => setCustomModelId(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveCustomModel();
                  }
                }}
                placeholder="Model ID (e.g. qwen/qwen3-coder:free or llama3.3:70b)"
                className="min-h-[32px] w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2.5 font-mono text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:border-[var(--q-accent)] focus:outline-none"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveCustomModel();
                    }
                  }}
                  placeholder="Display name (optional)"
                  className="min-h-[32px] flex-1 rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2.5 text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:border-[var(--q-accent)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveCustomModel}
                  disabled={!customModelId.trim()}
                  className="min-h-[32px] rounded-lg bg-[var(--q-accent)] px-3 text-xs font-semibold text-[var(--q-accent-fg)] disabled:opacity-45 whitespace-nowrap"
                >
                  Save Model
                </button>
              </div>
            </div>
          )}

          {/* Clean Action Footer: Add Custom Model + API Key Vault */}
          <div className="flex items-center justify-between gap-2 border-t border-[var(--q-border)] bg-[var(--q-canvas)] px-3 py-2 text-[11px]">
            {onAddCustomModel ? (
              <button
                type="button"
                onClick={() => setShowAddForm((prev) => !prev)}
                className="inline-flex items-center gap-1 font-medium text-[var(--q-fg-muted)] hover:text-[var(--q-fg)] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 text-[var(--q-accent)]" aria-hidden="true" />
                <span>{showAddForm ? 'Hide editor' : 'Add custom model'}</span>
              </button>
            ) : (
              <span className="text-[var(--q-fg-subtle)]">
                Configure provider keys in Vault
              </span>
            )}
            {onOpenVault && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenVault();
                }}
                className="inline-flex items-center gap-1 font-semibold text-[var(--q-accent)] hover:underline whitespace-nowrap"
              >
                <KeyRound className="h-3 w-3" aria-hidden="true" />
                <span>API Key Vault</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
