import {
  CheckCircle2,
  Database,
  FileText,
  Loader2,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';

interface KnowledgeDocItem {
  id: string;
  title: string;
  filename: string;
  sizeBytes: number;
  status: 'ingested';
  chunkCount: number;
  sha256: string;
  ingestedAt: number;
  preview: string;
}

interface KnowledgeHitItem {
  docId: string;
  docTitle: string;
  chunkIndex: number;
  score: number;
  excerpt: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function KnowledgeBasePanel() {
  const [docs, setDocs] = useState<KnowledgeDocItem[]>([]);
  const [pendingNames, setPendingNames] = useState<string[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [hits, setHits] = useState<KnowledgeHitItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDocuments = useCallback(async () => {
    try {
      const res = await fetch('/api/forgex/knowledge');
      const data = (await res.json()) as { ok?: boolean; documents?: KnowledgeDocItem[] };
      if (data.ok && Array.isArray(data.documents)) {
        setDocs(data.documents);
      }
    } catch {
      setStatusError('Could not load knowledge index.');
    }
  }, []);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  const ingestFiles = async (fileList: File[]) => {
    if (fileList.length === 0) return;
    setStatusError(null);
    const names = fileList.slice(0, 6).map((f) => f.name);
    setPendingNames((prev) => [...names, ...prev]);

    for (const file of fileList.slice(0, 6)) {
      try {
        const content = await file.text();
        const res = await fetch('/api/forgex/knowledge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: file.name.replace(/\.[^.]+$/, ''),
            filename: file.name,
            mimeType: file.type || 'text/plain',
            content,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          documents?: KnowledgeDocItem[];
        };
        if (data.ok && Array.isArray(data.documents)) {
          setDocs(data.documents);
        } else if (data.error) {
          setStatusError(data.error);
        }
      } catch {
        setStatusError(`Failed to ingest ${file.name}`);
      } finally {
        setPendingNames((prev) => prev.filter((n) => n !== file.name));
      }
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    void ingestFiles(Array.from(e.dataTransfer.files));
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    void ingestFiles(Array.from(e.target.files ?? []));
    e.target.value = '';
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/forgex/knowledge/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { documents?: KnowledgeDocItem[] };
      if (Array.isArray(data.documents)) setDocs(data.documents);
    } catch {
      setStatusError('Unable to delete document.');
    }
  };

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setHits([]);
      return;
    }
    setSearching(true);
    setStatusError(null);
    try {
      const res = await fetch('/api/forgex/knowledge/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, limit: 4 }),
      });
      const data = (await res.json()) as { ok?: boolean; hits?: KnowledgeHitItem[] };
      if (data.ok && Array.isArray(data.hits)) {
        setHits(data.hits);
      }
    } catch {
      setStatusError('Semantic search failed.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--q-fg)]">Enterprise Knowledge RAG</h3>
          <span className="font-mono text-[11px] tabular-nums text-[var(--q-fg-subtle)]">
            {docs.length} indexed
          </span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-[var(--q-fg-subtle)]">
          Upload specs, docs, or code files. FORGEX automatically grounds chat &amp; coding answers in these verified sources.
        </p>
      </div>

      {/* Drag-and-Drop / File Picker Ingestion Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`rounded-xl border border-dashed p-4 text-center transition-colors ${
          dragActive
            ? 'border-[var(--q-accent)] bg-[var(--q-accent-soft)]'
            : 'border-[var(--q-border)] bg-[var(--q-canvas)]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".md,.txt,.json,.ts,.tsx,.js,.py,.csv,.html,.yaml,.yml,.sql"
          onChange={handleFileChange}
          className="hidden"
        />
        <Upload className="mx-auto h-5 w-5 text-[var(--q-accent)]" aria-hidden="true" />
        <p className="mt-1.5 text-xs font-medium text-[var(--q-fg)]">
          Drop documents here to ingest
        </p>
        <p className="mt-0.5 text-[11px] text-[var(--q-fg-subtle)]">
          Markdown, text, JSON, code, CSV, or architecture specs
        </p>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="mt-3 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[var(--q-accent)] px-3 text-xs font-semibold text-[var(--q-accent-fg)] transition-opacity hover:opacity-90"
        >
          <Database className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add files</span>
        </button>
      </div>

      {statusError && (
        <p className="rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {statusError}
        </p>
      )}

      {/* Semantic Retrieval Test Bar */}
      <form onSubmit={(e) => void handleSearch(e)} className="flex gap-1.5">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--q-fg-subtle)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Semantic search across indexed docs…"
            className="min-h-[36px] w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] py-1.5 pr-2.5 pl-8 text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:border-[var(--q-accent)] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={searching}
          className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-3 text-xs font-semibold text-[var(--q-fg)] hover:border-[var(--q-accent)]"
        >
          {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Search'}
        </button>
      </form>

      {/* Semantic Search Hits */}
      {hits.length > 0 && (
        <div className="space-y-2 rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-3">
          <p className="text-[11px] font-semibold text-[var(--q-fg-muted)]">
            Top Semantic Matches ({hits.length})
          </p>
          {hits.map((hit) => (
            <div
              key={`${hit.docId}-${hit.chunkIndex}`}
              className="rounded-lg border border-[var(--q-border-subtle)] bg-[var(--q-canvas)] p-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate font-semibold text-[var(--q-fg)]">{hit.docTitle}</span>
                <span className="font-mono tabular-nums text-[var(--q-accent)]">
                  score {hit.score}
                </span>
              </div>
              <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-[var(--q-fg-muted)]">
                {hit.excerpt}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Pending & Ingested Document List */}
      <div className="space-y-2">
        {pendingNames.map((name) => (
          <div
            key={`pending-${name}`}
            className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-xs"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-amber-400" aria-hidden="true" />
              <span className="truncate font-medium text-[var(--q-fg)]">{name}</span>
            </div>
            <span className="text-[11px] text-amber-300 whitespace-nowrap">Pending…</span>
          </div>
        ))}

        {docs.map((doc) => (
          <div
            key={doc.id}
            className="flex items-start justify-between gap-2 rounded-xl border border-[var(--q-border-subtle)] bg-[var(--q-card)] px-3 py-2.5"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--q-accent)]" aria-hidden="true" />
                <p className="truncate text-xs font-semibold text-[var(--q-fg)]">{doc.title}</p>
              </div>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-[var(--q-fg-subtle)]">
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Ingested
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{doc.chunkCount} chunks</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatBytes(doc.sizeBytes)}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleDelete(doc.id)}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--q-fg-subtle)] transition-colors hover:bg-[var(--q-muted)] hover:text-red-400"
              aria-label={`Remove ${doc.title}`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
