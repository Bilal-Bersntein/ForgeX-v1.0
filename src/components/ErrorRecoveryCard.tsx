import {
  AlertTriangle,
  ArrowRightLeft,
  RefreshCw,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import { formatMicroUsd } from '../core/deterministicTools';
import { QUARTZ_MODE_ORDER, QUARTZ_MODES } from '../modes/modeDefinitions';
import type { QuartzError, QuartzModeId } from '../types/quartz';

interface ErrorRecoveryCardProps {
  error: QuartzError;
  onRetry: () => void;
  onUseFallback: () => void;
  onSwitchMode: (modeId: QuartzModeId) => void;
  onDismiss: () => void;
}

export function ErrorRecoveryCard({
  error,
  onRetry,
  onUseFallback,
  onSwitchMode,
  onDismiss,
}: ErrorRecoveryCardProps) {
  const alternativeModes = QUARTZ_MODE_ORDER.filter((id) => id !== error.modeId);

  const ErrorIcon =
    error.category === 'network' || error.category === 'stream_disconnect'
      ? WifiOff
      : error.category === 'auth'
        ? ShieldAlert
        : AlertTriangle;

  return (
    <section
      role="alert"
      aria-live="assertive"
      className="mx-auto w-full max-w-3xl rounded-2xl border border-red-500/45 bg-[var(--q-card)] p-4 shadow-md sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-400">
            <ErrorIcon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-[var(--q-fg)]">
              {error.title}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-[var(--q-fg-subtle)]">
              <span>{QUARTZ_MODES[error.modeId].label} mode</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{error.category.replace('_', ' ')}</span>
              {error.httpStatus && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">HTTP {error.httpStatus}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-emerald-400">
                Charged {formatMicroUsd(error.costMicroUsd)}
              </span>
              <span aria-hidden="true">·</span>
              <span>Auto-retry off</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-[var(--q-fg-subtle)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
          aria-label="Dismiss error"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3 space-y-1.5 text-sm leading-relaxed">
        <p className="text-[var(--q-fg)]">{error.cause}</p>
        <p className="text-[var(--q-fg-muted)]">{error.suggestion}</p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        {error.canRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[var(--q-cta)] px-4 py-2 text-sm font-semibold text-[var(--q-cta-fg)] transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{error.retryCount > 0 ? `Retry (${error.retryCount + 1})` : 'Retry'}</span>
          </button>
        )}

        {error.canUseFallback && (
          <button
            type="button"
            onClick={onUseFallback}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--q-accent)] bg-[var(--q-accent-soft)] px-4 py-2 text-sm font-semibold text-[var(--q-fg)] transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <ArrowRightLeft className="h-4 w-4 text-[var(--q-accent)]" aria-hidden="true" />
            <span>Use Local Fallback</span>
          </button>
        )}
      </div>

      <div className="mt-4 border-t border-[var(--q-border-subtle)] pt-3">
        <p className="text-xs font-medium text-[var(--q-fg-subtle)]">
          Or carry this prompt to another mode:
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {alternativeModes.map((modeId) => (
            <button
              key={modeId}
              type="button"
              onClick={() => onSwitchMode(modeId)}
              className="inline-flex min-h-[40px] items-center rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 py-1.5 text-xs font-medium text-[var(--q-fg-muted)] transition-colors hover:border-[var(--q-accent)] hover:text-[var(--q-fg)] whitespace-nowrap shrink-0"
            >
              Switch to {QUARTZ_MODES[modeId].label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
