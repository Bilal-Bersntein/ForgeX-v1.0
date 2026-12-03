import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FilePlus2,
  FolderTree,
  Link2,
  Link2Off,
  Package,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { WorkspaceFile } from '../types/quartz';
import { MarkdownContent } from './MarkdownContent';

interface CodeWorkspacePaneProps {
  open: boolean;
  projectName: string;
  files: WorkspaceFile[];
  activeFile: WorkspaceFile | null;
  includeActiveFileContext: boolean;
  lastUndoSnapshot: { fileId: string; path: string; previousContent: string } | null;
  onClose: () => void;
  onSelectFile: (fileId: string) => void;
  onCreateFile: (path: string) => WorkspaceFile | null;
  onUpdateContent: (fileId: string, content: string) => void;
  onDeleteFile: (fileId: string) => void;
  onToggleIncludeContext: () => void;
  onUndoApply: () => void;
  onExportProject: () => void;
}

function getFileName(filePath: string): string {
  const parts = filePath.split('/');
  return parts[parts.length - 1] || filePath;
}

function getDirName(filePath: string): string {
  const parts = filePath.split('/');
  return parts.length > 1 ? parts.slice(0, -1).join('/') : 'root';
}

function buildSandboxedHtmlDoc(rawContent: string, language: string): string {
  const cspMeta =
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:;\">";
  if (language === 'svg' || rawContent.trim().startsWith('<svg')) {
    return `<!doctype html><html><head><meta charset="utf-8">${cspMeta}<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0B1120;color:#F8FAFC;}</style></head><body>${rawContent}</body></html>`;
  }
  if (/<head[^>]*>/i.test(rawContent)) {
    return rawContent.replace(/<head([^>]*)>/i, `<head$1>${cspMeta}`);
  }
  if (/<html[^>]*>/i.test(rawContent)) {
    return rawContent.replace(/<html([^>]*)>/i, `<html$1><head>${cspMeta}</head>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8">${cspMeta}<style>body{margin:0;padding:16px;font-family:system-ui,sans-serif;background:#0B1120;color:#F8FAFC;}</style></head><body>${rawContent}</body></html>`;
}

function EditorSurface({
  projectName,
  files,
  activeFile,
  includeActiveFileContext,
  lastUndoSnapshot,
  onClose,
  onSelectFile,
  onCreateFile,
  onUpdateContent,
  onDeleteFile,
  onToggleIncludeContext,
  onUndoApply,
  onExportProject,
}: Omit<CodeWorkspacePaneProps, 'open'>) {
  const [creating, setCreating] = useState(false);
  const [newPath, setNewPath] = useState('');
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<'editor' | 'preview'>('editor');
  const [explorerOpen, setExplorerOpen] = useState(true);

  const lineCount = activeFile ? activeFile.content.split('\n').length : 0;

  const isHtmlPreviewable = Boolean(
    activeFile &&
      (activeFile.language === 'html' ||
        activeFile.path.endsWith('.html') ||
        activeFile.path.endsWith('.svg'))
  );
  const isMarkdownPreviewable = Boolean(
    activeFile && (activeFile.language === 'markdown' || activeFile.path.endsWith('.md'))
  );
  const htmlPreviewFile = useMemo(
    () =>
      files.find((f) => f.language === 'html' || f.path.endsWith('.html') || f.path.endsWith('.svg')) ??
      null,
    [files]
  );

  const previewDoc = useMemo(() => {
    if (!activeFile) return '';
    if (isHtmlPreviewable) {
      return buildSandboxedHtmlDoc(activeFile.content, activeFile.language);
    }
    return '';
  }, [activeFile, isHtmlPreviewable]);

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newPath.trim();
    if (!trimmed) return;
    onCreateFile(trimmed);
    setNewPath('');
    setCreating(false);
    setViewMode('editor');
  };

  const handleCopy = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = getFileName(activeFile.path);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleEditorKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab' && activeFile) {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next =
        activeFile.content.slice(0, start) + '  ' + activeFile.content.slice(end);
      onUpdateContent(activeFile.id, next);
      window.requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--q-surface)] text-[var(--q-fg)]">
      {/* Header */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--q-border)] px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setExplorerOpen((prev) => !prev)}
            aria-pressed={explorerOpen}
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
              explorerOpen
                ? 'bg-[var(--q-accent-soft)] text-[var(--q-accent)]'
                : 'text-[var(--q-fg-subtle)] hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]'
            }`}
            aria-label="Toggle file explorer"
            title="Toggle file explorer"
          >
            <FolderTree className="h-4 w-4" aria-hidden="true" />
          </button>
          <h2 className="truncate font-mono text-xs font-semibold text-[var(--q-fg)]">
            {projectName}
          </h2>
          <span className="font-mono text-xs text-[var(--q-fg-subtle)] whitespace-nowrap">
            ({files.length})
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {lastUndoSnapshot && (
            <button
              type="button"
              onClick={onUndoApply}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-2 text-xs font-medium text-[var(--q-fg-muted)] transition-colors hover:border-[var(--q-accent)] hover:text-[var(--q-fg)] whitespace-nowrap shrink-0"
              title={`Restore previous version of ${lastUndoSnapshot.path}`}
            >
              <RotateCcw className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <span>Undo</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCreating((prev) => !prev)}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 text-xs font-medium text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)] whitespace-nowrap shrink-0"
            aria-label="Create new workspace file"
            title="New file"
          >
            <FilePlus2 className="h-4 w-4 text-[var(--q-accent)]" aria-hidden="true" />
            <span className="hidden sm:inline">New</span>
          </button>
          <button
            type="button"
            onClick={onExportProject}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 text-xs font-medium text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)] whitespace-nowrap shrink-0"
            aria-label="Export workspace bundle"
            title="Export workspace"
          >
            <Package className="h-4 w-4 text-[var(--q-accent)]" aria-hidden="true" />
            <span className="hidden xl:inline">Export</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[var(--q-fg-subtle)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
            aria-label="Close code workspace"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Inline New File Form */}
      {creating && (
        <form
          onSubmit={handleCreateSubmit}
          className="flex shrink-0 items-center gap-2 border-b border-[var(--q-border)] bg-[var(--q-card)] px-3 py-2"
        >
          <input
            type="text"
            value={newPath}
            onChange={(e) => setNewPath(e.target.value)}
            placeholder="e.g. src/preview/demo.html or src/utils/retry.ts"
            autoFocus
            className="min-h-[34px] flex-1 rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2.5 font-mono text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:border-[var(--q-accent)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newPath.trim()}
            className="inline-flex min-h-[34px] items-center justify-center rounded-lg bg-[var(--q-accent)] px-3 text-xs font-semibold text-[var(--q-accent-fg)] transition-opacity hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Create
          </button>
          <button
            type="button"
            onClick={() => {
              setCreating(false);
              setNewPath('');
            }}
            className="inline-flex min-h-[34px] items-center justify-center rounded-lg px-2 text-xs text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Active File Sub-toolbar */}
      {activeFile && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--q-border-subtle)] bg-[var(--q-card)] px-3 py-2 text-xs">
          <div className="flex items-center gap-1 rounded-lg bg-[var(--q-canvas)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('editor')}
              className={`inline-flex min-h-[28px] items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'editor'
                  ? 'bg-[var(--q-accent)] text-[var(--q-accent-fg)]'
                  : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Editor</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`inline-flex min-h-[28px] items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'preview'
                  ? 'bg-[var(--q-accent)] text-[var(--q-accent-fg)]'
                  : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Preview</span>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onToggleIncludeContext}
              aria-pressed={includeActiveFileContext}
              className={`inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                includeActiveFileContext
                  ? 'bg-[var(--q-accent-soft)] text-[var(--q-accent)]'
                  : 'text-[var(--q-fg-subtle)] hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]'
              }`}
              title="Automatically send active file as context with Code prompts"
            >
              {includeActiveFileContext ? (
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Link2Off className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{includeActiveFileContext ? 'In context' : 'Excluded'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)] whitespace-nowrap shrink-0"
              aria-label="Copy file contents"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex min-h-[28px] items-center justify-center rounded-md px-2 text-[11px] font-medium text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
              aria-label={`Download ${activeFile.path}`}
              title="Download active file"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Explorer + Editor/Preview Split Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {explorerOpen && (
          <nav
            aria-label="Workspace file explorer"
            className="quartz-scroll w-44 shrink-0 overflow-y-auto border-r border-[var(--q-border-subtle)] bg-[var(--q-canvas)] p-2 sm:w-48"
          >
            <p className="px-2 pb-1.5 text-[11px] font-semibold text-[var(--q-fg-subtle)]">
              Files
            </p>
            <ul className="space-y-1">
              {files.map((file) => {
                const isActive = activeFile?.id === file.id;
                return (
                  <li
                    key={file.id}
                    className={`group flex items-center justify-between rounded-lg transition-colors ${
                      isActive
                        ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                        : 'text-[var(--q-fg-muted)] hover:bg-[var(--q-card)] hover:text-[var(--q-fg)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectFile(file.id)}
                      className="min-w-0 flex-1 px-2 py-1.5 text-left"
                      title={file.path}
                    >
                      <div className="flex items-center gap-1.5">
                        <FileCode2
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isActive ? 'text-[var(--q-accent)]' : 'text-[var(--q-fg-subtle)]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate font-mono text-xs font-medium">
                          {getFileName(file.path)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate pl-5 font-mono text-[10px] text-[var(--q-fg-subtle)]">
                        {getDirName(file.path)}
                      </p>
                    </button>
                    {files.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteFile(file.id)}
                        className="mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--q-fg-subtle)] opacity-0 transition-opacity hover:bg-[var(--q-canvas)] hover:text-red-400 group-hover:opacity-100 focus:opacity-100"
                        aria-label={`Remove ${file.path}`}
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>
        )}

        {/* Active File Editor or Sandboxed Live Preview */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--q-canvas)]">
          {activeFile && (
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--q-border-subtle)] px-3.5 py-1.5 font-mono text-[11px] text-[var(--q-fg-subtle)]">
              <span className="truncate text-[var(--q-fg-muted)]">{activeFile.path}</span>
              <span className="shrink-0 tabular-nums">{lineCount} lines</span>
            </div>
          )}

          {!activeFile ? (
            <div className="flex flex-1 items-center justify-center p-6 text-xs text-[var(--q-fg-subtle)]">
              Create or select a file to begin editing.
            </div>
          ) : viewMode === 'editor' ? (
            <div className="relative min-h-0 flex-1">
              <label htmlFor="quartz-code-editor" className="sr-only">
                Editing {activeFile.path}
              </label>
              <textarea
                id="quartz-code-editor"
                value={activeFile.content}
                onChange={(e) => onUpdateContent(activeFile.id, e.target.value)}
                onKeyDown={handleEditorKeyDown}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                className="quartz-scroll h-full w-full resize-none bg-transparent p-4 font-mono text-[13px] leading-relaxed text-[var(--q-fg)] focus:outline-none"
              />
            </div>
          ) : isHtmlPreviewable ? (
            <iframe
              title={`Live preview of ${activeFile.path}`}
              srcDoc={previewDoc}
              sandbox="allow-scripts"
              className="h-full w-full flex-1 border-0 bg-[var(--q-canvas)]"
            />
          ) : isMarkdownPreviewable ? (
            <div className="quartz-scroll flex-1 overflow-y-auto p-4">
              <MarkdownContent content={activeFile.content} />
            </div>
          ) : (
            <div className="quartz-scroll flex flex-1 flex-col gap-3 overflow-y-auto p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] px-3.5 py-2.5 text-xs text-[var(--q-fg-muted)]">
                <span>
                  Live iframe preview renders <span className="font-mono text-[var(--q-fg)]">.html</span> and{' '}
                  <span className="font-mono text-[var(--q-fg)]">.svg</span> files in isolation.
                </span>
                {htmlPreviewFile && (
                  <button
                    type="button"
                    onClick={() => onSelectFile(htmlPreviewFile.id)}
                    className="rounded-lg bg-[var(--q-accent)] px-2.5 py-1 text-xs font-semibold text-[var(--q-accent-fg)] transition-opacity hover:opacity-90 whitespace-nowrap"
                  >
                    Preview {getFileName(htmlPreviewFile.path)}
                  </button>
                )}
              </div>
              <pre className="quartz-scroll flex-1 overflow-x-auto rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-3.5 font-mono text-[12.5px] leading-relaxed text-[var(--q-fg)]">
                <code>{activeFile.content}</code>
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function CodeWorkspacePane(props: CodeWorkspacePaneProps) {
  if (!props.open) return null;

  return (
    <>
      <aside
        aria-label="Code workspace explorer, editor, and live preview"
        className="hidden lg:flex lg:w-[46%] xl:w-[44%] shrink-0 flex-col border-l border-[var(--q-border)] bg-[var(--q-surface)]"
      >
        <EditorSurface {...props} />
      </aside>

      <div
        className="fixed inset-0 z-40 flex flex-col bg-[var(--q-surface)] lg:hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Code workspace explorer, editor, and live preview"
      >
        <EditorSurface {...props} />
      </div>
    </>
  );
}
