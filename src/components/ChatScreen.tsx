import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  Paperclip,
  ShieldAlert,
  Square,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatMicroUsd } from '../core/deterministicTools';
import { getQuartzMode } from '../modes/modeDefinitions';
import type {
  BrowserActuationRule,
  ChatMessage,
  ConnectorRoute,
  ConversationDetailLevel,
  DeterministicReport,
  GeneratedMediaArtifact,
  LinkOpenBehavior,
  MediaAssetSpec,
  MediaGenerationSettings,
  QuartzError,
  QuartzModeId,
  RequestLifecycle,
} from '../types/quartz';
import { ErrorRecoveryCard } from './ErrorRecoveryCard';
import { GeneratedMediaCard } from './GeneratedMediaCard';
import { MarkdownContent, type ApplyCodeHandler } from './MarkdownContent';
import { ForgeXLogo, ModeIcon } from './QuartzLogo';

interface ChatScreenProps {
  activeMode: QuartzModeId;
  selectedModelLabel: string;
  preferredName?: string;
  conversationSteps: ConversationDetailLevel;
  openLinksIn: LinkOpenBehavior;
  browserActuationRules: BrowserActuationRule[];
  messages: ChatMessage[];
  lifecycle: RequestLifecycle;
  activeError: QuartzError | null;
  connectorRoute: ConnectorRoute;
  degradedBanner: string | null;
  onDismissDegradedBanner: () => void;
  onRecordVisitedLink: (url: string, title: string) => void;
  onApplyCode: ApplyCodeHandler;
  onRegenerateMedia?: (
    artifact: GeneratedMediaArtifact,
    overrides?: Partial<MediaGenerationSettings>
  ) => void;
  onSelectQuickPrompt: (prompt: string) => void;
  onStopStreaming: () => void;
  onRetry: () => void;
  onUseFallback: () => void;
  onSwitchMode: (modeId: QuartzModeId) => void;
  onDismissError: () => void;
}

function formatTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

function formatLatency(ms?: number): string | null {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return null;
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function isDeniedByRules(url: string, rules: BrowserActuationRule[]): boolean {
  try {
    const host = new URL(url).host.toLowerCase();
    return rules.some(
      (r) => r.action === 'deny' && host.includes(r.pattern.toLowerCase())
    );
  } catch {
    return false;
  }
}

function MediaSpecPreview({ spec }: { spec: MediaAssetSpec }) {
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const c0 = spec.paletteHexes[0] ?? '#0B0D12';
  const c1 = spec.paletteHexes[1] ?? '#00F0FF';
  const c2 = spec.paletteHexes[2] ?? '#0055FF';
  const c3 = spec.paletteHexes[3] ?? '#7B2CBF';

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(spec.productionPrompt);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1600);
    } catch {
      setCopiedPrompt(false);
    }
  };

  return (
    <div className="mt-3 space-y-3">
      <div className="overflow-hidden rounded-xl border border-[var(--q-border)] bg-[var(--q-canvas)]">
        <svg
          viewBox="0 0 480 220"
          className="h-44 w-full"
          role="img"
          aria-label={`Structured vector layout preview for ${spec.title}`}
        >
          <defs>
            <linearGradient id={`bg-${spec.title.length}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={c0} />
              <stop offset="65%" stopColor={c1} stopOpacity="0.45" />
              <stop offset="100%" stopColor={c2} stopOpacity="0.35" />
            </linearGradient>
          </defs>
          <rect width="480" height="220" fill={c0} />
          <rect width="480" height="220" fill={`url(#bg-${spec.title.length})`} />
          {spec.focalShape === 'layered_cards' ? (
            <>
              <rect x="64" y="40" width="220" height="136" rx="16" fill={c0} fillOpacity="0.78" stroke={c1} strokeWidth="1.5" />
              <rect x="180" y="64" width="236" height="122" rx="16" fill={c0} fillOpacity="0.88" stroke={c2} strokeWidth="1.5" />
            </>
          ) : spec.focalShape === 'editorial_grid' ? (
            <>
              <rect x="36" y="34" width="196" height="152" rx="12" fill={c0} fillOpacity="0.72" stroke={c1} strokeWidth="1.5" />
              <rect x="248" y="34" width="196" height="68" rx="12" fill={c0} fillOpacity="0.72" stroke={c2} strokeWidth="1.5" />
              <rect x="248" y="118" width="196" height="68" rx="12" fill={c0} fillOpacity="0.72" stroke={c3} strokeOpacity="0.45" strokeWidth="1.2" />
            </>
          ) : (
            <>
              <polygon points="240,26 306,64 306,140 240,178 174,140 174,64" fill={c1} fillOpacity="0.35" stroke={c1} strokeWidth="2" />
              <polygon points="240,50 284,76 284,128 240,154 196,128 196,76" fill={c0} fillOpacity="0.85" stroke={c2} strokeWidth="2" />
              <polygon points="240,74 264,88 264,116 240,130 216,116 216,88" fill={c3} fillOpacity="0.9" />
            </>
          )}
          <text x="20" y="202" fill={c3} fontSize="12" fontFamily="monospace" opacity="0.85">
            {spec.aspectRatio} · Structured Vector Spec
          </text>
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-[var(--q-fg)]">{spec.title}</p>
          <p className="text-xs text-[var(--q-fg-subtle)]">
            Aspect {spec.aspectRatio} · {spec.exportSpecs.join(' · ')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {spec.paletteHexes.map((hex) => (
            <span key={hex} className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--q-fg-muted)]">
              <span
                className="inline-block h-3.5 w-3.5 rounded border border-[var(--q-border)]"
                style={{ backgroundColor: hex }}
                aria-hidden="true"
              />
              <span>{hex}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-[var(--q-border)] bg-[var(--q-canvas)] p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--q-fg-subtle)]">Production Prompt</span>
          <button
            type="button"
            onClick={() => void handleCopyPrompt()}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
          >
            {copiedPrompt ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy prompt</span>
              </>
            )}
          </button>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--q-fg-muted)]">
          {spec.productionPrompt}
        </p>
      </div>
    </div>
  );
}

function DeterministicReportBlock({ report }: { report: DeterministicReport }) {
  const verdictStyles =
    report.verdict === 'passed'
      ? { icon: CheckCircle2, label: 'Passed', textClass: 'text-emerald-400' }
      : report.verdict === 'blocked'
        ? { icon: ShieldAlert, label: 'Blocked', textClass: 'text-amber-400' }
        : { icon: XCircle, label: 'Failed', textClass: 'text-red-400' };

  const VerdictIcon = verdictStyles.icon;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-[var(--q-fg)]">{report.toolName}</p>
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${verdictStyles.textClass}`}>
          <VerdictIcon className="h-4 w-4" aria-hidden="true" />
          <span>{verdictStyles.label}</span>
        </span>
      </div>

      <p className="text-sm leading-relaxed text-[var(--q-fg-muted)]">{report.summary}</p>

      <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--q-border)] bg-[var(--q-canvas)] p-3 sm:grid-cols-4">
        {report.metrics.map((metric) => (
          <div key={metric.label}>
            <p className="text-[11px] text-[var(--q-fg-subtle)]">{metric.label}</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--q-fg)]">
              {metric.value}
            </p>
          </div>
        ))}
      </div>

      <ul className="space-y-2 border-t border-[var(--q-border-subtle)] pt-2.5">
        {report.checks.map((item) => (
          <li key={item.id} className="flex items-start gap-2 text-xs">
            {item.passed ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
            ) : (
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <span className="font-medium text-[var(--q-fg)]">{item.label}: </span>
              <span className="text-[var(--q-fg-muted)]">{item.detail}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MessageItem({
  message,
  conversationSteps,
  openLinksIn,
  browserActuationRules,
  onRecordVisitedLink,
  onPreviewLink,
  onApplyCode,
  onRegenerateMedia,
}: {
  message: ChatMessage;
  conversationSteps: ConversationDetailLevel;
  openLinksIn: LinkOpenBehavior;
  browserActuationRules: BrowserActuationRule[];
  onRecordVisitedLink: (url: string, title: string) => void;
  onPreviewLink: (url: string, title: string, blocked: boolean) => void;
  onApplyCode: ApplyCodeHandler;
  onRegenerateMedia?: (
    artifact: GeneratedMediaArtifact,
    overrides?: Partial<MediaGenerationSettings>
  ) => void;
}) {
  const [copied, setCopied] = useState(false);
  const mode = getQuartzMode(message.modeId);
  const isUser = message.role === 'user';
  const isStreaming = message.status === 'streaming';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  if (isUser) {
    return (
      <article className="mx-auto flex w-full max-w-3xl justify-end">
        <div className="max-w-[88%] rounded-2xl rounded-br-md bg-[var(--q-accent)] px-4 py-3 text-[var(--q-accent-fg)] shadow-sm sm:max-w-[78%]">
          {message.attachmentNames && message.attachmentNames.length > 0 && (
            <div className="mb-1.5 flex items-center gap-1.5 border-b border-current/20 pb-1.5 text-[11px] opacity-90">
              <Paperclip className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate font-mono">
                {message.attachmentNames.join(', ')}
              </span>
            </div>
          )}
          <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">
            {message.content}
          </p>
          <div className="mt-1.5 flex items-center justify-end gap-1.5 text-[11px] opacity-85 tabular-nums">
            <span>You</span>
            <span aria-hidden="true">·</span>
            <span>{formatTime(message.createdAt)}</span>
          </div>
        </div>
      </article>
    );
  }

  const engineLabel =
    message.telemetry?.engine === 'deterministic'
      ? 'Deterministic'
      : message.telemetry?.engine === 'grounded_search'
        ? 'Grounded Search'
        : message.telemetry?.engine === 'media_synthesis'
          ? message.generatedMedia
            ? `${message.generatedMedia.profileLabel} · ${message.generatedMedia.runtimeLabel}`
            : 'Media Synthesis'
          : message.telemetry?.engine === 'media_spec'
            ? 'Media Spec'
            : message.routeUsed === 'local_fallback'
              ? 'Offline Inspector'
              : message.modelLabel || message.telemetry?.adapterLabel || 'Cloud API';

  const latencyLabel = formatLatency(message.telemetry?.latencyMs);
  const costLabel =
    message.telemetry !== undefined ? formatMicroUsd(message.telemetry.costMicroUsd) : null;

  return (
    <article className="mx-auto w-full max-w-3xl">
      <div className="rounded-2xl border border-[var(--q-border)] bg-[var(--q-card)] px-4 py-3.5 shadow-sm sm:px-5 sm:py-4">
        <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[var(--q-border-subtle)] pb-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--q-fg-subtle)]">
            <ModeIcon modeId={message.modeId} className="h-4 w-4 shrink-0 text-[var(--q-accent)]" />
            <span className="font-medium text-[var(--q-fg)] whitespace-nowrap">
              FORGEX {mode.label}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px] text-[var(--q-fg-muted)] whitespace-nowrap">
              {engineLabel}
            </span>
            {message.telemetry?.webGrounded && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px] text-[var(--q-accent)] whitespace-nowrap">
                  Web Grounded
                </span>
              </>
            )}
            {typeof message.telemetry?.indexedItemCount === 'number' &&
              message.telemetry.indexedItemCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] text-[var(--q-fg-subtle)] whitespace-nowrap">
                    Indexed ({message.telemetry.indexedItemCount})
                  </span>
                </>
              )}
            {conversationSteps === 'verbose' && latencyLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums whitespace-nowrap">{latencyLabel}</span>
              </>
            )}
            {costLabel && !isStreaming && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums whitespace-nowrap">{costLabel}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums whitespace-nowrap">{formatTime(message.createdAt)}</span>
            {message.status === 'aborted' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-400 whitespace-nowrap">Stopped ($0)</span>
              </>
            )}
            {message.status === 'error' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-red-400 whitespace-nowrap">Interrupted ($0)</span>
              </>
            )}
          </div>

          {!isStreaming && message.content.trim().length > 0 && (
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium text-[var(--q-fg-subtle)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)] whitespace-nowrap shrink-0"
              aria-label="Copy response text"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span className="hidden sm:inline">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Copy</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Transparent Failover Notice (shown only when requested upstream failed over to another live engine) */}
        {message.telemetry?.failoverFrom && (
          <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/12 px-3 py-2 text-[11px] text-amber-200">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
            {message.generatedMedia ? (
              <span className="leading-snug">
                <strong className="font-mono text-amber-300">[Failover Active]</strong>{' '}
                {/^local\b/i.test(message.telemetry.failoverFrom)
                  ? message.telemetry.failoverFrom
                  : `Local ${message.telemetry.failoverFrom}`}{' '}
                offline → Routed via{' '}
                <strong className="font-mono text-amber-100">
                  {message.generatedMedia.runtimeLabel}
                </strong>
                : Render completed successfully
              </span>
            ) : (
              <span>
                Routed via <strong className="font-mono">{engineLabel}</strong> —{' '}
                {message.telemetry.failoverFrom} unavailable
                {message.telemetry.failoverReason ? ` (${message.telemetry.failoverReason})` : ''}.
              </span>
            )}
          </div>
        )}

        {/* Verbose Step Trace (only when Appearance -> Conversation steps = Verbose) */}
        {conversationSteps === 'verbose' && message.telemetry && !isStreaming && (
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[var(--q-border-subtle)] bg-[var(--q-canvas)] px-3 py-1.5 font-mono text-[11px] text-[var(--q-fg-subtle)]">
            <span>engine={message.telemetry.engine}</span>
            {message.telemetry.provider && <span>provider={message.telemetry.provider}</span>}
            {message.telemetry.adapterLabel && <span>adapter={message.telemetry.adapterLabel}</span>}
            {message.telemetry.reasoningDepth && (
              <span>depth={message.telemetry.reasoningDepth}</span>
            )}
            {typeof message.telemetry.firstTokenMs === 'number' && (
              <span>ttft={message.telemetry.firstTokenMs}ms</span>
            )}
            {message.telemetry.requestId && (
              <span>req={message.telemetry.requestId.slice(0, 14)}</span>
            )}
          </div>
        )}

        {message.deterministicReport ? (
          <DeterministicReportBlock report={message.deterministicReport} />
        ) : (
          <>
            <MarkdownContent
              content={message.content}
              isStreaming={isStreaming}
              onApplyCode={onApplyCode}
            />
            {message.generatedMedia && (
              <GeneratedMediaCard
                artifact={message.generatedMedia}
                onRegenerate={onRegenerateMedia}
              />
            )}
            {message.mediaSpec && <MediaSpecPreview spec={message.mediaSpec} />}
            {message.sources && message.sources.length > 0 && (
              <div className="mt-3 border-t border-[var(--q-border-subtle)] pt-2.5">
                <p className="text-[11px] font-medium text-[var(--q-fg-subtle)]">
                  Grounded Web Sources
                </p>
                <ul className="mt-1.5 space-y-1">
                  {message.sources.map((src) => {
                    const blocked = isDeniedByRules(src.uri, browserActuationRules);
                    return (
                      <li key={src.uri}>
                        {openLinksIn === 'builtin_preview' ? (
                          <button
                            type="button"
                            onClick={() => {
                              onRecordVisitedLink(src.uri, src.title);
                              onPreviewLink(src.uri, src.title, blocked);
                            }}
                            className="inline-flex items-center gap-1.5 text-left text-xs text-[var(--q-accent)] transition-opacity hover:underline"
                          >
                            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{src.title}</span>
                          </button>
                        ) : (
                          <a
                            href={blocked ? undefined : src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => {
                              if (blocked) {
                                e.preventDefault();
                                onPreviewLink(src.uri, src.title, true);
                              } else {
                                onRecordVisitedLink(src.uri, src.title);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 text-xs text-[var(--q-accent)] transition-opacity hover:underline"
                          >
                            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{src.title}</span>
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </article>
  );
}

export function ChatScreen({
  activeMode,
  selectedModelLabel,
  preferredName,
  conversationSteps,
  openLinksIn,
  browserActuationRules,
  messages,
  lifecycle,
  activeError,
  connectorRoute,
  degradedBanner,
  onDismissDegradedBanner,
  onRecordVisitedLink,
  onApplyCode,
  onRegenerateMedia,
  onSelectQuickPrompt,
  onStopStreaming,
  onRetry,
  onUseFallback,
  onSwitchMode,
  onDismissError,
}: ChatScreenProps) {
  const mode = getQuartzMode(activeMode);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const [previewModal, setPreviewModal] = useState<{
    url: string;
    title: string;
    blocked: boolean;
  } | null>(null);

  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, lifecycle, activeError]);

  const isEmpty = messages.length === 0 && lifecycle === 'idle' && !activeError;

  return (
    <main className="quartz-scroll relative flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:py-8">
      {degradedBanner && (
        <div
          role="status"
          className={`mx-auto mb-4 flex w-full max-w-3xl items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
            degradedBanner.startsWith('[Failover Active]')
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
              : 'border-[var(--q-border)] bg-[var(--q-card)] text-[var(--q-fg-muted)]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Info
              className={`h-4 w-4 shrink-0 ${
                degradedBanner.startsWith('[Failover Active]')
                  ? 'text-amber-400'
                  : 'text-[var(--q-accent)]'
              }`}
              aria-hidden="true"
            />
            <span className="leading-snug">{degradedBanner}</span>
          </div>
          <button
            type="button"
            onClick={onDismissDegradedBanner}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--q-fg-subtle)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
            aria-label="Dismiss status notice"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {isEmpty ? (
        <section className="mx-auto flex min-h-full w-full max-w-3xl flex-col items-center justify-center py-6 text-center">
          {/* Flagship Centered FORGEX Monogram & Greeting */}
          <div className="mb-10 flex flex-col items-center">
            <div className="mb-6 flex items-center justify-center">
              <ForgeXLogo className="h-20 w-20 sm:h-24 sm:w-24" glow />
            </div>

            <h2 className="forgex-display text-3xl font-semibold tracking-tight text-[var(--q-fg)] sm:text-[38px] sm:leading-[1.15] [text-wrap:balance]">
              Welcome back, {preferredName?.trim() || 'Bilal'}.
            </h2>
            <p className="mt-2 text-lg font-normal text-[var(--q-fg-subtle)] sm:text-xl">
              Where should we pick up?
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] font-medium tracking-[0.14em] uppercase text-[var(--q-fg-subtle)]">
              <span className="text-[var(--q-accent)]">INTELLIGENCE. ENGINEERED TO EXECUTE.</span>
              <span aria-hidden="true" className="opacity-45">·</span>
              <span>
                {activeMode === 'games' || activeMode === 'apps'
                  ? 'Think Beyond. Execute Anything.'
                  : 'Prompt to Proof. Ship at Velocity.'}
              </span>
            </div>

            <p className="mt-3 flex flex-wrap items-center justify-center gap-x-2 text-xs text-[var(--q-fg-subtle)]">
              <span className="font-medium text-[var(--q-fg-muted)]">{mode.label}</span>
              <span aria-hidden="true">·</span>
              <span>{mode.surfaceName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px] text-[var(--q-fg-muted)]">
                {selectedModelLabel}
              </span>
            </p>
          </div>

          <div className="w-full text-left">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {mode.quickActions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => onSelectQuickPrompt(action.prompt)}
                  className="group flex min-h-[104px] flex-col justify-between rounded-2xl border border-[var(--q-border)] bg-[var(--q-card)]/85 p-4 text-left transition-colors hover:border-[var(--q-accent)]/70 hover:bg-[var(--q-muted)]/60"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--q-fg)]">
                        {action.label}
                      </span>
                      <ArrowUpRight
                        className="h-4 w-4 shrink-0 text-[var(--q-fg-subtle)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--q-accent)]"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--q-fg-muted)]">
                      {action.description}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <div className="space-y-4 pb-4">
          {messages.map((message) => (
            <MessageItem
              key={message.id}
              message={message}
              conversationSteps={conversationSteps}
              openLinksIn={openLinksIn}
              browserActuationRules={browserActuationRules}
              onRecordVisitedLink={onRecordVisitedLink}
              onPreviewLink={(url, title, blocked) => setPreviewModal({ url, title, blocked })}
              onApplyCode={onApplyCode}
              onRegenerateMedia={onRegenerateMedia}
            />
          ))}

          {/* Explicit Loading / Thinking State */}
          {lifecycle === 'loading' && (
            <section
              role="status"
              aria-live="polite"
              className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 rounded-2xl border border-[var(--q-accent)]/45 bg-[var(--q-card)] px-4 py-4 shadow-sm"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Loader2
                  className="h-5 w-5 shrink-0 animate-spin text-[var(--q-accent)]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--q-fg)]">
                    {selectedModelLabel} is thinking…
                  </p>
                  <p className="text-xs text-[var(--q-fg-muted)]">
                    {connectorRoute === 'local_fallback'
                      ? 'Preparing local response ($0.0000)'
                      : 'Streaming response · Zero charge if cancelled or failed'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onStopStreaming}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-muted)] px-3 py-1.5 text-xs font-medium text-[var(--q-fg)] transition-colors hover:border-red-500 hover:bg-red-500/20 whitespace-nowrap shrink-0"
              >
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                <span>Cancel</span>
              </button>
            </section>
          )}

          {/* Explicit Streaming In-Progress Control Strip */}
          {lifecycle === 'streaming' && (
            <div
              role="status"
              aria-live="polite"
              className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-1 text-xs text-[var(--q-fg-muted)]"
            >
              <div className="flex items-center gap-2">
                <Loader2
                  className="h-3.5 w-3.5 animate-spin text-[var(--q-accent)]"
                  aria-hidden="true"
                />
                <span>Streaming from {selectedModelLabel}</span>
              </div>
              <button
                type="button"
                onClick={onStopStreaming}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-red-400 transition-colors hover:bg-red-500/15 whitespace-nowrap shrink-0"
              >
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                <span>Stop generating</span>
              </button>
            </div>
          )}

          {/* Explicit Error Recovery State */}
          {activeError && (
            <ErrorRecoveryCard
              error={activeError}
              onRetry={onRetry}
              onUseFallback={onUseFallback}
              onSwitchMode={onSwitchMode}
              onDismiss={onDismissError}
            />
          )}

          <div ref={bottomAnchorRef} className="h-1" />
        </div>
      )}

      {/* Built-in Link Preview Modal (respects Browser Settings) */}
      {previewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Built-in link preview"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--q-border)] bg-[var(--q-surface)] p-5 text-[var(--q-fg)] shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold">{previewModal.title}</h3>
                <p className="mt-0.5 truncate font-mono text-xs text-[var(--q-fg-subtle)]">
                  {previewModal.url}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModal(null)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--q-fg-subtle)] hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
                aria-label="Close preview"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {previewModal.blocked ? (
              <p className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
                Blocked by your Browser Actuation Rules in Settings &gt; Browser.
              </p>
            ) : (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-3.5 text-xs text-[var(--q-fg-muted)]">
                <span>Recorded in local browsing history. Open in a new tab if needed.</span>
                <a
                  href={previewModal.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--q-accent)] px-3 py-1.5 font-semibold text-[var(--q-accent-fg)]"
                >
                  <span>Open Externally</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
