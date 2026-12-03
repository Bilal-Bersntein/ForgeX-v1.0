import {
  Check,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Pause,
  Play,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatMicroUsd } from '../core/deterministicTools';
import type {
  GeneratedMediaArtifact,
  MediaGenerationSettings,
  MediaMotionPlan,
} from '../types/quartz';

interface GeneratedMediaCardProps {
  artifact: GeneratedMediaArtifact;
  onRegenerate?: (
    artifact: GeneratedMediaArtifact,
    overrides?: Partial<MediaGenerationSettings>
  ) => void;
}

interface Particle {
  x: number;
  y: number;
  r: number;
  speedX: number;
  speedY: number;
  alpha: number;
  phase: number;
}

function createDeterministicParticles(seed: number, count: number): Particle[] {
  let state = (seed || 1337) >>> 0;
  const nextRand = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return Array.from({ length: count }, () => ({
    x: nextRand(),
    y: nextRand(),
    r: 1.2 + nextRand() * 2.8,
    speedX: (nextRand() - 0.5) * 0.08,
    speedY: -0.04 - nextRand() * 0.09,
    alpha: 0.25 + nextRand() * 0.55,
    phase: nextRand() * Math.PI * 2,
  }));
}

function sanitizeFilename(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'forgex-media'
  );
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to load synthesized image source'));
    img.src = src;
  });
}

function drawMotionFrame(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  progress: number,
  plan: MediaMotionPlan,
  particles: Particle[]
) {
  ctx.save();
  ctx.fillStyle = '#07090F';
  ctx.fillRect(0, 0, width, height);

  // Smooth eased progress 0..1
  const eased = 0.5 - 0.5 * Math.cos(progress * Math.PI);
  let scale = 1.06;
  let offsetX = 0;
  let offsetY = 0;

  if (plan.cameraMotion === 'dolly_in') {
    scale = 1.02 + eased * 0.14;
    offsetY = -eased * height * 0.015;
  } else if (plan.cameraMotion === 'pan_right') {
    scale = 1.12;
    offsetX = (eased - 0.5) * width * 0.08;
  } else if (plan.cameraMotion === 'pan_left') {
    scale = 1.12;
    offsetX = (0.5 - eased) * width * 0.08;
  } else {
    scale = 1.07 + Math.sin(progress * Math.PI * 2) * 0.03;
    offsetX = Math.sin(progress * Math.PI * 2) * width * 0.025;
    offsetY = Math.cos(progress * Math.PI * 2) * height * 0.018;
  }

  const drawW = width * scale;
  const drawH = height * scale;
  const dx = (width - drawW) / 2 + offsetX;
  const dy = (height - drawH) / 2 + offsetY;
  ctx.drawImage(img, dx, dy, drawW, drawH);

  // Dynamic atmospheric light sweep
  const sweepX = width * (0.15 + progress * 0.7);
  const sweepGrad = ctx.createRadialGradient(
    sweepX,
    height * 0.28,
    width * 0.04,
    sweepX,
    height * 0.28,
    width * 0.65
  );
  sweepGrad.addColorStop(0, `${plan.lightingPulseHex}2B`);
  sweepGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = sweepGrad;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'source-over';

  // Ambient particles
  if (plan.ambientParticles !== 'none') {
    const t = progress * plan.durationSec;
    for (const p of particles) {
      let px = (p.x + p.speedX * t) % 1;
      let py =
        plan.ambientParticles === 'rain'
          ? (p.y + Math.abs(p.speedY) * 4.5 * t) % 1
          : (p.y + p.speedY * t) % 1;
      if (px < 0) px += 1;
      if (py < 0) py += 1;
      const pulse = 0.6 + 0.4 * Math.sin(t * 2.4 + p.phase);
      ctx.globalAlpha = Math.min(0.85, p.alpha * pulse);

      if (plan.ambientParticles === 'rain') {
        ctx.strokeStyle = '#BAE6FD';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px * width, py * height);
        ctx.lineTo(px * width - 4, py * height + 18);
        ctx.stroke();
      } else {
        ctx.fillStyle =
          plan.ambientParticles === 'embers'
            ? '#FB923C'
            : plan.ambientParticles === 'stars'
              ? '#E0F2FE'
              : plan.lightingPulseHex;
        ctx.beginPath();
        ctx.arc(px * width, py * height, p.r * (width / 960), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // Subtle cinematic vignette
  const vig = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.38,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.72
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(5,7,12,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

export function GeneratedMediaCard({ artifact, onRegenerate }: GeneratedMediaCardProps) {
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);
  const [exportingWebm, setExportingWebm] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const particlesRef = useRef<Particle[]>(createDeterministicParticles(artifact.seed, 36));
  const progressRef = useRef(0);
  const isPlayingRef = useRef(true);

  const isNativeVideo = artifact.outputKind === 'video' && artifact.mimeType.startsWith('video/');
  const isSynthesizedMotion = artifact.outputKind === 'video' && !isNativeVideo;
  const motionPlan: MediaMotionPlan = artifact.motionPlan ?? {
    cameraMotion: 'dolly_in',
    durationSec: artifact.durationSec ?? 5,
    fps: 30,
    ambientParticles: 'dust',
    lightingPulseHex: artifact.paletteHexes[1] ?? '#00D8FF',
    caption: artifact.summary,
  };

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    if (!isSynthesizedMotion) return undefined;
    let cancelled = false;
    let rafId = 0;
    let lastTs = 0;

    particlesRef.current = createDeterministicParticles(artifact.seed, 36);

    void loadHtmlImage(artifact.assetUrl)
      .then((img) => {
        if (cancelled) return;
        loadedImageRef.current = img;

        const renderLoop = (ts: number) => {
          if (cancelled) return;
          if (!lastTs) lastTs = ts;
          const dt = Math.min(0.1, (ts - lastTs) / 1000);
          lastTs = ts;

          if (isPlayingRef.current) {
            progressRef.current = (progressRef.current + dt / motionPlan.durationSec) % 1;
            setProgress(progressRef.current);
          }

          const canvas = canvasRef.current;
          const ctx = canvas?.getContext('2d');
          if (canvas && ctx && loadedImageRef.current) {
            drawMotionFrame(
              ctx,
              loadedImageRef.current,
              canvas.width,
              canvas.height,
              progressRef.current,
              motionPlan,
              particlesRef.current
            );
          }

          rafId = window.requestAnimationFrame(renderLoop);
        };

        rafId = window.requestAnimationFrame(renderLoop);
      })
      .catch(() => {
        // Fallback handled cleanly via poster <img>
      });

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [
    artifact.assetUrl,
    artifact.seed,
    isSynthesizedMotion,
    motionPlan.ambientParticles,
    motionPlan.cameraMotion,
    motionPlan.durationSec,
    motionPlan.lightingPulseHex,
  ]);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(artifact.enhancedPrompt || artifact.prompt);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1600);
    } catch {
      setCopiedPrompt(false);
    }
  };

  const handleExportPng = useCallback(async () => {
    setExportError(null);
    setExportingPng(true);
    try {
      const sourceUrl = isNativeVideo ? artifact.posterUrl || artifact.assetUrl : artifact.assetUrl;
      const img = await loadHtmlImage(sourceUrl);
      const canvas = document.createElement('canvas');
      canvas.width = artifact.width;
      canvas.height = artifact.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');
      ctx.drawImage(img, 0, 0, artifact.width, artifact.height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('PNG encoding failed');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${sanitizeFilename(artifact.title)}-${artifact.aspectRatio.replace(':', 'x')}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Unable to export PNG');
    } finally {
      setExportingPng(false);
    }
  }, [artifact.aspectRatio, artifact.assetUrl, artifact.height, artifact.posterUrl, artifact.title, artifact.width, isNativeVideo]);

  const handleExportVideo = useCallback(async () => {
    setExportError(null);
    if (isNativeVideo) {
      const link = document.createElement('a');
      link.href = artifact.assetUrl;
      link.download = `${sanitizeFilename(artifact.title)}.${artifact.mimeType.includes('webm') ? 'webm' : 'mp4'}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
      setExportError('MediaRecorder WebM export is not supported in this browser.');
      return;
    }

    setExportingWebm(true);
    try {
      const img = loadedImageRef.current ?? (await loadHtmlImage(artifact.assetUrl));
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = artifact.width;
      exportCanvas.height = artifact.height;
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');

      const mimeCandidate = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
          ? 'video/webm;codecs=vp8'
          : 'video/webm';

      const stream = exportCanvas.captureStream(30);
      const recorder = new MediaRecorder(stream, {
        mimeType: mimeCandidate,
        videoBitsPerSecond: 4_500_000,
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeCandidate }));
        recorder.onerror = () => reject(new Error('WebM recording error'));
      });

      recorder.start();
      const durationMs = motionPlan.durationSec * 1000;
      const startTime = performance.now();
      const particles = createDeterministicParticles(artifact.seed, 36);

      await new Promise<void>((resolve) => {
        const step = (now: number) => {
          const elapsed = now - startTime;
          const p = Math.min(1, elapsed / durationMs);
          drawMotionFrame(ctx, img, exportCanvas.width, exportCanvas.height, p, motionPlan, particles);
          if (elapsed < durationMs) {
            window.requestAnimationFrame(step);
          } else {
            resolve();
          }
        };
        window.requestAnimationFrame(step);
      });

      recorder.stop();
      stream.getTracks().forEach((track) => track.stop());
      const blob = await donePromise;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${sanitizeFilename(artifact.title)}-${artifact.aspectRatio.replace(':', 'x')}.webm`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Unable to export WebM video');
    } finally {
      setExportingWebm(false);
    }
  }, [artifact.aspectRatio, artifact.assetUrl, artifact.height, artifact.mimeType, artifact.seed, artifact.title, artifact.width, isNativeVideo, motionPlan]);

  const currentSec = (progress * motionPlan.durationSec).toFixed(1);

  return (
    <div className="mt-3 space-y-3">
      {/* Rendered Image or Video Canvas */}
      <div className="overflow-hidden rounded-xl border border-[var(--q-border)] bg-[#07090F]">
        {isNativeVideo ? (
          <video
            src={artifact.assetUrl}
            poster={artifact.posterUrl}
            controls
            playsInline
            loop
            className="mx-auto max-h-[460px] w-full object-contain"
          />
        ) : isSynthesizedMotion ? (
          <div className="relative">
            <canvas
              ref={canvasRef}
              width={artifact.width}
              height={artifact.height}
              className="mx-auto block max-h-[460px] w-full object-contain"
              aria-label={`Animated motion render for ${artifact.title}`}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--q-border-subtle)] bg-[var(--q-surface)]/95 px-3 py-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPlaying((prev) => !prev)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--q-border)] bg-[var(--q-card)] text-[var(--q-fg)] transition-colors hover:border-[var(--q-accent)]"
                  aria-label={isPlaying ? 'Pause motion playback' : 'Play motion playback'}
                >
                  {isPlaying ? (
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1000}
                  value={Math.round(progress * 1000)}
                  onChange={(e) => {
                    const next = Number(e.target.value) / 1000;
                    progressRef.current = next;
                    setProgress(next);
                  }}
                  aria-label="Motion timeline scrubber"
                  className="h-1.5 w-28 accent-[var(--q-accent)] sm:w-44"
                />
                <span className="font-mono text-[11px] tabular-nums text-[var(--q-fg-muted)]">
                  0:{currentSec.padStart(4, '0')} / 0:{motionPlan.durationSec.toFixed(1).padStart(4, '0')}
                </span>
              </div>
              <span className="font-mono text-[11px] text-[var(--q-fg-subtle)]">
                30fps · {motionPlan.cameraMotion.replace('_', ' ')}
              </span>
            </div>
          </div>
        ) : (
          <img
            src={artifact.assetUrl}
            alt={artifact.title}
            referrerPolicy="no-referrer"
            className="mx-auto block max-h-[480px] w-full object-contain"
          />
        )}
      </div>

      {/* Title, Telemetry & Palette */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-[var(--q-fg)]">{artifact.title}</p>
            <span className="inline-flex items-center gap-1 rounded-md border border-[var(--q-border)] bg-[var(--q-canvas)] px-2 py-0.5 font-mono text-[11px] text-[var(--q-accent)]">
              {artifact.outputKind === 'video' ? (
                <Film className="h-3 w-3" aria-hidden="true" />
              ) : (
                <ImageIcon className="h-3 w-3" aria-hidden="true" />
              )}
              <span>{artifact.outputKind.toUpperCase()}</span>
            </span>
          </div>
          <p className="mt-1 font-mono text-[11px] text-[var(--q-fg-subtle)]">
            {artifact.profileLabel} · {artifact.runtimeLabel} · {artifact.width}×{artifact.height} ({artifact.aspectRatio}) · seed {artifact.seed} · {artifact.steps} steps · CFG {artifact.cfgScale} · {(artifact.latencyMs / 1000).toFixed(1)}s · {formatMicroUsd(artifact.costMicroUsd)}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {artifact.paletteHexes.map((hex) => (
            <span
              key={hex}
              title={hex}
              className="inline-block h-4 w-4 rounded border border-[var(--q-border)]"
              style={{ backgroundColor: hex }}
              aria-label={`Palette swatch ${hex}`}
            />
          ))}
        </div>
      </div>

      {artifact.enhancedPrompt && artifact.enhancedPrompt !== artifact.prompt && (
        <div className="rounded-lg border border-[var(--q-border-subtle)] bg-[var(--q-canvas)]/80 px-3 py-2 text-[11px] leading-relaxed text-[var(--q-fg-muted)]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--q-accent)]">
              Auto-Expanded Prompt
            </span>
            {artifact.styleTokens && artifact.styleTokens.length > 0 && (
              <span className="font-mono text-[10px] text-[var(--q-fg-subtle)]">
                · {artifact.styleTokens.slice(0, 4).join(' · ')}
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-[var(--q-fg-muted)]">{artifact.enhancedPrompt}</p>
        </div>
      )}

      {exportError && (
        <p className="rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-1.5 text-xs text-red-300">
          {exportError}
        </p>
      )}

      {/* Action Strip: Export PNG / Export WebM / Re-roll / Animate / Copy Prompt */}
      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--q-border-subtle)] pt-2.5">
        <button
          type="button"
          disabled={exportingPng}
          onClick={() => void handleExportPng()}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[var(--q-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--q-accent-fg)] transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {exportingPng ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{artifact.outputKind === 'video' ? 'Export PNG Frame' : 'Download PNG'}</span>
        </button>

        {artifact.outputKind === 'video' && (
          <button
            type="button"
            disabled={exportingWebm}
            onClick={() => void handleExportVideo()}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--q-accent)]/60 bg-[var(--q-accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--q-fg)] transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {exportingWebm ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--q-accent)]" aria-hidden="true" />
            ) : (
              <Film className="h-3.5 w-3.5 text-[var(--q-accent)]" aria-hidden="true" />
            )}
            <span>
              {exportingWebm
                ? `Recording ${motionPlan.durationSec}s WebM…`
                : isNativeVideo
                  ? 'Download Video'
                  : 'Export WebM Video'}
            </span>
          </button>
        )}

        {onRegenerate && (
          <>
            <button
              type="button"
              onClick={() => onRegenerate(artifact)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--q-fg-muted)] transition-colors hover:border-[var(--q-accent)] hover:text-[var(--q-fg)]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Re-roll Seed</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onRegenerate(artifact, {
                  outputKind: artifact.outputKind === 'video' ? 'image' : 'video',
                  profileId:
                    artifact.outputKind === 'video' ? 'qwen-image-2.1' : 'forgex-motion-v1',
                })
              }
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--q-fg-muted)] transition-colors hover:border-[var(--q-accent)] hover:text-[var(--q-fg)]"
            >
              {artifact.outputKind === 'video' ? (
                <>
                  <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Render Still</span>
                </>
              ) : (
                <>
                  <Film className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Animate 30fps Video</span>
                </>
              )}
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => void handleCopyPrompt()}
          className="ml-auto inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--q-fg-subtle)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
        >
          {copiedPrompt ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>Prompt Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy Prompt</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
