import { Code2, Settings, SlidersHorizontal, Trash2 } from 'lucide-react';
import { getQuartzMode } from '../modes/modeDefinitions';
import type {
  ExecutionEnvironment,
  InterfaceLayout,
  QuartzModeId,
  RequestLifecycle,
  WorkspaceProject,
} from '../types/quartz';
import { ForgeXLogo, ForgeXWordmark } from './QuartzLogo';
import { ExecutionEnvSelector, ProjectScopeSelector } from './WorkspaceSelectors';

interface TopAppBarProps {
  activeMode: QuartzModeId;
  selectedModelLabel: string;
  interfaceLayout: InterfaceLayout;
  executionEnv: ExecutionEnvironment;
  projects: WorkspaceProject[];
  activeProject: WorkspaceProject;
  lifecycle: RequestLifecycle;
  hasMessages: boolean;
  codePaneOpen: boolean;
  workspaceFileCount: number;
  onSelectExecutionEnv: (env: ExecutionEnvironment) => void;
  onSelectProject: (projectId: string) => void;
  onCreateProject: (name: string) => WorkspaceProject | null;
  onToggleCodePane: () => void;
  onClearThread: () => void;
  onOpenToolsDrawer: () => void;
  onOpenSettings: () => void;
}

export function TopAppBar({
  activeMode,
  selectedModelLabel,
  interfaceLayout,
  executionEnv,
  projects,
  activeProject,
  lifecycle,
  hasMessages,
  codePaneOpen,
  workspaceFileCount,
  onSelectExecutionEnv,
  onSelectProject,
  onCreateProject,
  onToggleCodePane,
  onClearThread,
  onOpenToolsDrawer,
  onOpenSettings,
}: TopAppBarProps) {
  const mode = getQuartzMode(activeMode);
  const showFilesButton =
    interfaceLayout === 'engineering' || activeMode === 'code' || codePaneOpen;

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--q-border)] bg-[var(--q-surface)]/92 px-4 backdrop-blur-md lg:px-6">
      {/* Zone 1: Brand + Mode identity + Desktop Execution/Project Scope */}
      <div className="flex min-w-0 items-center gap-3">
        <ForgeXLogo className="h-7 w-7 shrink-0 lg:hidden" />
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 truncate text-[15px] font-semibold leading-tight text-[var(--q-fg)]">
            <span className="lg:hidden">
              <ForgeXWordmark compact showVersion={false} />
            </span>
            <span className="hidden text-[var(--q-fg)] lg:inline">FORGEX</span>
            <span className="text-[var(--q-fg-subtle)]" aria-hidden="true">·</span>
            <span className="truncate">{mode.label}</span>
          </h1>
          <p className="truncate text-xs text-[var(--q-fg-muted)]">
            <span className="font-mono text-[11px]">{selectedModelLabel}</span>
            {lifecycle === 'loading' && (
              <>
                <span className="mx-1.5 text-[var(--q-fg-subtle)]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[var(--q-accent)]">Thinking</span>
              </>
            )}
            {lifecycle === 'streaming' && (
              <>
                <span className="mx-1.5 text-[var(--q-fg-subtle)]" aria-hidden="true">
                  ·
                </span>
                <span className="text-sky-400">Streaming</span>
              </>
            )}
            {lifecycle === 'error' && (
              <>
                <span className="mx-1.5 text-[var(--q-fg-subtle)]" aria-hidden="true">
                  ·
                </span>
                <span className="text-red-400">Attention needed</span>
              </>
            )}
          </p>
        </div>

        <div className="hidden items-center gap-1.5 border-l border-[var(--q-border-subtle)] pl-3 md:flex">
          <ExecutionEnvSelector
            executionEnv={executionEnv}
            onSelectEnv={onSelectExecutionEnv}
            placement="down"
          />
          <ProjectScopeSelector
            projects={projects}
            activeProject={activeProject}
            onSelectProject={onSelectProject}
            onCreateProject={onCreateProject}
            placement="down"
          />
        </div>
      </div>

      {/* Zone 2: Contextual controls */}
      <div className="flex shrink-0 items-center gap-1.5">
        {showFilesButton && (
          <button
            type="button"
            onClick={onToggleCodePane}
            aria-pressed={codePaneOpen}
            className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              codePaneOpen
                ? 'border-[var(--q-accent)] bg-[var(--q-accent-soft)] text-[var(--q-fg)]'
                : 'border-[var(--q-border)] bg-[var(--q-card)] text-[var(--q-fg-muted)] hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]'
            }`}
            aria-label={codePaneOpen ? 'Hide code workspace files' : 'Open code workspace files'}
          >
            <Code2 className="h-4 w-4 text-[var(--q-accent)]" aria-hidden="true" />
            <span className="hidden sm:inline">Workspace ({workspaceFileCount})</span>
          </button>
        )}

        {hasMessages && (
          <button
            type="button"
            onClick={onClearThread}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-2 rounded-lg px-2.5 text-xs font-medium text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)] whitespace-nowrap shrink-0"
            aria-label={`Clear ${mode.label} conversation`}
            title="New thread"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span className="hidden xl:inline">Clear</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenToolsDrawer}
          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-2.5 text-xs font-medium text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)] whitespace-nowrap shrink-0"
          aria-label="Open Tools, TradeMath, and Google Drive drawer"
          title="Tools & Drive"
        >
          <SlidersHorizontal className="h-4 w-4 text-[var(--q-accent)]" aria-hidden="true" />
          <span className="hidden md:inline">Tools</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-3 text-xs font-medium text-[var(--q-fg)] transition-colors hover:border-[var(--q-accent)] hover:bg-[var(--q-muted)] whitespace-nowrap shrink-0"
          aria-label="Open full workspace settings"
          title="Settings (Ctrl+,)"
        >
          <Settings className="h-4 w-4 text-[var(--q-accent)]" aria-hidden="true" />
          <span className="hidden sm:inline">Settings</span>
        </button>
      </div>
    </header>
  );
}
