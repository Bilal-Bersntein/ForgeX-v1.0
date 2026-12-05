import { Check, Download, FolderGit2, Plug, Settings } from 'lucide-react';
import { QUARTZ_MODE_ORDER, QUARTZ_MODES } from '../modes/modeDefinitions';
import type { InterfaceLayout, QuartzModeId, WorkspaceProject } from '../types/quartz';
import { ForgeXLogo, ForgeXWordmark, ModeIcon } from './QuartzLogo';

interface DesktopModeRailProps {
  activeMode: QuartzModeId;
  threadCounts: Record<QuartzModeId, number>;
  interfaceLayout: InterfaceLayout;
  projects: WorkspaceProject[];
  activeProject: WorkspaceProject;
  collapsed?: boolean;
  onSelectMode: (modeId: QuartzModeId) => void;
  onSelectProject: (projectId: string) => void;
  onOpenPlugins?: () => void;
  onOpenDownloadApp?: () => void;
  onOpenSettings: () => void;
}

export function DesktopModeRail({
  activeMode,
  threadCounts,
  interfaceLayout,
  projects,
  activeProject,
  collapsed = false,
  onSelectMode,
  onSelectProject,
  onOpenPlugins,
  onOpenDownloadApp,
  onOpenSettings,
}: DesktopModeRailProps) {
  if (collapsed) return null;

  const visibleModes =
    interfaceLayout === 'knowledge'
      ? (['chat', 'media', 'apps', 'code'] as QuartzModeId[])
      : QUARTZ_MODE_ORDER;

  return (
    <aside
      aria-label="FORGEX modes"
      className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[var(--q-border)] lg:bg-[var(--q-surface)]"
    >
      <div className="flex h-14 items-center gap-2.5 border-b border-[var(--q-border)] px-5">
        <ForgeXLogo className="h-7 w-7 shrink-0" />
        <ForgeXWordmark compact />
      </div>

      <div className="quartz-scroll flex-1 overflow-y-auto p-3">
        <nav className="space-y-1" aria-label="Primary mode switcher">
          <p className="px-3 pb-2 pt-1 text-xs font-medium text-[var(--q-fg-subtle)]">
            {interfaceLayout === 'knowledge' ? 'Knowledge Suite' : 'FORGEX Suite'}
          </p>
          {visibleModes.map((modeId) => {
            const mode = QUARTZ_MODES[modeId];
            const isActive = activeMode === modeId;
            const count = threadCounts[modeId];

            return (
              <button
                key={modeId}
                type="button"
                onClick={() => onSelectMode(modeId)}
                aria-current={isActive ? 'page' : undefined}
                className={`group flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-left transition-colors ${
                  isActive
                    ? 'bg-[var(--q-accent-soft)] text-[var(--q-fg)] ring-1 ring-inset ring-[var(--q-accent)]/50'
                    : 'text-[var(--q-fg-muted)] hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <ModeIcon
                    modeId={modeId}
                    className={`h-5 w-5 shrink-0 transition-colors ${
                      isActive
                        ? 'text-[var(--q-accent)]'
                        : 'text-[var(--q-fg-subtle)] group-hover:text-[var(--q-fg)]'
                    }`}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold whitespace-nowrap">
                      {mode.label}
                    </span>
                    <span className="block truncate text-xs text-[var(--q-fg-subtle)]">
                      {mode.surfaceName}
                    </span>
                  </span>
                </span>
                {count > 0 && (
                  <span className="font-mono text-xs tabular-nums text-[var(--q-fg-subtle)] shrink-0">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {interfaceLayout === 'engineering' && (
          <div className="mt-5 border-t border-[var(--q-border-subtle)] pt-4">
            <p className="px-3 pb-1.5 text-xs font-medium text-[var(--q-fg-subtle)]">
              Projects
            </p>
            <ul className="space-y-0.5">
              {projects.map((proj) => {
                const isActive = proj.id === activeProject.id;
                return (
                  <li key={proj.id}>
                    <button
                      type="button"
                      onClick={() => onSelectProject(proj.id)}
                      className={`flex min-h-[36px] w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left transition-colors ${
                        isActive
                          ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                          : 'text-[var(--q-fg-muted)] hover:bg-[var(--q-card)] hover:text-[var(--q-fg)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <FolderGit2
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isActive ? 'text-[var(--q-accent)]' : 'text-[var(--q-fg-subtle)]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate font-mono text-xs font-medium">
                          {proj.name}
                        </span>
                      </span>
                      {isActive && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-[var(--q-accent)]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {/* Bottom Plugins, Download App & Settings Trigger */}
      <div className="space-y-0.5 border-t border-[var(--q-border)] p-3">
        {onOpenDownloadApp && (
          <button
            type="button"
            onClick={onOpenDownloadApp}
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] px-3 py-1.5 text-left text-xs font-semibold text-[var(--q-fg)] transition-colors hover:border-[var(--q-accent)] hover:bg-[var(--q-muted)]"
          >
            <Download className="h-4 w-4 text-[var(--q-accent)]" aria-hidden="true" />
            <span>Download App</span>
            <span className="ml-auto font-mono text-[10px] text-[var(--q-fg-subtle)]">Signed</span>
          </button>
        )}
        {onOpenPlugins && (
          <button
            type="button"
            onClick={onOpenPlugins}
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-left text-xs font-semibold text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
          >
            <Plug className="h-4 w-4 text-[var(--q-fg-subtle)]" aria-hidden="true" />
            <span>Plugins &amp; Skills</span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-left text-xs font-semibold text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
        >
          <Settings className="h-4 w-4 text-[var(--q-fg-subtle)]" aria-hidden="true" />
          <span>Settings</span>
          <span className="ml-auto font-mono text-[10px] text-[var(--q-fg-subtle)]">Ctrl+,</span>
        </button>
        <p className="mt-2 px-3 text-[11px] font-medium text-[var(--q-fg-subtle)]">
          FORGEX v1.0 · Threadforge Inc.
        </p>
      </div>
    </aside>
  );
}

interface MobileBottomModeBarProps {
  activeMode: QuartzModeId;
  threadCounts: Record<QuartzModeId, number>;
  onSelectMode: (modeId: QuartzModeId) => void;
}

export function MobileBottomModeBar({
  activeMode,
  threadCounts,
  onSelectMode,
}: MobileBottomModeBarProps) {
  return (
    <nav
      aria-label="FORGEX mode navigation"
      className="z-30 shrink-0 border-t border-[var(--q-border)] bg-[var(--q-surface)] backdrop-blur-md lg:hidden"
    >
      <div className="grid h-16 grid-cols-5 items-center px-1">
        {QUARTZ_MODE_ORDER.map((modeId) => {
          const mode = QUARTZ_MODES[modeId];
          const isActive = activeMode === modeId;
          const count = threadCounts[modeId];

          return (
            <button
              key={modeId}
              type="button"
              onClick={() => onSelectMode(modeId)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 transition-colors ${
                isActive
                  ? 'text-[var(--q-fg)]'
                  : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg-muted)]'
              }`}
            >
              <span
                className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                  isActive ? 'bg-[var(--q-accent-soft)] text-[var(--q-accent)]' : 'bg-transparent'
                }`}
              >
                <ModeIcon modeId={modeId} className="h-[19px] w-[19px]" />
              </span>
              <span className="flex items-center gap-1 text-[11px] font-medium leading-none whitespace-nowrap">
                <span>{mode.shortLabel}</span>
                {count > 0 && (
                  <span className="font-mono text-[10px] tabular-nums text-[var(--q-fg-subtle)]">
                    {count}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
