import {
  Check,
  ChevronDown,
  Cloud,
  FolderGit2,
  FolderPlus,
  HardDrive,
  Laptop,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ExecutionEnvironment, WorkspaceProject } from '../types/quartz';

const ENV_OPTIONS: Array<{
  id: ExecutionEnvironment;
  label: string;
  sublabel: string;
  icon: typeof Cloud;
}> = [
  {
    id: 'remote',
    label: 'Remote',
    sublabel: 'Hosted / Cloud · Forgecore, Ollama Cloud & Gemini',
    icon: Cloud,
  },
  {
    id: 'local',
    label: 'Local',
    sublabel: 'Local Ollama (localhost:11434) · $0.0000',
    icon: Laptop,
  },
  {
    id: 'offline',
    label: 'Fallback',
    sublabel: 'Built-in Local Fallback engine · $0.0000',
    icon: HardDrive,
  },
];

interface ExecutionEnvSelectorProps {
  executionEnv: ExecutionEnvironment;
  onSelectEnv: (env: ExecutionEnvironment) => void;
  placement?: 'up' | 'down';
}

export function ExecutionEnvSelector({
  executionEnv,
  onSelectEnv,
  placement = 'up',
}: ExecutionEnvSelectorProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const current = ENV_OPTIONS.find((o) => o.id === executionEnv) ?? ENV_OPTIONS[0];
  const Icon = current.icon;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)] whitespace-nowrap shrink-0"
        title={`Execution environment: ${current.label} (${current.sublabel})`}
      >
        <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--q-fg-subtle)]" aria-hidden="true" />
        <span>{current.label}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--q-fg-subtle)]" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Execution environment"
          className={`absolute left-0 z-50 w-64 overflow-hidden rounded-xl border border-[var(--q-border)] bg-[var(--q-surface)] p-1.5 shadow-2xl ${
            placement === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'
          }`}
        >
          {ENV_OPTIONS.map((opt) => {
            const OptIcon = opt.icon;
            const selected = opt.id === executionEnv;
            return (
              <button
                key={opt.id}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onSelectEnv(opt.id);
                  setOpen(false);
                }}
                className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                  selected
                    ? 'bg-[var(--q-accent-soft)] text-[var(--q-fg)]'
                    : 'text-[var(--q-fg-muted)] hover:bg-[var(--q-card)] hover:text-[var(--q-fg)]'
                }`}
              >
                <div className="flex min-w-0 items-start gap-2">
                  <OptIcon
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      selected ? 'text-[var(--q-accent)]' : 'text-[var(--q-fg-subtle)]'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold">{opt.label}</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--q-fg-subtle)]">
                      {opt.sublabel}
                    </p>
                  </div>
                </div>
                {selected && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--q-accent)]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface ProjectScopeSelectorProps {
  projects: WorkspaceProject[];
  activeProject: WorkspaceProject;
  onSelectProject: (projectId: string) => void;
  onCreateProject: (name: string) => WorkspaceProject | null;
  placement?: 'up' | 'down';
}

export function ProjectScopeSelector({
  projects,
  activeProject,
  onSelectProject,
  onCreateProject,
  placement = 'up',
}: ProjectScopeSelectorProps) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setAdding(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setAdding(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const handleCreate = () => {
    if (!newName.trim()) return;
    onCreateProject(newName.trim());
    setNewName('');
    setAdding(false);
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--q-accent)]/55 bg-[var(--q-canvas)] px-2.5 py-1 text-xs font-semibold text-[var(--q-fg)] transition-colors hover:border-[var(--q-accent)] hover:bg-[var(--q-muted)] whitespace-nowrap shrink-0"
        title={`Active project scope: ${activeProject.name} (${activeProject.files.length} files)`}
      >
        <FolderGit2 className="h-3.5 w-3.5 shrink-0 text-[var(--q-accent)]" aria-hidden="true" />
        <span className="max-w-[140px] truncate font-mono">{activeProject.name}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--q-fg-subtle)]" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Workspace project scope"
          className={`absolute left-0 z-50 w-72 overflow-hidden rounded-xl border border-[var(--q-border)] bg-[var(--q-surface)] shadow-2xl ${
            placement === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'
          }`}
        >
          <div className="flex items-center justify-between border-b border-[var(--q-border-subtle)] px-3 py-2">
            <span className="text-[11px] font-semibold text-[var(--q-fg-subtle)]">
              Project Workspace Scope
            </span>
            <button
              type="button"
              onClick={() => setAdding((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[var(--q-accent)] transition-colors hover:bg-[var(--q-muted)]"
            >
              <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New</span>
            </button>
          </div>

          {adding && (
            <div
              role="group"
              aria-label="Create new project scope"
              className="flex items-center gap-1.5 border-b border-[var(--q-border-subtle)] bg-[var(--q-card)] p-2"
            >
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCreate();
                  }
                }}
                placeholder="e.g. mobile-api/"
                autoFocus
                className="min-h-[32px] flex-1 rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2 font-mono text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:border-[var(--q-accent)] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCreate}
                disabled={!newName.trim()}
                className="min-h-[32px] rounded-lg bg-[var(--q-accent)] px-2.5 text-xs font-semibold text-[var(--q-accent-fg)] disabled:opacity-50"
              >
                Add
              </button>
            </div>
          )}

          <ul className="quartz-scroll max-h-60 space-y-1 overflow-y-auto p-1.5">
            {projects.map((proj) => {
              const selected = proj.id === activeProject.id;
              return (
                <li key={proj.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProject(proj.id);
                      setOpen(false);
                    }}
                    className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      selected
                        ? 'bg-[var(--q-accent-soft)] text-[var(--q-fg)]'
                        : 'text-[var(--q-fg-muted)] hover:bg-[var(--q-card)] hover:text-[var(--q-fg)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-mono text-xs font-semibold text-[var(--q-fg)]">
                          {proj.name}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--q-fg-subtle)] whitespace-nowrap">
                          {proj.files.length} {proj.files.length === 1 ? 'file' : 'files'}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--q-fg-subtle)]">
                        {proj.description}
                      </p>
                    </div>
                    {selected && (
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--q-accent)]" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
