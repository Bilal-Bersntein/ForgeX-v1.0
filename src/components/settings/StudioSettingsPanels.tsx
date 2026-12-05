import {
  AlertCircle,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  FileArchive,
  FileCode2,
  FileText,
  FolderCheck,
  FolderPlus,
  Globe,
  HardDrive,
  Import,
  Layers,
  Palette,
  Play,
  Plug,
  Plus,
  Search,
  Server,
  ShieldBan,
  Sliders,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import {
  MEMORY_IMPORT_PROMPT,
  RESPONSE_STYLE_OPTIONS,
  SPOKEN_LANGUAGE_OPTIONS,
} from '../../config/settings';
import type {
  InstalledExtension,
  LocalMcpServer,
  MemoryItem,
  PluginCategory,
  PluginItem,
  QuartzSettings,
  ResponseStyle,
  SitePermissionPolicy,
} from '../../types/quartz';
import {
  buildMemoriesJsonExport,
  buildMemoriesMarkdownExport,
  downloadMemoryExport,
  parseMemoryFiles,
  parsePastedMemoryText,
  type MemoryImportCandidate,
} from '../../utils/memoryPortability';

export function StudioToggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
        checked ? 'bg-[var(--q-accent)]' : 'bg-[var(--q-muted)] border border-[var(--q-border)]'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

interface PanelProps {
  settings: QuartzSettings;
  onUpdateSettings: (patch: Partial<QuartzSettings>) => void;
}

/* -------------------------------------------------------------------------- */
/* 1. PLUGINS & CONNECTORS                                                    */
/* -------------------------------------------------------------------------- */

const CATALOG_RECOMMENDATIONS: Array<Omit<PluginItem, 'active'>> = [
  {
    id: 'cat-context7',
    name: 'Context7 Live Docs MCP',
    vendor: 'Upstash / Context7',
    category: 'connector',
    description: 'Pull up-to-date framework and library documentation straight into coding sessions.',
    transportLabel: 'Global MCP · Docs',
  },
  {
    id: 'cat-playwright',
    name: 'Playwright Browser MCP',
    vendor: 'Microsoft / MCP',
    category: 'connector',
    description: 'Automate headless browser testing, DOM snapshots, and end-to-end UI checks.',
    transportLabel: 'Global MCP · Testing',
    localDev: true,
  },
  {
    id: 'cat-docker-mcp',
    name: 'Docker Engine MCP',
    vendor: 'Docker',
    category: 'connector',
    description: 'Inspect local containers, Compose services, logs, and image builds.',
    transportLabel: 'Global MCP · Containers',
    localDev: true,
  },
  {
    id: 'cat-linear',
    name: 'Linear',
    vendor: 'Linear',
    category: 'connector',
    description: 'Track sprints, issues, and release milestones from workspace threads.',
    transportLabel: 'Connector · By Linear',
  },
  {
    id: 'cat-notion',
    name: 'Notion',
    vendor: 'Notion',
    category: 'connector',
    description: 'Search wikis, specs, and team knowledge bases during research.',
    transportLabel: 'Connector · By Notion',
  },
  {
    id: 'cat-slack',
    name: 'Slack',
    vendor: 'Slack',
    category: 'connector',
    description: 'Summarize channels, draft updates, and search team threads on demand.',
    transportLabel: 'Connector · By Slack',
  },
  {
    id: 'cat-stripe',
    name: 'Stripe',
    vendor: 'Stripe',
    category: 'connector',
    description: 'Inspect products, webhook schemas, and payment API reference blueprints.',
    transportLabel: 'Connector · By Stripe',
  },
  {
    id: 'cat-huggingface',
    name: 'Hugging Face Hub',
    vendor: 'Hugging Face',
    category: 'connector',
    description: 'Discover open weights, GGUF quants, datasets, and Space deployments.',
    transportLabel: 'Global · Open Models',
  },
  {
    id: 'cat-vercel',
    name: 'Vercel',
    vendor: 'Vercel',
    category: 'connector',
    description: 'Preview builds, inspect edge logs, and manage frontend deployments.',
    transportLabel: 'Connector · By Vercel',
  },
  {
    id: 'cat-postgres-mcp',
    name: 'PostgreSQL Local MCP',
    vendor: 'MCP Community',
    category: 'connector',
    description: 'Run read-only schema inspections against local Postgres 18 instances.',
    transportLabel: 'Local MCP server',
    localDev: true,
  },
  {
    id: 'cat-skill-essay',
    name: 'Editorial Essay Drafter',
    vendor: 'ThreadForge',
    category: 'skill',
    description: 'Structured outline, thesis sharpening, and clarity pass for long-form writing.',
    transportLabel: 'Skill · Writing',
  },
  {
    id: 'cat-skill-android-glance',
    name: 'Android Glance & Compose',
    vendor: 'FORGEX Mobile',
    category: 'skill',
    description: 'Jetpack Compose & Glance widget architecture, state actions, and bitmap utilities.',
    transportLabel: 'Skill · Android',
  },
];

export function PluginsPanel({ settings, onUpdateSettings }: PanelProps) {
  const [query, setQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'connector' | 'skill' | 'user'>('all');
  const [showBrowse, setShowBrowse] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<PluginCategory>('connector');
  const [customDesc, setCustomDesc] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return settings.plugins.filter((p) => {
      if (filterTab === 'connector' && p.category !== 'connector') return false;
      if (filterTab === 'skill' && p.category !== 'skill') return false;
      if (filterTab === 'user' && !p.createdByUser) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.vendor.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.transportLabel.toLowerCase().includes(q)
      );
    });
  }, [settings.plugins, query, filterTab]);

  const activePlugins = filtered.filter((p) => p.active);
  const inactivePlugins = filtered.filter((p) => !p.active);

  const togglePlugin = (id: string) => {
    onUpdateSettings({
      plugins: settings.plugins.map((p) => (p.id === id ? { ...p, active: !p.active } : p)),
    });
  };

  const removeCustomPlugin = (id: string) => {
    onUpdateSettings({
      plugins: settings.plugins.filter((p) => p.id !== id),
    });
  };

  const installFromCatalog = (item: Omit<PluginItem, 'active'>) => {
    if (settings.plugins.some((p) => p.id === item.id)) {
      onUpdateSettings({
        plugins: settings.plugins.map((p) => (p.id === item.id ? { ...p, active: true } : p)),
      });
      return;
    }
    onUpdateSettings({
      plugins: [...settings.plugins, { ...item, active: true }],
    });
  };

  const handleCreateCustom = (e: FormEvent) => {
    e.preventDefault();
    const name = customName.trim();
    if (!name) return;
    const entry: PluginItem = {
      id: `custom_${Date.now()}`,
      name,
      vendor: 'Created by you',
      category: customCategory,
      description:
        customDesc.trim() ||
        (customCategory === 'skill'
          ? 'Custom workspace skill prompt and checklist.'
          : 'Custom connector or local MCP bridge.'),
      transportLabel: customCategory === 'skill' ? 'Skill · Custom' : 'Connector · Local MCP',
      active: true,
      createdByUser: true,
    };
    onUpdateSettings({ plugins: [entry, ...settings.plugins] });
    setCustomName('');
    setCustomDesc('');
    setShowCreate(false);
    setFilterTab('all');
  };

  return (
    <div className="space-y-5">
      {/* Search + Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--q-fg-subtle)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter your plugins"
            className="min-h-[38px] w-full rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] py-1.5 pr-3 pl-9 text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:border-[var(--q-accent)] focus:outline-none"
          />
        </div>

        <div className="inline-flex rounded-xl border border-[var(--q-border)] bg-[var(--q-canvas)] p-0.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'connector', label: 'Connectors' },
              { id: 'skill', label: 'Skills' },
              { id: 'user', label: 'Created by you' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filterTab === tab.id
                  ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                  : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Create / Browse Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--q-fg-subtle)]">
          {activePlugins.length} active · {inactivePlugins.length} available to connect
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCreate((prev) => !prev)}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-2.5 text-xs font-medium text-[var(--q-fg)] hover:border-[var(--q-accent)] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--q-accent)]" aria-hidden="true" />
            <span>Create plugin</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBrowse((prev) => !prev)}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[var(--q-accent-soft)] px-2.5 text-xs font-semibold text-[var(--q-accent)] hover:opacity-90 whitespace-nowrap"
          >
            <Plug className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showBrowse ? 'Hide directory' : 'Browse plugins'}</span>
          </button>
        </div>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreateCustom}
          className="space-y-3 rounded-xl border border-[var(--q-accent)]/50 bg-[var(--q-card)] p-4"
        >
          <p className="text-xs font-semibold text-[var(--q-fg)]">Create Custom Connector or Skill</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Name (e.g. forgecore-sql)"
              className="min-h-[36px] rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-3 text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] sm:col-span-2"
            />
            <select
              aria-label="Custom plugin type"
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value as PluginCategory)}
              className="min-h-[36px] rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-3 text-xs text-[var(--q-fg)]"
            >
              <option value="connector">Connector</option>
              <option value="skill">Skill</option>
            </select>
          </div>
          <input
            type="text"
            value={customDesc}
            onChange={(e) => setCustomDesc(e.target.value)}
            placeholder="Short description of what this plugin does"
            className="min-h-[36px] w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-3 text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="min-h-[34px] rounded-lg px-3 text-xs text-[var(--q-fg-subtle)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!customName.trim()}
              className="min-h-[34px] rounded-lg bg-[var(--q-accent)] px-3.5 text-xs font-semibold text-[var(--q-accent-fg)] disabled:opacity-45"
            >
              Add to Active
            </button>
          </div>
        </form>
      )}

      {showBrowse && (
        <section className="rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[var(--q-fg)]">Plugin &amp; MCP Directory</h3>
            <span className="text-[11px] text-[var(--q-fg-subtle)]">Verified community catalog</span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {CATALOG_RECOMMENDATIONS.map((item) => {
              const installed = settings.plugins.some((p) => p.id === item.id && p.active);
              return (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-[var(--q-border-subtle)] bg-[var(--q-canvas)] p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--q-fg)]">{item.name}</p>
                    <p className="text-[11px] text-[var(--q-fg-subtle)]">{item.transportLabel}</p>
                    <p className="mt-1 text-[11px] leading-snug text-[var(--q-fg-muted)]">
                      {item.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => installFromCatalog(item)}
                    className={`min-h-[30px] shrink-0 rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap ${
                      installed
                        ? 'border border-[var(--q-border)] text-[var(--q-fg-subtle)]'
                        : 'bg-[var(--q-accent)] text-[var(--q-accent-fg)]'
                    }`}
                  >
                    {installed ? 'Installed' : 'Install'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Plugins List */}
      <section>
        <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Active</h3>
        {activePlugins.length === 0 ? (
          <p className="mt-2 rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-4 text-xs text-[var(--q-fg-subtle)]">
            No active plugins match your filter.
          </p>
        ) : (
          <div className="mt-2 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
            {activePlugins.map((plugin) => (
              <div
                key={plugin.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] font-mono text-xs font-bold text-[var(--q-accent)]">
                    {plugin.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-sm font-medium text-[var(--q-fg)]">{plugin.name}</span>
                      <span className="text-[11px] text-[var(--q-fg-subtle)]">
                        {plugin.transportLabel}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--q-fg-subtle)]">{plugin.description}</p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {plugin.createdByUser && (
                    <button
                      type="button"
                      onClick={() => removeCustomPlugin(plugin.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--q-fg-subtle)] hover:bg-[var(--q-muted)] hover:text-red-400"
                      aria-label={`Delete ${plugin.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => togglePlugin(plugin.id)}
                    className="min-h-[32px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-medium text-[var(--q-fg-muted)] hover:border-red-500/60 hover:text-[var(--q-fg)] whitespace-nowrap"
                  >
                    Disconnect
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Not Active / Connectable Plugins List */}
      {inactivePlugins.length > 0 && (
        <section>
          <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Not active</h3>
          <div className="mt-2 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
            {inactivePlugins.map((plugin) => (
              <div
                key={plugin.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] font-mono text-xs font-semibold text-[var(--q-fg-subtle)]">
                    {plugin.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-sm font-medium text-[var(--q-fg)]">{plugin.name}</span>
                      <span className="text-[11px] text-[var(--q-fg-subtle)]">
                        {plugin.transportLabel}
                      </span>
                      {plugin.statusNote && (
                        <span className="text-[11px] text-amber-400">· {plugin.statusNote}</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--q-fg-subtle)]">{plugin.description}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => togglePlugin(plugin.id)}
                  className="min-h-[32px] shrink-0 rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-semibold text-[var(--q-fg)] transition-colors hover:border-[var(--q-accent)] hover:bg-[var(--q-accent-soft)] whitespace-nowrap"
                >
                  Connect
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. DESKTOP APP, STORAGE, EXTENSIONS (.MCPB/.DXT) & LOCAL MCP SERVERS       */
/* -------------------------------------------------------------------------- */

export function DesktopExtensionsPanel({ settings, onUpdateSettings }: PanelProps) {
  const [newFolder, setNewFolder] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [showAdvancedExt, setShowAdvancedExt] = useState(false);
  const [showJsonConfig, setShowJsonConfig] = useState(false);
  const [showAddMcp, setShowAddMcp] = useState(false);
  const [mcpName, setMcpName] = useState('');
  const [mcpCommand, setMcpCommand] = useState('node');
  const [mcpArgs, setMcpArgs] = useState('');
  const [jsonDraft, setJsonDraft] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const extInputRef = useRef<HTMLInputElement | null>(null);

  const storageUsageKb = useMemo(() => {
    if (typeof window === 'undefined') return 0;
    try {
      let bytes = 0;
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith('threadforge_quartz')) {
          bytes += (window.localStorage.getItem(key)?.length ?? 0) * 2;
        }
      }
      return Math.max(1, Math.round(bytes / 1024));
    } catch {
      return 1;
    }
  }, [settings]);

  const handleAddFolder = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newFolder.trim();
    if (!cleaned || settings.trustedFolders.includes(cleaned)) return;
    onUpdateSettings({ trustedFolders: [...settings.trustedFolders, cleaned] });
    setNewFolder('');
  };

  const handleRemoveFolder = (folder: string) => {
    onUpdateSettings({
      trustedFolders: settings.trustedFolders.filter((f) => f !== folder),
    });
  };

  const installExtensionFile = (file: File) => {
    const extMatch = file.name.toLowerCase().match(/\.(mcpb|dxt|json)$/);
    const format = (extMatch?.[1] as InstalledExtension['format']) ?? 'mcpb';
    const baseName = file.name.replace(/\.(mcpb|dxt|json)$/i, '') || file.name;
    const entry: InstalledExtension = {
      id: `ext_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: baseName,
      filename: file.name,
      format,
      version: '1.0.0',
      enabled: true,
      installedAt: Date.now(),
    };
    onUpdateSettings({
      installedExtensions: [entry, ...settings.installedExtensions],
    });
  };

  const handleExtDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files).slice(0, 3);
    for (const file of files) {
      installExtensionFile(file);
    }
  };

  const handleExtFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 3);
    for (const file of files) {
      installExtensionFile(file);
    }
    e.target.value = '';
  };

  const handleAddMcp = (e: FormEvent) => {
    e.preventDefault();
    const name = mcpName.trim();
    const command = mcpCommand.trim();
    if (!name || !command) return;
    const args = mcpArgs
      .split(/\s+/)
      .map((a) => a.trim())
      .filter(Boolean);
    const next: LocalMcpServer = {
      id: `mcp_${Date.now()}`,
      name,
      status: 'running',
      command,
      args,
    };
    onUpdateSettings({ mcpServers: [...settings.mcpServers, next] });
    setMcpName('');
    setMcpArgs('');
    setShowAddMcp(false);
  };

  const openConfigEditor = () => {
    if (!showJsonConfig) {
      const payload = {
        mcpServers: Object.fromEntries(
          settings.mcpServers.map((s) => [s.name, { command: s.command, args: s.args }])
        ),
      };
      setJsonDraft(JSON.stringify(payload, null, 2));
      setJsonError(null);
    }
    setShowJsonConfig((prev) => !prev);
  };

  const saveConfigJson = () => {
    try {
      const parsed = JSON.parse(jsonDraft) as {
        mcpServers?: Record<string, { command?: string; args?: string[] }>;
      };
      if (!parsed || typeof parsed.mcpServers !== 'object' || !parsed.mcpServers) {
        setJsonError('Config JSON must contain a top-level "mcpServers" object.');
        return;
      }
      const nextServers: LocalMcpServer[] = Object.entries(parsed.mcpServers).map(
        ([name, cfg], idx) => ({
          id: `mcp_cfg_${idx}_${name}`,
          name,
          status: 'running',
          command: typeof cfg?.command === 'string' ? cfg.command : 'node',
          args: Array.isArray(cfg?.args)
            ? cfg.args.filter((a): a is string => typeof a === 'string')
            : [],
        })
      );
      onUpdateSettings({ mcpServers: nextServers });
      setJsonError(null);
      setShowJsonConfig(false);
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : 'Invalid JSON syntax');
    }
  };

  return (
    <div className="space-y-6">
      {/* Storage & Trusted Folders */}
      <section>
        <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">
          Storage &amp; Trusted Folders
        </h3>
        <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <HardDrive className="h-4 w-4 shrink-0 text-[var(--q-accent)]" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-[var(--q-fg)]">Workspace Storage</p>
                <p className="font-mono text-xs text-[var(--q-fg-subtle)]">
                  {storageUsageKb} KB used locally · {settings.storageFolderPath}
                </p>
              </div>
            </div>
            <input
              type="text"
              aria-label="Workspace storage folder path"
              value={settings.storageFolderPath}
              onChange={(e) => onUpdateSettings({ storageFolderPath: e.target.value })}
              className="min-h-[34px] w-56 rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2.5 font-mono text-xs text-[var(--q-fg)]"
            />
          </div>

          <div className="p-4">
            <div className="flex items-center gap-2">
              <FolderCheck className="h-4 w-4 text-[var(--q-accent)]" aria-hidden="true" />
              <p className="text-sm font-medium text-[var(--q-fg)]">Trusted folders</p>
            </div>
            <p className="mt-0.5 text-xs text-[var(--q-fg-subtle)]">
              Folders allowed for direct file inspection, diffs, and coding sessions.
            </p>
            <form onSubmit={handleAddFolder} className="mt-3 flex gap-2">
              <input
                type="text"
                value={newFolder}
                onChange={(e) => setNewFolder(e.target.value)}
                placeholder="e.g. apps/quartz-core/"
                className="min-h-[36px] flex-1 rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-3 font-mono text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)]"
              />
              <button
                type="submit"
                disabled={!newFolder.trim()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--q-accent)] px-3 text-xs font-semibold text-[var(--q-accent-fg)] disabled:opacity-45 whitespace-nowrap"
              >
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add folder</span>
              </button>
            </form>
            <ul className="mt-3 space-y-1.5">
              {settings.trustedFolders.map((folder) => (
                <li
                  key={folder}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--q-border-subtle)] bg-[var(--q-canvas)] px-3 py-1.5 font-mono text-xs text-[var(--q-fg)]"
                >
                  <span className="truncate">{folder}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveFolder(folder)}
                    className="rounded p-1 text-[var(--q-fg-subtle)] hover:text-red-400"
                    aria-label={`Remove trusted folder ${folder}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Extensions & .MCPB / .DXT Package Dropzone */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Extensions</h3>
            <p className="text-xs text-[var(--q-fg-subtle)]">
              Allow FORGEX to interact with local apps, data, and tools via packaged extensions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdvancedExt((prev) => !prev)}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-3 text-xs font-medium text-[var(--q-fg)] hover:border-[var(--q-accent)]"
          >
            <Sliders className="h-3.5 w-3.5 text-[var(--q-accent)]" aria-hidden="true" />
            <span>Advanced settings</span>
          </button>
        </div>

        {showAdvancedExt && (
          <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="text-xs font-medium text-[var(--q-fg)]">Auto-update extensions</p>
                <p className="text-[11px] text-[var(--q-fg-subtle)]">
                  Verify signatures and refresh installed packages automatically.
                </p>
              </div>
              <StudioToggle
                checked={settings.extensionAutoUpdate}
                onChange={(next) => onUpdateSettings({ extensionAutoUpdate: next })}
                label="Auto-update extensions"
              />
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="text-xs font-medium text-[var(--q-fg)]">Strict sandbox isolation</p>
                <p className="text-[11px] text-[var(--q-fg-subtle)]">
                  Restrict extension filesystem access to trusted folders only.
                </p>
              </div>
              <StudioToggle
                checked={settings.extensionSandboxStrict}
                onChange={(next) => onUpdateSettings({ extensionSandboxStrict: next })}
                label="Strict sandbox isolation"
              />
            </div>
          </div>
        )}

        {/* .MCPB / .DXT Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleExtDrop}
          className={`mt-3 flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
            dragActive
              ? 'border-[var(--q-accent)] bg-[var(--q-accent-soft)]'
              : 'border-[var(--q-border)] bg-[var(--q-card)]'
          }`}
        >
          <input
            ref={extInputRef}
            type="file"
            multiple
            accept=".mcpb,.dxt,.json"
            onChange={handleExtFileSelect}
            className="hidden"
          />
          <Upload className="h-6 w-6 text-[var(--q-accent)]" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-[var(--q-fg)]">
            {settings.installedExtensions.length === 0
              ? 'No extensions installed'
              : `${settings.installedExtensions.length} extension${settings.installedExtensions.length === 1 ? '' : 's'} installed`}
          </p>
          <p className="mt-1 text-xs text-[var(--q-fg-subtle)]">
            Drag <span className="font-mono">.MCPB</span> or <span className="font-mono">.DXT</span>{' '}
            files here to install, or browse from disk.
          </p>
          <button
            type="button"
            onClick={() => extInputRef.current?.click()}
            className="mt-3 min-h-[34px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3.5 text-xs font-semibold text-[var(--q-fg)] hover:border-[var(--q-accent)]"
          >
            Select .MCPB / .DXT file
          </button>
        </div>

        {settings.installedExtensions.length > 0 && (
          <ul className="mt-3 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
            {settings.installedExtensions.map((ext) => (
              <li key={ext.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--q-fg)]">{ext.name}</p>
                  <p className="font-mono text-[11px] text-[var(--q-fg-subtle)]">
                    {ext.filename} · .{ext.format.toUpperCase()} · v{ext.version}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StudioToggle
                    checked={ext.enabled}
                    onChange={(next) =>
                      onUpdateSettings({
                        installedExtensions: settings.installedExtensions.map((item) =>
                          item.id === ext.id ? { ...item, enabled: next } : item
                        ),
                      })
                    }
                    label={`Enable ${ext.name}`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        installedExtensions: settings.installedExtensions.filter(
                          (item) => item.id !== ext.id
                        ),
                      })
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--q-fg-subtle)] hover:text-red-400"
                    aria-label={`Uninstall ${ext.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Local MCP Servers Manager */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Local MCP servers</h3>
            <p className="text-xs text-[var(--q-fg-subtle)]">
              Add, inspect, and manage local Model Context Protocol stdio servers.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openConfigEditor}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-3 text-xs font-medium text-[var(--q-fg)] hover:border-[var(--q-accent)]"
            >
              <Code2 className="h-3.5 w-3.5 text-[var(--q-accent)]" aria-hidden="true" />
              <span>{showJsonConfig ? 'Close config' : 'Edit config'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddMcp((prev) => !prev)}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[var(--q-accent)] px-3 text-xs font-semibold text-[var(--q-accent-fg)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add server</span>
            </button>
          </div>
        </div>

        {showJsonConfig && (
          <div className="mt-3 rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-4">
            <label htmlFor="quartz-mcp-json" className="block text-xs font-semibold text-[var(--q-fg)]">
              mcp_servers.json
            </label>
            <textarea
              id="quartz-mcp-json"
              rows={7}
              value={jsonDraft}
              onChange={(e) => setJsonDraft(e.target.value)}
              spellCheck={false}
              className="mt-2 w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] p-3 font-mono text-xs text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
            />
            {jsonError && <p className="mt-1.5 text-xs text-red-400">{jsonError}</p>}
            <div className="mt-2.5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowJsonConfig(false)}
                className="min-h-[32px] rounded-lg px-3 text-xs text-[var(--q-fg-subtle)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveConfigJson}
                className="min-h-[32px] rounded-lg bg-[var(--q-accent)] px-3.5 text-xs font-semibold text-[var(--q-accent-fg)]"
              >
                Save JSON
              </button>
            </div>
          </div>
        )}

        {showAddMcp && (
          <form
            onSubmit={handleAddMcp}
            className="mt-3 space-y-2.5 rounded-xl border border-[var(--q-accent)]/50 bg-[var(--q-card)] p-4"
          >
            <p className="text-xs font-semibold text-[var(--q-fg)]">Register Local MCP Server</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={mcpName}
                onChange={(e) => setMcpName(e.target.value)}
                placeholder="Server name (e.g. forgecore-docs)"
                className="min-h-[36px] rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-3 font-mono text-xs text-[var(--q-fg)]"
              />
              <input
                type="text"
                value={mcpCommand}
                onChange={(e) => setMcpCommand(e.target.value)}
                placeholder="Command (e.g. node or npx)"
                className="min-h-[36px] rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-3 font-mono text-xs text-[var(--q-fg)]"
              />
            </div>
            <input
              type="text"
              value={mcpArgs}
              onChange={(e) => setMcpArgs(e.target.value)}
              placeholder="Arguments (space-separated, e.g. ./mcp-server.mjs --stdio)"
              className="min-h-[36px] w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-3 font-mono text-xs text-[var(--q-fg)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddMcp(false)}
                className="min-h-[32px] rounded-lg px-3 text-xs text-[var(--q-fg-subtle)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!mcpName.trim() || !mcpCommand.trim()}
                className="min-h-[32px] rounded-lg bg-[var(--q-accent)] px-3.5 text-xs font-semibold text-[var(--q-accent-fg)] disabled:opacity-45"
              >
                Add Server
              </button>
            </div>
          </form>
        )}

        <div className="mt-3 space-y-2.5">
          {settings.mcpServers.map((srv) => (
            <div
              key={srv.id}
              className="rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Server className="h-4 w-4 text-[var(--q-accent)]" aria-hidden="true" />
                  <span className="font-mono text-sm font-semibold text-[var(--q-fg)]">
                    {srv.name}
                  </span>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      srv.status === 'running' ? 'text-emerald-400' : 'text-[var(--q-fg-subtle)]'
                    }`}
                  >
                    · {srv.status === 'running' ? 'Running' : 'Stopped'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        mcpServers: settings.mcpServers.map((item) =>
                          item.id === srv.id
                            ? { ...item, status: item.status === 'running' ? 'stopped' : 'running' }
                            : item
                        ),
                      })
                    }
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-2.5 text-xs font-medium text-[var(--q-fg)] hover:border-[var(--q-accent)]"
                  >
                    {srv.status === 'running' ? (
                      <>
                        <Square className="h-3 w-3" aria-hidden="true" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" aria-hidden="true" />
                        <span>Start</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        mcpServers: settings.mcpServers.filter((item) => item.id !== srv.id),
                      })
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--q-fg-subtle)] hover:bg-[var(--q-muted)] hover:text-red-400"
                    aria-label={`Remove MCP server ${srv.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <dl className="mt-3 space-y-1.5 text-xs">
                <div>
                  <dt className="text-[11px] font-semibold text-[var(--q-fg-subtle)]">Command</dt>
                  <dd className="mt-0.5 break-all font-mono text-[var(--q-fg-muted)]">
                    {srv.command}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold text-[var(--q-fg-subtle)]">Arguments</dt>
                  <dd className="mt-0.5 break-all font-mono text-[var(--q-fg-muted)]">
                    {srv.args.length > 0 ? srv.args.join(' ') : '(none)'}
                  </dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. CAPABILITIES (Artifacts, Files, Design Systems, Browser/Computer, Voice)*/
/* -------------------------------------------------------------------------- */

export function CapabilitiesPanel({ settings, onUpdateSettings }: PanelProps) {
  const [manageDesignOpen, setManageDesignOpen] = useState(false);
  const [newDeniedApp, setNewDeniedApp] = useState('');

  const handleAddDeniedApp = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newDeniedApp.trim();
    if (!cleaned || settings.deniedApps.includes(cleaned)) return;
    onUpdateSettings({ deniedApps: [...settings.deniedApps, cleaned] });
    setNewDeniedApp('');
  };

  return (
    <div className="space-y-6">
      {/* Studio Output Capabilities */}
      <section>
        <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Studio Output</h3>
        <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">Artifacts</p>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Open code, documents, and HTML/SVG designs in the side workspace window next to chat.
              </p>
            </div>
            <StudioToggle
              checked={settings.artifactsEnabled}
              onChange={(next) => onUpdateSettings({ artifactsEnabled: next })}
              label="Artifacts"
            />
          </div>

          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">
                Charts and diagrams in chat
              </p>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Render interactive SVG diagrams, architecture charts, and visual specs inline.
              </p>
            </div>
            <StudioToggle
              checked={settings.chartsDiagramsEnabled}
              onChange={(next) => onUpdateSettings({ chartsDiagramsEnabled: next })}
              label="Charts and diagrams in chat"
            />
          </div>

          <div className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-[var(--q-fg)]">Create and edit files</p>
                <p className="text-xs text-[var(--q-fg-subtle)]">
                  Build and export downloadable code, docs, sheets, slides, PDFs, and reports.
                </p>
              </div>
              <StudioToggle
                checked={settings.createEditFilesEnabled}
                onChange={(next) => onUpdateSettings({ createEditFilesEnabled: next })}
                label="Create and edit files"
              />
            </div>

            <div className="ml-3 flex items-center justify-between gap-4 border-l border-[var(--q-border)] pl-4">
              <div>
                <p className="text-xs font-medium text-[var(--q-fg)]">
                  Use the internet while making files
                </p>
                <p className="text-[11px] text-[var(--q-fg-subtle)]">
                  Allow fetching external references when generating documents or bundles.
                </p>
              </div>
              <StudioToggle
                checked={settings.internetWhileMakingFiles}
                onChange={(next) => onUpdateSettings({ internetWhileMakingFiles: next })}
                label="Use the internet while making files"
              />
            </div>
          </div>

          {/* Design System Tokens Manager */}
          <div className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-[var(--q-fg)]">Design systems</p>
                <p className="text-xs text-[var(--q-fg-subtle)]">
                  Share brand colors, typography, and radius tokens ({settings.designSystem.name}) when building UI prototypes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManageDesignOpen((prev) => !prev)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-semibold text-[var(--q-fg)] hover:border-[var(--q-accent)]"
              >
                <Palette className="h-3.5 w-3.5 text-[var(--q-accent)]" aria-hidden="true" />
                <span>{manageDesignOpen ? 'Done' : 'Manage'}</span>
              </button>
            </div>

            {manageDesignOpen && (
              <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-[var(--q-border-subtle)] bg-[var(--q-canvas)] p-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--q-fg-subtle)]">
                    System Name
                  </label>
                  <input
                    type="text"
                    value={settings.designSystem.name}
                    onChange={(e) =>
                      onUpdateSettings({
                        designSystem: { ...settings.designSystem, name: e.target.value },
                      })
                    }
                    className="mt-1 min-h-[34px] w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-2.5 text-xs text-[var(--q-fg)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--q-fg-subtle)]">
                    Radius Scale
                  </label>
                  <select
                    value={settings.designSystem.radiusScale}
                    onChange={(e) =>
                      onUpdateSettings({
                        designSystem: {
                          ...settings.designSystem,
                          radiusScale: e.target.value as QuartzSettings['designSystem']['radiusScale'],
                        },
                      })
                    }
                    className="mt-1 min-h-[34px] w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-2.5 text-xs text-[var(--q-fg)]"
                  >
                    <option value="sharp">Sharp (4px)</option>
                    <option value="balanced">Balanced (12px)</option>
                    <option value="soft">Soft (20px)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--q-fg-subtle)]">
                    Primary Hex
                  </label>
                  <input
                    type="text"
                    value={settings.designSystem.primaryColor}
                    onChange={(e) =>
                      onUpdateSettings({
                        designSystem: { ...settings.designSystem, primaryColor: e.target.value },
                      })
                    }
                    className="mt-1 min-h-[34px] w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-2.5 font-mono text-xs text-[var(--q-fg)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--q-fg-subtle)]">
                    Accent Hex
                  </label>
                  <input
                    type="text"
                    value={settings.designSystem.accentColor}
                    onChange={(e) =>
                      onUpdateSettings({
                        designSystem: { ...settings.designSystem, accentColor: e.target.value },
                      })
                    }
                    className="mt-1 min-h-[34px] w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-2.5 font-mono text-xs text-[var(--q-fg)]"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Browser & Computer Use */}
      <section>
        <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">
          Browser &amp; Computer Use
        </h3>
        <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">FORGEX in Browser</p>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Allow browser extension and built-in preview integration.
              </p>
            </div>
            <StudioToggle
              checked={settings.browserAssistantEnabled}
              onChange={(next) => onUpdateSettings({ browserAssistantEnabled: next })}
              label="FORGEX in Browser"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">Default for all sites</p>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Choose site permission policy for browser automation and previews.
              </p>
            </div>
            <select
              aria-label="Default site permission policy"
              value={settings.sitePermissionPolicy}
              onChange={(e) =>
                onUpdateSettings({ sitePermissionPolicy: e.target.value as SitePermissionPolicy })
              }
              className="min-h-[36px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-medium text-[var(--q-fg)]"
            >
              <option value="ask">Ask on each site</option>
              <option value="trusted_only">Allow trusted sites only</option>
              <option value="allow_all">Allow all sites</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">Enable computer use</p>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Permit desktop companion workflows on approved local windows.
              </p>
            </div>
            <StudioToggle
              checked={settings.computerUseEnabled}
              onChange={(next) => onUpdateSettings({ computerUseEnabled: next })}
              label="Enable computer use"
            />
          </div>

          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">
                Unhide apps when FORGEX finishes
              </p>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Restore any hidden windows automatically when an agent task completes.
              </p>
            </div>
            <StudioToggle
              checked={settings.unhideAppsOnFinish}
              onChange={(next) => onUpdateSettings({ unhideAppsOnFinish: next })}
              label="Unhide apps when FORGEX finishes"
            />
          </div>

          <div className="p-4">
            <div className="flex items-center gap-2">
              <ShieldBan className="h-4 w-4 text-red-400" aria-hidden="true" />
              <p className="text-sm font-medium text-[var(--q-fg)]">Denied apps</p>
            </div>
            <p className="mt-0.5 text-xs text-[var(--q-fg-subtle)]">
              Requests to access these apps are automatically rejected.
            </p>
            <form onSubmit={handleAddDeniedApp} className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={newDeniedApp}
                onChange={(e) => setNewDeniedApp(e.target.value)}
                placeholder="e.g. 1Password, Banking App"
                className="min-h-[34px] flex-1 rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-3 text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)]"
              />
              <button
                type="submit"
                disabled={!newDeniedApp.trim()}
                className="min-h-[34px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-semibold text-[var(--q-fg)] hover:border-[var(--q-accent)] disabled:opacity-45 whitespace-nowrap"
              >
                Add app
              </button>
            </form>
            {settings.deniedApps.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {settings.deniedApps.map((appName) => (
                  <span
                    key={appName}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2.5 py-1 text-xs text-[var(--q-fg)]"
                  >
                    <span>{appName}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          deniedApps: settings.deniedApps.filter((a) => a !== appName),
                        })
                      }
                      className="text-[var(--q-fg-subtle)] hover:text-red-400"
                      aria-label={`Remove ${appName} from denied apps`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Voice & Response Style */}
      <section>
        <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Voice &amp; Style</h3>
        <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">Spoken language</p>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Used by browser voice dictation in the prompt composer.
              </p>
            </div>
            <select
              aria-label="Spoken language"
              value={settings.spokenLanguage}
              onChange={(e) => onUpdateSettings({ spokenLanguage: e.target.value })}
              className="min-h-[36px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-medium text-[var(--q-fg)]"
            >
              {SPOKEN_LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">Style</p>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Preferred writing tone and response cadence across conversations.
              </p>
            </div>
            <select
              aria-label="Response style"
              value={settings.responseStyle}
              onChange={(e) =>
                onUpdateSettings({ responseStyle: e.target.value as ResponseStyle })
              }
              className="min-h-[36px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-medium text-[var(--q-fg)]"
            >
              {RESPONSE_STYLE_OPTIONS.map((style) => (
                <option key={style.id} value={style.id}>
                  {style.label} — {style.hint}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. PERSONALIZATION (Custom Instructions & Memory Manager + Import)         */
/* -------------------------------------------------------------------------- */

export function PersonalizationPanel({ settings, onUpdateSettings }: PanelProps) {
  const [memoryManagerOpen, setMemoryManagerOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [newMemory, setNewMemory] = useState('');
  const [importText, setImportText] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [importedStatus, setImportedStatus] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  // Drag-and-drop + file picker + preview state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [isParsingFiles, setIsParsingFiles] = useState(false);
  const [previewCandidates, setPreviewCandidates] = useState<MemoryImportCandidate[]>([]);
  const [processedFiles, setProcessedFiles] = useState<string[]>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [duplicateSkipped, setDuplicateSkipped] = useState(0);

  const selectedCandidateCount = useMemo(
    () => previewCandidates.filter((c) => c.selected).length,
    [previewCandidates]
  );

  const handleAddMemory = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newMemory.trim();
    if (!cleaned) return;
    const item: MemoryItem = {
      id: `mem_${Date.now()}`,
      content: cleaned,
      category: 'preference',
      updatedAt: Date.now(),
    };
    onUpdateSettings({ memoryItems: [item, ...settings.memoryItems] });
    setNewMemory('');
  };

  const handleDeleteMemory = (id: string) => {
    onUpdateSettings({
      memoryItems: settings.memoryItems.filter((m) => m.id !== id),
    });
  };

  const handleExportMemories = (format: 'json' | 'md') => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'json') {
      const json = buildMemoriesJsonExport(settings.memoryItems);
      downloadMemoryExport(`forgex-memories-${stamp}.json`, json, 'application/json;charset=utf-8');
      setExportStatus(`Exported ${settings.memoryItems.length} memories to JSON.`);
    } else {
      const md = buildMemoriesMarkdownExport(settings.memoryItems);
      downloadMemoryExport(`forgex-memories-${stamp}.md`, md, 'text/markdown;charset=utf-8');
      setExportStatus(`Exported ${settings.memoryItems.length} memories to Markdown.`);
    }
    window.setTimeout(() => setExportStatus(null), 2600);
  };

  const handleCopyImportPrompt = async () => {
    try {
      await navigator.clipboard.writeText(MEMORY_IMPORT_PROMPT);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      setCopiedPrompt(false);
    }
  };

  const mergeParseResult = (result: {
    candidates: MemoryImportCandidate[];
    filesProcessed: string[];
    duplicateCount: number;
    warnings: string[];
    errors: string[];
  }) => {
    setImportErrors(result.errors);
    setImportWarnings(result.warnings);
    setDuplicateSkipped(result.duplicateCount);
    setProcessedFiles((prev) => Array.from(new Set([...prev, ...result.filesProcessed])));

    if (result.candidates.length > 0) {
      setPreviewCandidates((prev) => {
        const existingNorms = new Set(prev.map((c) => c.content.toLowerCase().trim()));
        const uniqueNew = result.candidates.filter(
          (c) => !existingNorms.has(c.content.toLowerCase().trim())
        );
        return [...uniqueNew, ...prev];
      });
    }
  };

  const handleIncomingFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setIsParsingFiles(true);
    setImportErrors([]);
    setImportWarnings([]);
    setImportedStatus(null);
    try {
      const parsed = await parseMemoryFiles(files, settings.memoryItems);
      mergeParseResult(parsed);
    } finally {
      setIsParsingFiles(false);
    }
  };

  const handleFileInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await handleIncomingFiles(files);
    }
    e.target.value = '';
  };

  const handleDragOver = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDraggingFiles) setIsDraggingFiles(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDraggingFiles(false);
  };

  const handleDrop = async (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFiles(false);
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      await handleIncomingFiles(files);
    }
  };

  const handlePreviewPastedText = (e: FormEvent) => {
    e.preventDefault();
    setImportedStatus(null);
    const parsed = parsePastedMemoryText(importText, settings.memoryItems);
    mergeParseResult(parsed);
    if (parsed.candidates.length > 0) {
      setImportText('');
    }
  };

  const toggleCandidate = (id: string) => {
    setPreviewCandidates((prev) =>
      prev.map((c) => (c.id === id ? { ...c, selected: !c.selected } : c))
    );
  };

  const toggleAllCandidates = (selected: boolean) => {
    setPreviewCandidates((prev) => prev.map((c) => ({ ...c, selected })));
  };

  const clearPreview = () => {
    setPreviewCandidates([]);
    setProcessedFiles([]);
    setImportErrors([]);
    setImportWarnings([]);
    setDuplicateSkipped(0);
  };

  const handleCommitPreviewImport = () => {
    const chosen = previewCandidates.filter((c) => c.selected);
    if (chosen.length === 0) return;

    const now = Date.now();
    const added: MemoryItem[] = chosen.map((c, idx) => ({
      id: `mem_imp_${now}_${idx}`,
      content: c.content,
      category: c.category,
      sensitive: c.sensitive || undefined,
      updatedAt: now,
    }));

    onUpdateSettings({ memoryItems: [...added, ...settings.memoryItems] });
    setImportedStatus(
      `Imported ${added.length} memor${added.length === 1 ? 'y' : 'ies'} into FORGEX.`
    );
    clearPreview();
    setMemoryManagerOpen(true);
    window.setTimeout(() => setImportedStatus(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Custom Instructions */}
      <section>
        <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Instructions</h3>
        <p className="mt-1 text-xs text-[var(--q-fg-subtle)]">
          FORGEX keeps these custom instructions in mind across your conversations and coding sessions.
        </p>
        <textarea
          rows={4}
          aria-label="Custom instructions"
          value={settings.customInstructions}
          onChange={(e) => onUpdateSettings({ customInstructions: e.target.value })}
          placeholder="Example: Think critically, prefer concise TypeScript examples, and explain trade-offs clearly."
          className="mt-2.5 w-full rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-3.5 text-xs leading-relaxed text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:border-[var(--q-accent)] focus:outline-none"
        />
      </section>

      {/* Memory Controls */}
      <section>
        <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Memory</h3>
        <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">Search and reference chats</p>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Allow FORGEX to reference relevant details from past conversations.
              </p>
            </div>
            <StudioToggle
              checked={settings.searchPastChatsEnabled}
              onChange={(next) => onUpdateSettings({ searchPastChatsEnabled: next })}
              label="Search and reference chats"
            />
          </div>

          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">Generate memory from chats</p>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Remember recurring project conventions, preferences, and goals automatically.
              </p>
            </div>
            <StudioToggle
              checked={settings.generateMemoryEnabled}
              onChange={(next) => onUpdateSettings({ generateMemoryEnabled: next })}
              label="Generate memory from chats"
            />
          </div>

          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">
                Include sensitive topics in memory
              </p>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Allow saving and sending sensitive memories to your active workspace context.
              </p>
            </div>
            <StudioToggle
              checked={settings.includeSensitiveMemory}
              onChange={(next) => onUpdateSettings({ includeSensitiveMemory: next })}
              label="Include sensitive topics in memory"
            />
          </div>

          {/* Stored Memory Viewer / Editor + Export */}
          <div className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-[var(--q-fg)]">FORGEX memory</p>
                <p className="text-xs text-[var(--q-fg-subtle)]">
                  {settings.memoryItems.length} saved item
                  {settings.memoryItems.length === 1 ? '' : 's'} — view, add, delete, or export anytime.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={settings.memoryItems.length === 0}
                  onClick={() => handleExportMemories('json')}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-2.5 text-xs font-medium text-[var(--q-fg-muted)] transition-colors hover:border-[var(--q-accent)] hover:text-[var(--q-fg)] disabled:opacity-40"
                  title="Export FORGEX memories as portable JSON"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--q-accent)]" aria-hidden="true" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  disabled={settings.memoryItems.length === 0}
                  onClick={() => handleExportMemories('md')}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-2.5 text-xs font-medium text-[var(--q-fg-muted)] transition-colors hover:border-[var(--q-accent)] hover:text-[var(--q-fg)] disabled:opacity-40"
                  title="Export FORGEX memories as Markdown"
                >
                  <FileText className="h-3.5 w-3.5 text-[var(--q-accent)]" aria-hidden="true" />
                  <span>Export MD</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMemoryManagerOpen((prev) => !prev)}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-semibold text-[var(--q-fg)] hover:border-[var(--q-accent)]"
                >
                  <span>{memoryManagerOpen ? 'Close' : 'Open'}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${memoryManagerOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {exportStatus && (
              <p className="mt-2 text-xs text-emerald-400">{exportStatus}</p>
            )}

            {memoryManagerOpen && (
              <div className="mt-3 space-y-3 rounded-xl border border-[var(--q-border-subtle)] bg-[var(--q-canvas)] p-3.5">
                <form onSubmit={handleAddMemory} className="flex gap-2">
                  <input
                    type="text"
                    value={newMemory}
                    onChange={(e) => setNewMemory(e.target.value)}
                    placeholder="Add a memory (e.g. Target Android API 35 with Kotlin)"
                    className="min-h-[36px] flex-1 rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-3 text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)]"
                  />
                  <button
                    type="submit"
                    disabled={!newMemory.trim()}
                    className="min-h-[36px] rounded-lg bg-[var(--q-accent)] px-3 text-xs font-semibold text-[var(--q-accent-fg)] disabled:opacity-45"
                  >
                    Save
                  </button>
                </form>

                {settings.memoryItems.length === 0 ? (
                  <p className="text-xs text-[var(--q-fg-subtle)]">No stored memories yet.</p>
                ) : (
                  <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
                    {settings.memoryItems.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-start justify-between gap-2 rounded-lg border border-[var(--q-border-subtle)] bg-[var(--q-card)] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="text-[var(--q-fg)]">{item.content}</p>
                          <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] text-[var(--q-fg-subtle)]">
                            <span>{item.category}</span>
                            {item.sensitive && (
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-400">
                                sensitive
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteMemory(item.id)}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--q-fg-subtle)] hover:text-red-400"
                          aria-label="Delete memory item"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Import Memory From Other AI Providers (Drag-and-Drop + Add Files + ZIP Unpacking + Preview) */}
          <div className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-[var(--q-fg)]">
                  Import memory from other AI providers
                </p>
                <p className="text-xs text-[var(--q-fg-subtle)]">
                  Drag &amp; drop exported archives (.zip, .md, .txt, .json), click Add files, or paste memories below.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen((prev) => !prev)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-semibold text-[var(--q-fg)] hover:border-[var(--q-accent)] whitespace-nowrap"
              >
                <Import className="h-3.5 w-3.5 text-[var(--q-accent)]" aria-hidden="true" />
                <span>{importOpen ? 'Close import' : 'Start import'}</span>
              </button>
            </div>

            {importedStatus && (
              <p className="mt-2 text-xs font-medium text-emerald-400">{importedStatus}</p>
            )}

            {importOpen && (
              <div className="mt-3 space-y-3 rounded-xl border border-[var(--q-border-subtle)] bg-[var(--q-canvas)] p-3.5">
                {/* Export Helper Prompt */}
                <div className="flex items-start justify-between gap-2 rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] p-3">
                  <p className="text-xs leading-relaxed text-[var(--q-fg-muted)]">
                    {MEMORY_IMPORT_PROMPT}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopyImportPrompt()}
                    className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-md border border-[var(--q-border)] px-2 text-xs font-medium text-[var(--q-fg)] hover:border-[var(--q-accent)]"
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

                {/* Drag-and-Drop Dropzone + Add Files Button */}
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => void handleDrop(e)}
                  className={`rounded-xl border-2 border-dashed p-4 transition-colors ${
                    isDraggingFiles
                      ? 'border-[var(--q-accent)] bg-[var(--q-accent-soft)]'
                      : 'border-[var(--q-border)] bg-[var(--q-card)]/80 hover:border-[var(--q-accent)]/60'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".zip,.md,.txt,.json"
                    onChange={(e) => void handleFileInputChange(e)}
                    className="hidden"
                    aria-label="Add memory export files"
                  />
                  <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
                    <div className="flex items-center gap-3 text-left">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--q-border)] bg-[var(--q-surface)] text-[var(--q-accent)]">
                        <FileArchive className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-[var(--q-fg)]">
                          {isDraggingFiles
                            ? 'Drop your memory files or ZIP archive to parse'
                            : isParsingFiles
                              ? 'Unpacking and parsing memory files…'
                              : 'Drop .zip, .md, .txt, or .json exports here'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--q-fg-subtle)]">
                          Supports ChatGPT/Claude ZIP archives, FORGEX JSON exports, and Markdown/text notes (max 15 MB/file).
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isParsingFiles}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-[var(--q-accent)] px-3.5 text-xs font-semibold text-[var(--q-accent-fg)] transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add files</span>
                    </button>
                  </div>
                </div>

                {/* Paste Text Area (also accepts file drops) */}
                <form
                  onSubmit={handlePreviewPastedText}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => void handleDrop(e)}
                  className="space-y-2"
                >
                  <textarea
                    rows={3}
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    placeholder="Or paste bulleted memories / JSON exported from ChatGPT, Claude, or another assistant…"
                    className="w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] p-2.5 text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:border-[var(--q-accent)] focus:outline-none"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--q-fg-subtle)]">
                      {processedFiles.length > 0
                        ? `Loaded: ${processedFiles.join(', ')}`
                        : 'Parsed items open in preview before saving.'}
                    </span>
                    <button
                      type="submit"
                      disabled={!importText.trim()}
                      className="min-h-[32px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-semibold text-[var(--q-fg)] hover:border-[var(--q-accent)] disabled:opacity-45"
                    >
                      Preview pasted text
                    </button>
                  </div>
                </form>

                {/* Validation Errors & Warnings */}
                {importErrors.length > 0 && (
                  <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-400">
                    {importErrors.map((err, i) => (
                      <div key={i} className="flex items-start gap-1.5">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{err}</span>
                      </div>
                    ))}
                  </div>
                )}

                {importWarnings.length > 0 && (
                  <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-xs text-amber-300">
                    {importWarnings.map((warn, i) => (
                      <p key={i}>{warn}</p>
                    ))}
                  </div>
                )}

                {/* Interactive Import Preview List */}
                {previewCandidates.length > 0 && (
                  <div className="space-y-2.5 rounded-xl border border-[var(--q-accent)]/40 bg-[var(--q-card)] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--q-border-subtle)] pb-2">
                      <div>
                        <p className="text-xs font-semibold text-[var(--q-fg)]">
                          Import Preview ({selectedCandidateCount} of {previewCandidates.length} selected)
                        </p>
                        {duplicateSkipped > 0 && (
                          <p className="text-[11px] text-[var(--q-fg-subtle)]">
                            {duplicateSkipped} duplicate{duplicateSkipped === 1 ? '' : 's'} automatically skipped.
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => toggleAllCandidates(true)}
                          className="text-[var(--q-accent)] hover:underline"
                        >
                          Select all
                        </button>
                        <span className="text-[var(--q-fg-subtle)]">·</span>
                        <button
                          type="button"
                          onClick={() => toggleAllCandidates(false)}
                          className="text-[var(--q-fg-muted)] hover:underline"
                        >
                          None
                        </button>
                        <span className="text-[var(--q-fg-subtle)]">·</span>
                        <button
                          type="button"
                          onClick={clearPreview}
                          className="text-red-400 hover:underline"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                      {previewCandidates.map((cand) => (
                        <li
                          key={cand.id}
                          className="flex items-start gap-2 rounded-lg border border-[var(--q-border-subtle)] bg-[var(--q-canvas)] px-2.5 py-2 text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={cand.selected}
                            onChange={() => toggleCandidate(cand.id)}
                            aria-label={`Select memory: ${cand.content.slice(0, 40)}`}
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--q-accent)]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[var(--q-fg)] leading-snug">{cand.content}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[var(--q-fg-subtle)]">
                              <span className="rounded bg-[var(--q-muted)] px-1.5 py-0.5">
                                {cand.category}
                              </span>
                              <span className="truncate max-w-[180px]">{cand.sourceFile}</span>
                              {cand.sensitive && (
                                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-400">
                                  sensitive
                                </span>
                              )}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={clearPreview}
                        className="min-h-[34px] rounded-lg border border-[var(--q-border)] px-3 text-xs font-medium text-[var(--q-fg-muted)] hover:text-[var(--q-fg)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={selectedCandidateCount === 0}
                        onClick={handleCommitPreviewImport}
                        className="min-h-[34px] rounded-lg bg-[var(--q-accent)] px-4 text-xs font-semibold text-[var(--q-accent-fg)] disabled:opacity-45"
                      >
                        Confirm Import ({selectedCandidateCount})
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

// Re-export icons used for convenience
export { FileCode2, Globe, Layers };
