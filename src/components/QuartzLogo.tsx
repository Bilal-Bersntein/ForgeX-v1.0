import {
  Bot,
  Code2,
  Layers,
  MessageSquare,
  Orbit,
} from 'lucide-react';
import { useId } from 'react';
import type { QuartzModeId } from '../types/quartz';

interface ForgeXLogoProps {
  className?: string;
  glow?: boolean;
}

/**
 * Flagship FORGEX v1.0 aerodynamic sweeping layered wing-blade "F" monogram
 * transitioning from luminous electric cyan (#00F0FF) -> azure/cobalt (#0055FF) -> ultraviolet (#7B2CBF).
 */
export function ForgeXLogo({ className = 'w-8 h-8', glow = false }: ForgeXLogoProps) {
  const uid = useId().replace(/:/g, '');
  const topBladeId = `fx-top-${uid}`;
  const topSheenId = `fx-sheen-${uid}`;
  const midBladeId = `fx-mid-${uid}`;
  const spineId = `fx-spine-${uid}`;
  const backWingId = `fx-back-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      className={`${className} ${glow ? 'forgex-logo-glow' : ''}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={topBladeId} x1="8%" y1="70%" x2="98%" y2="10%">
          <stop offset="0%" stopColor="#0055FF" />
          <stop offset="52%" stopColor="#00A6FF" />
          <stop offset="100%" stopColor="#00F0FF" />
        </linearGradient>
        <linearGradient id={topSheenId} x1="0%" y1="50%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#5CEEFF" stopOpacity="0.1" />
          <stop offset="65%" stopColor="#7DF7FF" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#E6FFFF" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id={midBladeId} x1="6%" y1="92%" x2="96%" y2="28%">
          <stop offset="0%" stopColor="#7B2CBF" />
          <stop offset="40%" stopColor="#1D63FF" />
          <stop offset="78%" stopColor="#00B8FF" />
          <stop offset="100%" stopColor="#00F0FF" />
        </linearGradient>
        <linearGradient id={spineId} x1="0%" y1="100%" x2="80%" y2="0%">
          <stop offset="0%" stopColor="#A63DFF" />
          <stop offset="50%" stopColor="#5B2EFF" />
          <stop offset="100%" stopColor="#0055FF" />
        </linearGradient>
        <linearGradient id={backWingId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0044CC" />
          <stop offset="100%" stopColor="#0088FF" />
        </linearGradient>
      </defs>

      {/* Rear swept cobalt wing edge */}
      <path
        d="M14 58 L20 40 C22.5 32.5 29.5 26.5 38 22.5 L29 44 L14 58 Z"
        fill={`url(#${backWingId})`}
        opacity="0.95"
      />

      {/* Primary upper aerodynamic wing blade */}
      <path
        d="M23 50 L31.5 27 C35 17.5 43.5 13 54.5 13 L107 13 L95.5 27.5 C91.8 32.2 86.2 34.8 79.8 34.8 L44.5 34.8 C38 34.8 33.2 38.2 29.8 44.5 L23 50 Z"
        fill={`url(#${topBladeId})`}
      />

      {/* Luminous forward-soaring upper bevel highlight */}
      <path
        d="M36 27 C39.5 19.5 46.5 16 55.5 16 L102 16 L95.5 23.8 C92.5 27.2 88.2 28.6 83 28.6 L47 28.6 C41.5 28.6 38.2 29.8 36 27 Z"
        fill={`url(#${topSheenId})`}
      />

      {/* Overlapping violet under-fold accent */}
      <path
        d="M35 80 L54 78 L37 97 L30 91 Z"
        fill={`url(#${spineId})`}
        opacity="0.9"
      />

      {/* Sweeping lower blade & tapered ultraviolet tail */}
      <path
        d="M17 108 L26.5 63.5 C29.2 50.5 39.2 43.5 53 43.5 L92 43.5 L81.8 57.5 C78.5 62 73.2 64.5 67 64.5 L47.5 64.5 C42 64.5 38.2 67.8 36.6 73.4 L31.5 92.2 L17 108 Z"
        fill={`url(#${midBladeId})`}
      />

      {/* Crisp internal aerodynamic ridge on lower blade */}
      <path
        d="M35.5 61 C38.8 52.5 45.2 48.2 54.5 48.2 L86.5 48.2 L81 55.2 C78.5 58.2 74.8 59.5 70 59.5 L44.5 59.5 C40.5 59.5 37.5 60.2 35.5 61 Z"
        fill={`url(#${topSheenId})`}
        opacity="0.65"
      />
    </svg>
  );
}

/** Backwards-compatible alias so existing imports stay intact */
export const QuartzLogo = ForgeXLogo;

/**
 * Animated 3D rotating/dancing vector FORGEX emblem used while thinking or streaming.
 */
export function ForgeXThinkingLogo({
  size = 'md',
}: {
  size?: 'sm' | 'md';
}) {
  const outer = size === 'sm' ? 'h-6 w-6' : 'h-10 w-10';
  const inner = size === 'sm' ? 'h-4 w-4' : 'h-7 w-7';

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${outer}`}
      aria-hidden="true"
    >
      <span className="forgex-orbit-ring pointer-events-none absolute inset-0 rounded-full border border-dashed border-[var(--q-accent)]/40" />
      <span className="forgex-3d-dancer inline-flex items-center justify-center">
        <ForgeXLogo className={inner} glow />
      </span>
    </span>
  );
}

export function ForgeXWordmark({
  compact = false,
  showVersion = true,
}: {
  compact?: boolean;
  showVersion?: boolean;
}) {
  return (
    <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
      <span
        className={`forgex-display font-bold tracking-[0.08em] text-[var(--q-fg)] ${
          compact ? 'text-[15px]' : 'text-lg'
        }`}
      >
        FORGE
        <span className="forgex-gradient-text">X</span>
      </span>
      {showVersion && (
        <span className="font-mono text-[10px] font-semibold tracking-normal text-[var(--q-fg-subtle)]">
          v1.0
        </span>
      )}
    </span>
  );
}

interface ModeIconProps {
  modeId: QuartzModeId;
  className?: string;
}

export function ModeIcon({ modeId, className = 'w-5 h-5' }: ModeIconProps) {
  switch (modeId) {
    case 'chat':
      return <MessageSquare className={className} aria-hidden="true" />;
    case 'apps':
      return <Bot className={className} aria-hidden="true" />;
    case 'media':
      return <Layers className={className} aria-hidden="true" />;
    case 'code':
      return <Code2 className={className} aria-hidden="true" />;
    case 'games':
      return <Orbit className={className} aria-hidden="true" />;
  }
}
