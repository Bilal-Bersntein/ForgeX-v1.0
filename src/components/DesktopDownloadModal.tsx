import {
  Check,
  Copy,
  Download,
  Laptop,
  ShieldCheck,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { ForgeXLogo } from './QuartzLogo';

export interface DesktopBundleItem {
  platform: 'macos' | 'windows' | 'linux' | 'android';
  label: string;
  arch: string;
  filename: string;
  sizeLabel: string;
  version: string;
  sha256: string;
  signatureId: string;
  signingAuthority: string;
  releaseNotes: string;
  downloadUrl: string;
}

interface DesktopDownloadModalProps {
  open: boolean;
  onClose: () => void;
}

export function DesktopDownloadModal({ open, onClose }: DesktopDownloadModalProps) {
  const [bundles, setBundles] = useState<DesktopBundleItem[]>([]);
  const [selectedPlatform, setSelectedPlatform] = useState<DesktopBundleItem['platform']>('macos');
  const [loading, setLoading] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  useEffect(() => {
    if (!open) return;
    const ua = navigator.userAgent.toLowerCase();
    if (ua.includes('win')) setSelectedPlatform('windows');
    else if (ua.includes('android')) setSelectedPlatform('android');
    else if (ua.includes('linux')) setSelectedPlatform('linux');
    else setSelectedPlatform('macos');

    let cancelled = false;
    setLoading(true);
    void fetch('/api/forgex/downloads/desktop')
      .then((r) => r.json())
      .then((data: { ok?: boolean; bundles?: DesktopBundleItem[] }) => {
        if (!cancelled && Array.isArray(data.bundles)) {
          setBundles(data.bundles);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open, onClose]);

  if (!open) return null;

  const activeBundle =
    bundles.find((b) => b.platform === selectedPlatform) ?? bundles[0] ?? null;

  const handleCopySha = async () => {
    if (!activeBundle) return;
    try {
      await navigator.clipboard.writeText(activeBundle.sha256);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1600);
    } catch {
      setCopiedHash(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Download FORGEX Desktop App"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--q-border)] bg-[var(--q-surface)] text-[var(--q-fg)] shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--q-border-subtle)] px-6 py-4">
          <div className="flex items-center gap-3">
            <ForgeXLogo className="h-8 w-8 shrink-0" glow />
            <div>
              <h2 className="forgex-display text-base font-semibold tracking-tight text-[var(--q-fg)]">
                Download FORGEX v1.0 Desktop
              </h2>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Signed &amp; SHA-256 checksummed bundles with local MCP &amp; RAG support
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
            aria-label="Close download modal"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          {/* Platform Segmented Switcher */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--q-border)] bg-[var(--q-canvas)] p-1 sm:grid-cols-4">
            {(
              [
                { id: 'macos', label: 'macOS', icon: Laptop },
                { id: 'windows', label: 'Windows', icon: Laptop },
                { id: 'linux', label: 'Linux', icon: Terminal },
                { id: 'android', label: 'Android', icon: Smartphone },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isSelected = selectedPlatform === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedPlatform(tab.id)}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-[var(--q-accent)] text-[var(--q-accent-fg)]'
                      : 'text-[var(--q-fg-muted)] hover:text-[var(--q-fg)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {loading && !activeBundle ? (
            <p className="py-8 text-center text-xs text-[var(--q-fg-subtle)]">
              Loading signed release bundles…
            </p>
          ) : activeBundle ? (
            <div className="space-y-4 rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[var(--q-fg)]">{activeBundle.label}</p>
                  <p className="mt-0.5 text-xs text-[var(--q-fg-subtle)]">
                    v{activeBundle.version} · {activeBundle.arch} · {activeBundle.sizeLabel}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Signed &amp; Verified</span>
                </span>
              </div>

              <p className="text-xs leading-relaxed text-[var(--q-fg-muted)]">
                {activeBundle.releaseNotes}
              </p>

              {/* SHA-256 Checksum & Signature */}
              <div className="space-y-2 rounded-lg border border-[var(--q-border-subtle)] bg-[var(--q-canvas)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--q-fg-subtle)]">
                    SHA-256 Checksum
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopySha()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--q-accent)] hover:underline"
                  >
                    {copiedHash ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>Copy hash</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="break-all font-mono text-[11px] text-[var(--q-fg-muted)] tabular-nums">
                  {activeBundle.sha256}
                </p>
                <p className="text-[11px] text-[var(--q-fg-subtle)]">
                  Signature: <span className="font-mono">{activeBundle.signatureId}</span> ·{' '}
                  {activeBundle.signingAuthority}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="truncate font-mono text-[11px] text-[var(--q-fg-subtle)]">
                  {activeBundle.filename}
                </span>
                <a
                  href={activeBundle.downloadUrl}
                  download={activeBundle.filename}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[var(--q-accent)] px-4 py-2 text-xs font-semibold text-[var(--q-accent-fg)] transition-opacity hover:opacity-90 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download Signed Bundle</span>
                </a>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
