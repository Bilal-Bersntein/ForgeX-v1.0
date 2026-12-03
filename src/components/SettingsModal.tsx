import {
  Bell,
  Brain,
  Briefcase,
  Check,
  Code2,
  Copy,
  Cpu,
  Globe,
  HardDrive,
  KeyRound,
  Keyboard,
  Laptop,
  Monitor,
  Moon,
  Palette,
  Play,
  Plug,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Sliders,
  Sun,
  Trash2,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  MEDIA_MODEL_PROFILES,
  MEDIA_RUNTIME_OPTIONS,
  findMediaModelProfile,
} from '../config/mediaModels';
import {
  DARK_THEME_PRESETS,
  FONT_FAMILY_OPTIONS,
  FONT_SIZE_OPTIONS,
  QUARTZ_SHORTCUTS,
  playCompletionChime,
} from '../config/settings';
import { formatMicroUsd } from '../core/deterministicTools';
import type {
  AuthSessionContract,
  AutonomyLevel,
  BackendHealth,
  BrowsingHistoryItem,
  LicenseContract,
  MediaAspectRatio,
  MediaModelProfileId,
  MediaRuntimeId,
  MediaRuntimeStatusResponse,
  ModelCatalogEntry,
  ProviderStatusSummary,
  QuartzSettings,
  SettingsSectionId,
  WorkspaceProject,
} from '../types/quartz';
import { ApiKeyVaultPanel } from './settings/ApiKeyVaultPanel';
import { ProfileAccountPanel } from './settings/ProfileSettingsPanel';
import {
  CapabilitiesPanel,
  DesktopExtensionsPanel,
  PersonalizationPanel,
  PluginsPanel,
} from './settings/StudioSettingsPanels';

interface SettingsModalProps {
  open: boolean;
  initialSection?: SettingsSectionId;
  focusSearch?: boolean;
  settings: QuartzSettings;
  projects: WorkspaceProject[];
  activeProject: WorkspaceProject;
  models: ModelCatalogEntry[];
  selectedModel: ModelCatalogEntry;
  providerStatus: ProviderStatusSummary | null;
  mediaRuntimeStatus: MediaRuntimeStatusResponse | null;
  health: BackendHealth | null;
  authSession: AuthSessionContract | null;
  license: LicenseContract | null;
  browsingHistory: BrowsingHistoryItem[];
  wakeLockActive: boolean;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<QuartzSettings>) => void;
  onResetSettings: () => void;
  onSelectProject: (projectId: string) => void;
  onSelectModel: (entry: ModelCatalogEntry) => void;
  onRefreshModels: () => void;
  onRunShortcut: (shortcutId: string) => void;
  onClearBrowsingHistory: () => void;
  onExportWorkspace: () => void;
  onClearAllLocalData: () => void;
  onResetProjects: () => void;
}

interface SectionMeta {
  id: SettingsSectionId;
  label: string;
  icon: typeof Settings;
  keywords: string;
}

const SETTINGS_SECTIONS: SectionMeta[] = [
  {
    id: 'general',
    label: 'General',
    icon: Settings,
    keywords: 'layout knowledge work software engineering permissions turbo balanced ask queue enter ctrl send composer',
  },
  {
    id: 'vault',
    label: 'API Key Vault',
    icon: KeyRound,
    keywords: 'api key vault openai anthropic claude gemini google openrouter nvidia nemotron ollama llms.txt secret token base url test connection frontier',
  },
  {
    id: 'personalization',
    label: 'Personalization',
    icon: Brain,
    keywords: 'instructions custom memory search chats import export preferences voice tone style your quartz',
  },
  {
    id: 'capabilities',
    label: 'Capabilities',
    icon: Sliders,
    keywords: 'artifacts charts diagrams create edit files internet design systems tokens quartz browser site permissions computer use unhide denied apps spoken language style',
  },
  {
    id: 'plugins',
    label: 'Plugins',
    icon: Plug,
    keywords: 'plugins connectors skills figma github godaddy microsoft learn terraform cloudflare cloudinary control plane descript framer gmail pdf viewer supabase mailerlite forgecore-5size browse create',
  },
  {
    id: 'desktop',
    label: 'Desktop & MCP',
    icon: HardDrive,
    keywords: 'desktop app extensions storage trusted folders advanced settings mcpb dxt local mcp servers forgecore-5size edit config json',
  },
  {
    id: 'models',
    label: 'Models',
    icon: Cpu,
    keywords: 'forgecore pulsar9 titanium titan1 genesis1 thor ronin spark tiers ollama localhost cloud orchestrator executor quota api key namespace',
  },
  {
    id: 'appearance',
    label: 'Appearance',
    icon: Palette,
    keywords: 'theme dark light system contrast strong font family size vesper midnight obsidian graphite colors verbose steps zoom',
  },
  {
    id: 'application',
    label: 'Application',
    icon: Laptop,
    keywords: 'prevent sleep wake lock background remote control qr pairing device name link notification preferences',
  },
  {
    id: 'browser',
    label: 'Browser',
    icon: Globe,
    keywords: 'open links external built-in preview download export history actuation rules allow deny urls',
  },
  {
    id: 'shortcuts',
    label: 'Shortcuts',
    icon: Keyboard,
    keywords: 'keyboard keybindings ctrl+k ctrl+p ctrl+b sidebar panel zoom navigation command palette',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    icon: Bell,
    keywords: 'alerts sounds chime volume agent finish completion desktop notification',
  },
  {
    id: 'account',
    label: 'Account & Profile',
    icon: User,
    keywords: 'profile photo avatar full name preferred name work role organization id sessions logged in devices revoke telemetry emails plan session reset clear delete local data workspace projects sign out',
  },
];

function ToggleSwitch({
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

function DeterministicQrGraphic({ seed }: { seed: string }) {
  const cells = useMemo(() => {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const grid: boolean[] = [];
    for (let r = 0; r < 11; r += 1) {
      for (let c = 0; c < 11; c += 1) {
        const inFinder =
          (r < 3 && c < 3) || (r < 3 && c > 7) || (r > 7 && c < 3);
        if (inFinder) {
          const border =
            r === 0 || r === 2 || r === 8 || r === 10 || c === 0 || c === 2 || c === 8 || c === 10;
          grid.push(border || (r === 1 && c === 1) || (r === 1 && c === 9) || (r === 9 && c === 1));
        } else {
          const bit = ((hash >>> ((r * 11 + c) % 29)) ^ (r * 7 + c * 13)) & 1;
          grid.push(bit === 1);
        }
      }
    }
    return grid;
  }, [seed]);

  return (
    <svg
      viewBox="0 0 110 110"
      className="h-20 w-20 shrink-0 rounded-lg bg-white p-1.5"
      role="img"
      aria-label={`Pairing QR code for ${seed}`}
    >
      {cells.map((filled, idx) => {
        if (!filled) return null;
        const r = Math.floor(idx / 11);
        const c = idx % 11;
        return <rect key={idx} x={c * 10} y={r * 10} width={9} height={9} rx={1.5} fill="#0F172A" />;
      })}
    </svg>
  );
}

function QuotaRing({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = 14;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <svg viewBox="0 0 36 36" className="h-8 w-8 shrink-0" aria-hidden="true">
      <circle
        cx="18"
        cy="18"
        r={radius}
        fill="none"
        stroke="var(--q-muted)"
        strokeWidth="3.2"
      />
      <circle
        cx="18"
        cy="18"
        r={radius}
        fill="none"
        stroke="var(--q-accent)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        transform="rotate(-90 18 18)"
      />
    </svg>
  );
}

export function SettingsModal({
  open,
  initialSection = 'general',
  focusSearch = false,
  settings,
  projects,
  activeProject,
  models,
  selectedModel,
  providerStatus,
  mediaRuntimeStatus,
  health,
  authSession,
  license,
  browsingHistory,
  wakeLockActive,
  onClose,
  onUpdateSettings,
  onResetSettings,
  onSelectProject,
  onSelectModel,
  onRefreshModels,
  onRunShortcut,
  onClearBrowsingHistory,
  onExportWorkspace,
  onClearAllLocalData,
  onResetProjects,
}: SettingsModalProps) {
  const [activeSection, setActiveSection] = useState<SettingsSectionId>(initialSection);
  const [globalSearch, setGlobalSearch] = useState('');
  const [shortcutSearch, setShortcutSearch] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [newRulePattern, setNewRulePattern] = useState('');
  const [newRuleAction, setNewRuleAction] = useState<'allow' | 'deny'>('allow');
  const [notifPerm, setNotifPerm] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return window.Notification.permission;
  });
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveSection(initialSection);
    if (focusSearch) {
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, initialSection, focusSearch, onClose]);

  const filteredSections = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return SETTINGS_SECTIONS;
    return SETTINGS_SECTIONS.filter(
      (s) => s.label.toLowerCase().includes(q) || s.keywords.includes(q)
    );
  }, [globalSearch]);

  useEffect(() => {
    if (
      globalSearch.trim() &&
      filteredSections.length > 0 &&
      !filteredSections.some((s) => s.id === activeSection)
    ) {
      setActiveSection(filteredSections[0].id);
    }
  }, [activeSection, filteredSections, globalSearch]);

  const filteredShortcuts = useMemo(() => {
    const q = shortcutSearch.trim().toLowerCase();
    if (!q) return QUARTZ_SHORTCUTS;
    return QUARTZ_SHORTCUTS.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.keys.some((k) => k.toLowerCase().includes(q))
    );
  }, [shortcutSearch]);

  if (!open) return null;

  const activePresetMeta =
    DARK_THEME_PRESETS.find((p) => p.id === settings.darkPreset) ?? DARK_THEME_PRESETS[0];

  const requestBrowserNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPerm('unsupported');
      return;
    }
    try {
      const result = await window.Notification.requestPermission();
      setNotifPerm(result);
      if (result === 'granted') {
        onUpdateSettings({ notificationsEnabled: true });
      }
    } catch {
      setNotifPerm('denied');
    }
  };

  const handleCopyPairingLink = async () => {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://threadforge.cloud';
    const slug = encodeURIComponent(settings.deviceName.trim() || 'FORGEX-Workstation');
    const url = `${base}/?device=${slug}&scope=${encodeURIComponent(activeProject.name)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleAddRule = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newRulePattern.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    if (!cleaned) return;
    onUpdateSettings({
      browserActuationRules: [
        ...settings.browserActuationRules,
        {
          id: `rule_${Date.now()}`,
          pattern: cleaned,
          action: newRuleAction,
        },
      ],
    });
    setNewRulePattern('');
  };

  const handleRemoveRule = (id: string) => {
    onUpdateSettings({
      browserActuationRules: settings.browserActuationRules.filter((r) => r.id !== id),
    });
  };

  const toggleShortcutEnabled = (id: string) => {
    const exists = settings.disabledShortcutIds.includes(id);
    onUpdateSettings({
      disabledShortcutIds: exists
        ? settings.disabledShortcutIds.filter((s) => s !== id)
        : [...settings.disabledShortcutIds, id],
    });
  };

  const budgetMicro = license?.sessionBudgetMicroUsd ?? 250000;
  const spentMicro = license?.sessionSpentMicroUsd ?? 0;
  const remainingPct =
    budgetMicro > 0 ? Math.max(0, Math.min(100, Math.round(((budgetMicro - spentMicro) / budgetMicro) * 100))) : 100;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="FORGEX v1.0 Settings"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 flex h-[min(86dvh,740px)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--q-border)] bg-[var(--q-surface)] text-[var(--q-fg)] shadow-2xl md:flex-row">
        {/* Left Navigation Column */}
        <aside className="flex shrink-0 flex-col border-b border-[var(--q-border-subtle)] bg-[var(--q-canvas)] md:w-64 md:border-r md:border-b-0">
          {/* Search settings box */}
          <div className="p-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--q-fg-subtle)]"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search settings"
                className="min-h-[38px] w-full rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] py-1.5 pr-3 pl-9 text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:border-[var(--q-accent)] focus:outline-none"
              />
            </div>
          </div>

          {/* Mobile Horizontal Section Bar / Desktop Vertical Sidebar */}
          <div className="quartz-scroll flex flex-1 gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:overflow-y-auto md:px-2.5 md:pb-3">
            <p className="hidden px-2.5 pt-1 pb-1 text-[11px] font-semibold text-[var(--q-fg-subtle)] md:block">
              Settings
            </p>
            {filteredSections
              .filter((s) => s.id !== 'account')
              .map((section) => {
                const Icon = section.icon;
                const selected = activeSection === section.id;
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => setActiveSection(section.id)}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors whitespace-nowrap md:w-full ${
                      selected
                        ? 'bg-[var(--q-muted)] text-[var(--q-fg)] ring-1 ring-inset ring-[var(--q-accent)]/50'
                        : 'text-[var(--q-fg-muted)] hover:bg-[var(--q-card)] hover:text-[var(--q-fg)]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        selected ? 'text-[var(--q-accent)]' : 'text-[var(--q-fg-subtle)]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{section.label}</span>
                  </button>
                );
              })}

            {/* Projects Quick Switcher (desktop) */}
            <div className="mt-4 hidden border-t border-[var(--q-border-subtle)] pt-3 md:block">
              <p className="px-2.5 pb-1.5 text-[11px] font-semibold text-[var(--q-fg-subtle)]">
                Projects
              </p>
              <div className="space-y-0.5">
                {projects.map((proj) => {
                  const isActive = proj.id === activeProject.id;
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => onSelectProject(proj.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left font-mono text-xs transition-colors ${
                        isActive
                          ? 'bg-[var(--q-accent-soft)] font-semibold text-[var(--q-fg)]'
                          : 'text-[var(--q-fg-muted)] hover:bg-[var(--q-card)] hover:text-[var(--q-fg)]'
                      }`}
                    >
                      <span className="truncate">{proj.name}</span>
                      {isActive && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--q-accent)]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Account Profile Footer Button */}
          <div className="border-t border-[var(--q-border-subtle)] p-2.5">
            <button
              type="button"
              onClick={() => setActiveSection('account')}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                activeSection === 'account'
                  ? 'bg-[var(--q-muted)] ring-1 ring-inset ring-[var(--q-accent)]/50'
                  : 'hover:bg-[var(--q-card)]'
              }`}
            >
              {settings.profilePhotoDataUrl ? (
                <img
                  src={settings.profilePhotoDataUrl}
                  alt="Profile avatar"
                  className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-[var(--q-border)]"
                />
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--q-accent)] text-xs font-bold text-[var(--q-accent-fg)]">
                  {(settings.preferredName || settings.fullName || authSession?.principal || 'Q')
                    .trim()
                    .slice(0, 1)
                    .toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[var(--q-fg)]">
                  {settings.preferredName || settings.fullName || 'FORGEX Account'}
                </p>
                <p className="truncate text-[11px] text-[var(--q-fg-subtle)]">
                  {settings.workRole || authSession?.surface || 'threadforgeofficial.com'}
                </p>
              </div>
            </button>
          </div>
        </aside>

        {/* Right Detail Panel */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--q-surface)]">
          {/* Top Modal Header */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--q-border-subtle)] px-6 py-4">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold tracking-tight text-[var(--q-fg)]">
                {SETTINGS_SECTIONS.find((s) => s.id === activeSection)?.label ?? 'Settings'}
              </h2>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                {activeSection === 'general' &&
                  'Configure workspace layout, execution permissions, and composer behavior.'}
                {activeSection === 'vault' &&
                  'Configure masked server-side API keys, custom endpoints, live connection tests, and Nemotron llms.txt reference.'}
                {activeSection === 'personalization' &&
                  'Customize instructions, chat memory, and memory imports across providers.'}
                {activeSection === 'capabilities' &&
                  'Manage artifacts, file creation, design systems, browser permissions, computer use, and voice.'}
                {activeSection === 'plugins' &&
                  'Connect integrations, manage active plugins & skills, or create custom connectors.'}
                {activeSection === 'desktop' &&
                  'Configure local storage, trusted folders, .MCPB/.DXT extensions, and local MCP servers.'}
                {activeSection === 'application' &&
                  'Manage session keep-awake, remote device pairing, and system preferences.'}
                {activeSection === 'appearance' &&
                  'Configure visual theme, contrast, typography, and conversation detail.'}
                {activeSection === 'shortcuts' &&
                  'Keyboard shortcuts for quick navigation and studio control.'}
                {activeSection === 'notifications' &&
                  'Manage completion notifications and audio alert preferences.'}
                {activeSection === 'models' &&
                  'Select Forgecore or Ollama models, orchestrator routing, and quota status.'}
                {activeSection === 'browser' &&
                  'Configure link opening, export format, history, and preview actuation rules.'}
                {activeSection === 'account' &&
                  'Manage profile details, organization ID, active device sessions, and workspace data.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
              aria-label="Close settings"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Scrollable Section Body */}
          <div className="quartz-scroll flex-1 overflow-y-auto px-6 py-5">
            {/* API KEY VAULT */}
            {activeSection === 'vault' && (
              <ApiKeyVaultPanel
                attachNemotronLlmsTxt={settings.attachNemotronLlmsTxt}
                onToggleAttachNemotronLlmsTxt={(next) =>
                  onUpdateSettings({ attachNemotronLlmsTxt: next })
                }
                onVaultChanged={onRefreshModels}
              />
            )}

            {/* 1. GENERAL */}
            {activeSection === 'general' && (
              <div className="space-y-6">
                <section>
                  <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">
                    Interface Layout
                  </h3>
                  <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ interfaceLayout: 'knowledge' })}
                      className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors ${
                        settings.interfaceLayout === 'knowledge'
                          ? 'border-[var(--q-accent)] bg-[var(--q-accent-soft)]'
                          : 'border-[var(--q-border)] bg-[var(--q-card)] hover:bg-[var(--q-muted)]/60'
                      }`}
                    >
                      <Briefcase className="h-5 w-5 text-[var(--q-accent)]" aria-hidden="true" />
                      <p className="mt-2.5 text-sm font-semibold text-[var(--q-fg)]">
                        Knowledge Work
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--q-fg-subtle)]">
                        Simplified interface for research, writing, essays, and everyday tasks.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ interfaceLayout: 'engineering' })}
                      className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors ${
                        settings.interfaceLayout === 'engineering'
                          ? 'border-[var(--q-accent)] bg-[var(--q-accent-soft)]'
                          : 'border-[var(--q-border)] bg-[var(--q-card)] hover:bg-[var(--q-muted)]/60'
                      }`}
                    >
                      <Code2 className="h-5 w-5 text-[var(--q-accent)]" aria-hidden="true" />
                      <p className="mt-2.5 text-sm font-semibold text-[var(--q-fg)]">
                        Software Engineering
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--q-fg-subtle)]">
                        Full coding studio with file explorer, sandboxed live preview, and project controls.
                      </p>
                    </button>
                  </div>
                </section>

                <section>
                  <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Permissions</h3>
                  <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">This computer</p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Controls local file edits and execution autonomy.
                        </p>
                      </div>
                      <select
                        aria-label="This computer permission level"
                        value={settings.localPermission}
                        onChange={(e) =>
                          onUpdateSettings({ localPermission: e.target.value as AutonomyLevel })
                        }
                        className="min-h-[36px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-medium text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
                      >
                        <option value="turbo">Turbo (Auto-apply)</option>
                        <option value="balanced">Balanced</option>
                        <option value="ask">Ask before actions</option>
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">Remote</p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Controls permissions for remote Forgecore and cloud sessions.
                        </p>
                      </div>
                      <select
                        aria-label="Remote permission level"
                        value={settings.remotePermission}
                        onChange={(e) =>
                          onUpdateSettings({ remotePermission: e.target.value as AutonomyLevel })
                        }
                        className="min-h-[36px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-medium text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
                      >
                        <option value="turbo">Turbo</option>
                        <option value="balanced">Balanced</option>
                        <option value="ask">Ask before actions</option>
                      </select>
                    </div>
                  </div>
                </section>

                <section>
                  <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Input Box</h3>
                  <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">Queued messages</p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Choose what happens when you send a follow-up while a reply is streaming.
                        </p>
                      </div>
                      <div className="inline-flex rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] p-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ queuedMessageBehavior: 'queue' })}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            settings.queuedMessageBehavior === 'queue'
                              ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                              : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                          }`}
                        >
                          Queue
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({ queuedMessageBehavior: 'send_immediately' })
                          }
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            settings.queuedMessageBehavior === 'send_immediately'
                              ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                              : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                          }`}
                        >
                          Send Immediately
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">Send message</p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Choose which key submits a prompt in the chat composer.
                        </p>
                      </div>
                      <div className="inline-flex rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] p-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ sendKeyBehavior: 'enter' })}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            settings.sendKeyBehavior === 'enter'
                              ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                              : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                          }`}
                        >
                          Enter
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ sendKeyBehavior: 'ctrl_enter' })}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            settings.sendKeyBehavior === 'ctrl_enter'
                              ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                              : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                          }`}
                        >
                          Ctrl+Enter
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* 2. APPLICATION */}
            {activeSection === 'application' && (
              <div className="space-y-6">
                <section>
                  <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Session &amp; Power</h3>
                  <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
                    <div className="flex items-center justify-between gap-4 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">Prevent sleep</p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Keep screen awake during long coding or generation sessions.{' '}
                          {settings.preventSleep && (
                            <span className="font-mono text-[var(--q-accent)]">
                              ({wakeLockActive ? 'Wake lock active' : 'Supported when tab focused'})
                            </span>
                          )}
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={settings.preventSleep}
                        onChange={(next) => onUpdateSettings({ preventSleep: next })}
                        label="Prevent sleep"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">
                          Persist session in background
                        </p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Keep active project files and conversation drafts saved locally across reloads.
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={settings.keepInBackground}
                        onChange={(next) => onUpdateSettings({ keepInBackground: next })}
                        label="Persist session in background"
                      />
                    </div>
                  </div>
                </section>

                <section>
                  <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Remote Control</h3>
                  <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
                    <div className="flex items-center justify-between gap-4 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">
                          Enable Remote Control
                        </p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Pair another device or FORGEX companion to this workspace scope.
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={settings.remoteControlEnabled}
                        onChange={(next) => onUpdateSettings({ remoteControlEnabled: next })}
                        label="Enable Remote Control"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 p-4">
                      <div className="min-w-[200px] flex-1">
                        <label
                          htmlFor="quartz-device-name"
                          className="block text-sm font-medium text-[var(--q-fg)]"
                        >
                          Device name
                        </label>
                        <input
                          id="quartz-device-name"
                          type="text"
                          value={settings.deviceName}
                          onChange={(e) => onUpdateSettings({ deviceName: e.target.value })}
                          className="mt-2 min-h-[36px] w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-3 text-xs font-medium text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
                        />
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--q-fg-subtle)]">
                          <span>Scan to open on another device, or</span>
                          <button
                            type="button"
                            onClick={() => void handleCopyPairingLink()}
                            className="inline-flex items-center gap-1 font-medium text-[var(--q-accent)] hover:underline"
                          >
                            {copiedLink ? (
                              <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Link copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>copy link</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                      <DeterministicQrGraphic seed={settings.deviceName || 'FORGEX-Workstation'} />
                    </div>
                  </div>
                </section>

                <section>
                  <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">System Notifications</h3>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-4">
                    <div>
                      <p className="text-sm font-medium text-[var(--q-fg)]">
                        Browser notification permission
                      </p>
                      <p className="text-xs text-[var(--q-fg-subtle)]">
                        Current browser status: <span className="font-mono">{notifPerm}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void requestBrowserNotifications()}
                      className="min-h-[36px] rounded-lg border border-[var(--q-border)] bg-[var(--q-muted)] px-3.5 text-xs font-semibold text-[var(--q-fg)] transition-colors hover:border-[var(--q-accent)] whitespace-nowrap"
                    >
                      {notifPerm === 'granted' ? 'Permission Granted' : 'Enable Browser Alerts'}
                    </button>
                  </div>
                </section>
              </div>
            )}

            {/* 3. APPEARANCE */}
            {activeSection === 'appearance' && (
              <div className="space-y-6">
                <section>
                  <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Chat</h3>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-4">
                    <div>
                      <p className="text-sm font-medium text-[var(--q-fg)]">Conversation steps</p>
                      <p className="text-xs text-[var(--q-fg-subtle)]">
                        Choose how much execution metadata and latency detail appears on replies.
                      </p>
                    </div>
                    <div className="inline-flex rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] p-0.5">
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ conversationSteps: 'default' })}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                          settings.conversationSteps === 'default'
                            ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                            : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                        }`}
                      >
                        Default
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ conversationSteps: 'verbose' })}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                          settings.conversationSteps === 'verbose'
                            ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                            : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                        }`}
                      >
                        Verbose
                      </button>
                    </div>
                  </div>
                </section>

                <section>
                  <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Appearance</h3>
                  <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <p className="text-sm font-medium text-[var(--q-fg)]">Theme</p>
                      <div className="inline-flex rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] p-0.5">
                        {(
                          [
                            { id: 'system', label: 'System', icon: Monitor },
                            { id: 'light', label: 'Light', icon: Sun },
                            { id: 'dark', label: 'Dark', icon: Moon },
                          ] as const
                        ).map((opt) => {
                          const Icon = opt.icon;
                          const active = settings.theme === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => onUpdateSettings({ theme: opt.id })}
                              aria-label={`${opt.label} theme`}
                              title={opt.label}
                              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                active
                                  ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                                  : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                              <span className="hidden sm:inline">{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <p className="text-sm font-medium text-[var(--q-fg)]">Contrast</p>
                      <div className="inline-flex rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] p-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ contrast: 'default' })}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                            settings.contrast === 'default'
                              ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                              : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                          }`}
                        >
                          Default
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ contrast: 'strong' })}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                            settings.contrast === 'strong'
                              ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                              : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                          }`}
                        >
                          Strong
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <label htmlFor="quartz-font-select" className="text-sm font-medium text-[var(--q-fg)]">
                        Font
                      </label>
                      <select
                        id="quartz-font-select"
                        value={settings.fontFamily}
                        onChange={(e) =>
                          onUpdateSettings({
                            fontFamily: e.target.value as QuartzSettings['fontFamily'],
                          })
                        }
                        className="min-h-[36px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-medium text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
                      >
                        {FONT_FAMILY_OPTIONS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <label htmlFor="quartz-size-select" className="text-sm font-medium text-[var(--q-fg)]">
                        Font size
                      </label>
                      <select
                        id="quartz-size-select"
                        value={settings.fontSizePx}
                        onChange={(e) =>
                          onUpdateSettings({ fontSizePx: Number(e.target.value) || 14 })
                        }
                        className="min-h-[36px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 font-mono text-xs font-medium text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
                      >
                        {FONT_SIZE_OPTIONS.map((px) => (
                          <option key={px} value={px}>
                            {px}px
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </section>

                <section>
                  <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Dark Theme</h3>
                  <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <label htmlFor="quartz-preset-select" className="text-sm font-medium text-[var(--q-fg)]">
                        Preset
                      </label>
                      <select
                        id="quartz-preset-select"
                        value={settings.darkPreset}
                        onChange={(e) =>
                          onUpdateSettings({
                            darkPreset: e.target.value as QuartzSettings['darkPreset'],
                            theme: settings.theme === 'light' ? 'dark' : settings.theme,
                          })
                        }
                        className="min-h-[36px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-medium text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
                      >
                        {DARK_THEME_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {[
                      { label: 'Background', hex: activePresetMeta.background },
                      { label: 'Foreground', hex: activePresetMeta.foreground },
                      { label: 'Accent', hex: activePresetMeta.accent },
                    ].map((swatch) => (
                      <div key={swatch.label} className="flex items-center justify-between gap-3 px-4 py-3">
                        <span className="text-xs font-medium text-[var(--q-fg-muted)]">
                          {swatch.label}
                        </span>
                        <span className="inline-flex items-center gap-2 rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2.5 py-1 font-mono text-xs text-[var(--q-fg)]">
                          <span
                            className="inline-block h-3.5 w-3.5 rounded border border-white/20"
                            style={{ backgroundColor: swatch.hex }}
                            aria-hidden="true"
                          />
                          <span>{swatch.hex}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* 4. SHORTCUTS */}
            {activeSection === 'shortcuts' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--q-fg-subtle)]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={shortcutSearch}
                      onChange={(e) => setShortcutSearch(e.target.value)}
                      placeholder="Search shortcuts..."
                      className="min-h-[38px] w-full rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] py-1.5 pr-3 pl-9 text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:border-[var(--q-accent)] focus:outline-none"
                    />
                  </div>
                  {settings.disabledShortcutIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ disabledShortcutIds: [] })}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] px-3 text-xs font-medium text-[var(--q-fg-muted)] hover:text-[var(--q-fg)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Re-enable all</span>
                    </button>
                  )}
                </div>

                {(['Navigation', 'Panels & Editor', 'View'] as const).map((category) => {
                  const items = filteredShortcuts.filter((s) => s.category === category);
                  if (items.length === 0) return null;
                  return (
                    <section key={category}>
                      <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">{category}</h3>
                      <div className="mt-2 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
                        {items.map((item) => {
                          const enabled = !settings.disabledShortcutIds.includes(item.id);
                          return (
                            <div
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                            >
                              <div className="min-w-0 flex-1">
                                <p
                                  className={`text-sm font-medium ${
                                    enabled ? 'text-[var(--q-fg)]' : 'text-[var(--q-fg-subtle)] line-through'
                                  }`}
                                >
                                  {item.label}
                                </p>
                                <p className="text-xs text-[var(--q-fg-subtle)]">
                                  {item.description}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <div className="flex items-center gap-1">
                                  {item.keys.map((keyCombo) => (
                                    <kbd
                                      key={keyCombo}
                                      className="rounded-md border border-[var(--q-border)] bg-[var(--q-canvas)] px-2 py-1 font-mono text-[11px] font-medium text-[var(--q-fg)]"
                                    >
                                      {keyCombo}
                                    </kbd>
                                  ))}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onRunShortcut(item.id)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--q-fg-subtle)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
                                  title={`Run ${item.label}`}
                                  aria-label={`Run ${item.label}`}
                                >
                                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <ToggleSwitch
                                  checked={enabled}
                                  onChange={() => toggleShortcutEnabled(item.id)}
                                  label={`Toggle shortcut ${item.label}`}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}

            {/* 5. NOTIFICATIONS */}
            {activeSection === 'notifications' && (
              <div className="space-y-6">
                <section>
                  <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">General</h3>
                  <div className="mt-2.5 rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-4">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">
                          Enable notifications for agent
                        </p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Show a browser notification when a response finishes or needs attention.
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={settings.notificationsEnabled}
                        onChange={(next) => {
                          onUpdateSettings({ notificationsEnabled: next });
                          if (next && notifPerm === 'default') {
                            void requestBrowserNotifications();
                          }
                        }}
                        label="Enable notifications for agent"
                      />
                    </div>
                  </div>
                </section>

                <section>
                  <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Sound</h3>
                  <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
                    <div className="flex items-center justify-between gap-4 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">
                          Enable sounds for agent
                        </p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Play a subtle completion chime when the assistant finishes replying.
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={settings.soundEnabled}
                        onChange={(next) => onUpdateSettings({ soundEnabled: next })}
                        label="Enable sounds for agent"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">Volume</p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Adjust completion chime volume.
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={settings.soundVolume}
                          onChange={(e) =>
                            onUpdateSettings({ soundVolume: Number(e.target.value) })
                          }
                          aria-label="Notification sound volume"
                          className="h-1.5 w-32 accent-[var(--q-accent)]"
                        />
                        <span className="w-10 text-right font-mono text-xs tabular-nums text-[var(--q-fg)]">
                          {settings.soundVolume}%
                        </span>
                        <button
                          type="button"
                          onClick={() => playCompletionChime(settings.soundVolume)}
                          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-2.5 text-xs font-medium text-[var(--q-fg)] hover:border-[var(--q-accent)]"
                        >
                          <Volume2 className="h-3.5 w-3.5 text-[var(--q-accent)]" aria-hidden="true" />
                          <span>Test</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* 6. MODELS & ORCHESTRATOR */}
            {activeSection === 'models' && (
              <div className="space-y-6">
                <section>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">
                      Orchestrator &amp; Active Model
                    </h3>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveSection('vault')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-2.5 py-1 text-xs font-medium text-[var(--q-fg)] transition-colors hover:border-[var(--q-accent)] hover:text-[var(--q-accent)]"
                      >
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>API Key Vault</span>
                      </button>
                      <button
                        type="button"
                        onClick={onRefreshModels}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[var(--q-accent)] hover:bg-[var(--q-accent-soft)]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Probe Endpoints</span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">Active Session Model</p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Choose from Forgecore (Pulsar9, Titanium, Tiers 1–5), Ollama Local, Ollama Cloud, or Fallback.
                        </p>
                      </div>
                      <select
                        aria-label="Active session model"
                        value={`${selectedModel.provider}:${selectedModel.id}`}
                        onChange={(e) => {
                          const [prov, ...rest] = e.target.value.split(':');
                          const id = rest.join(':');
                          const found = models.find((m) => m.provider === prov && m.id === id);
                          if (found) onSelectModel(found);
                        }}
                        className="min-h-[36px] max-w-[260px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 font-mono text-xs text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
                      >
                        {models.map((m) => (
                          <option key={`${m.provider}:${m.id}`} value={`${m.provider}:${m.id}`}>
                            {m.label} ({m.provider.replace('_', ' ')})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">Orchestrator Model</p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Plans work, makes architecture decisions, and reviews output.
                        </p>
                      </div>
                      <select
                        aria-label="Orchestrator model"
                        value={settings.orchestratorModelId}
                        onChange={(e) =>
                          onUpdateSettings({ orchestratorModelId: e.target.value })
                        }
                        className="min-h-[36px] max-w-[240px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 font-mono text-xs text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
                      >
                        {models
                          .filter((m) => m.supportsReasoning)
                          .map((m) => (
                            <option key={`orch:${m.provider}:${m.id}`} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">Executor Model</p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Carries out fast searches, edits, diffs, and verification steps.
                        </p>
                      </div>
                      <select
                        aria-label="Executor model"
                        value={settings.executorModelId}
                        onChange={(e) => onUpdateSettings({ executorModelId: e.target.value })}
                        className="min-h-[36px] max-w-[240px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 font-mono text-xs text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
                      >
                        {models.map((m) => (
                          <option key={`exec:${m.provider}:${m.id}`} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </section>

                <section>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">
                      Media Synthesis Engine (Quartz 10.21.0 Multi-Tier Stack)
                    </h3>
                    <span className="font-mono text-[11px] text-[var(--q-accent)]">
                      {mediaRuntimeStatus
                        ? `${mediaRuntimeStatus.liveMediaEngines} live engine${mediaRuntimeStatus.liveMediaEngines === 1 ? '' : 's'}`
                        : 'Probing…'}
                    </span>
                  </div>

                  <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[var(--q-fg)]">
                          Image &amp; Video Model Profile
                        </p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          {findMediaModelProfile(settings.mediaSettings.profileId).tierLabel} ·{' '}
                          {findMediaModelProfile(settings.mediaSettings.profileId).quantization}
                        </p>
                      </div>
                      <select
                        aria-label="Media model profile"
                        value={settings.mediaSettings.profileId}
                        onChange={(e) => {
                          const nextProfile = findMediaModelProfile(e.target.value);
                          onUpdateSettings({
                            mediaSettings: {
                              ...settings.mediaSettings,
                              profileId: nextProfile.id as MediaModelProfileId,
                              steps: nextProfile.defaultSteps,
                              cfgScale: nextProfile.defaultCfgScale,
                            },
                          });
                        }}
                        className="min-h-[36px] max-w-[260px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 font-mono text-xs text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
                      >
                        <optgroup label="Default Local Tier (12–16 GB VRAM / C++)">
                          {MEDIA_MODEL_PROFILES.filter((p) => p.tier === 'local_12_16gb').map(
                            (p) => (
                              <option key={p.id} value={p.id}>
                                {p.label} ({p.quantization})
                              </option>
                            )
                          )}
                        </optgroup>
                        <optgroup label="Workstation & Motion Tier (24–48+ GB VRAM)">
                          {MEDIA_MODEL_PROFILES.filter(
                            (p) => p.tier === 'workstation_24_48gb'
                          ).map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label} ({p.quantization})
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[var(--q-fg)]">
                          Synthesis Runtime Tier
                        </p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Cloud Mesh, local sd-server (stable-diffusion.cpp), TensorRT, ONNX, or hosted Neural Scene failover.
                        </p>
                      </div>
                      <select
                        aria-label="Synthesis runtime tier"
                        value={settings.mediaSettings.runtime}
                        onChange={(e) =>
                          onUpdateSettings({
                            mediaSettings: {
                              ...settings.mediaSettings,
                              runtime: e.target.value as MediaRuntimeId,
                            },
                          })
                        }
                        className="min-h-[36px] max-w-[260px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 font-mono text-xs text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
                      >
                        {MEDIA_RUNTIME_OPTIONS.map((rt) => (
                          <option key={rt.id} value={rt.id}>
                            {rt.shortLabel} — {rt.id === 'auto' ? 'Recommended' : rt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
                      <div>
                        <label
                          htmlFor="forgex-media-aspect"
                          className="block text-[11px] font-medium text-[var(--q-fg-subtle)]"
                        >
                          Default Ratio
                        </label>
                        <select
                          id="forgex-media-aspect"
                          value={settings.mediaSettings.aspectRatio}
                          onChange={(e) =>
                            onUpdateSettings({
                              mediaSettings: {
                                ...settings.mediaSettings,
                                aspectRatio: e.target.value as MediaAspectRatio,
                              },
                            })
                          }
                          className="mt-1 min-h-[34px] w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2 font-mono text-xs text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
                        >
                          <option value="16:9">16:9 (1280×720)</option>
                          <option value="1:1">1:1 (1024×1024)</option>
                          <option value="9:16">9:16 (720×1280)</option>
                          <option value="4:3">4:3 (1152×864)</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="forgex-media-steps"
                          className="block text-[11px] font-medium text-[var(--q-fg-subtle)]"
                        >
                          Steps (4–50)
                        </label>
                        <input
                          id="forgex-media-steps"
                          type="number"
                          min={4}
                          max={50}
                          value={settings.mediaSettings.steps}
                          onChange={(e) =>
                            onUpdateSettings({
                              mediaSettings: {
                                ...settings.mediaSettings,
                                steps: Math.max(4, Math.min(50, Number(e.target.value) || 24)),
                              },
                            })
                          }
                          className="mt-1 min-h-[34px] w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2 font-mono text-xs text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="forgex-media-cfg"
                          className="block text-[11px] font-medium text-[var(--q-fg-subtle)]"
                        >
                          CFG Scale
                        </label>
                        <input
                          id="forgex-media-cfg"
                          type="number"
                          step={0.5}
                          min={1}
                          max={20}
                          value={settings.mediaSettings.cfgScale}
                          onChange={(e) =>
                            onUpdateSettings({
                              mediaSettings: {
                                ...settings.mediaSettings,
                                cfgScale: Math.max(1, Math.min(20, Number(e.target.value) || 6.5)),
                              },
                            })
                          }
                          className="mt-1 min-h-[34px] w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2 font-mono text-xs text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="forgex-media-seed"
                          className="block text-[11px] font-medium text-[var(--q-fg-subtle)]"
                        >
                          Seed (0 = rand)
                        </label>
                        <input
                          id="forgex-media-seed"
                          type="number"
                          min={0}
                          value={settings.mediaSettings.seed}
                          onChange={(e) =>
                            onUpdateSettings({
                              mediaSettings: {
                                ...settings.mediaSettings,
                                seed: Math.max(0, Math.round(Number(e.target.value) || 0)),
                              },
                            })
                          }
                          className="mt-1 min-h-[34px] w-full rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2 font-mono text-xs text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-4 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">
                          Strict runtime enforcement
                        </p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          When ON, fail with an explicit HTTP 503 ($0.0000) instead of failing over if your selected GPU runtime is offline.
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={settings.mediaSettings.strictRuntime}
                        onChange={(next) =>
                          onUpdateSettings({
                            mediaSettings: {
                              ...settings.mediaSettings,
                              strictRuntime: next,
                            },
                          })
                        }
                        label="Strict media runtime enforcement"
                      />
                    </div>

                    {mediaRuntimeStatus && mediaRuntimeStatus.runtimes.length > 0 && (
                      <dl className="space-y-1.5 p-4 text-xs">
                        {mediaRuntimeStatus.runtimes.map((rt) => (
                          <div key={rt.id} className="flex items-center justify-between gap-2">
                            <dt className="truncate text-[var(--q-fg-subtle)]">{rt.label}</dt>
                            <dd
                              className={`shrink-0 font-mono ${
                                rt.reachable ? 'text-emerald-400' : 'text-[var(--q-fg-subtle)]'
                              }`}
                            >
                              {rt.reachable ? 'Online' : 'Offline'} · {rt.endpoint}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                </section>

                <section>
                  <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">
                    Usage &amp; Quota Status
                  </h3>
                  <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
                    <div className="flex items-center justify-between gap-4 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">
                          Session Allowance Remaining
                        </p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Spent {formatMicroUsd(spentMicro)} of {formatMicroUsd(budgetMicro)} · Zero-charge protection active on errors &amp; cancellations.
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-sm font-semibold tabular-nums text-[var(--q-fg)]">
                          {remainingPct}%
                        </span>
                        <QuotaRing percent={remainingPct} />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-4 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">
                          Local Ollama &amp; Built-in Fallback
                        </p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Unlimited local generation and fallback drafting at $0.0000.
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-sm font-semibold tabular-nums text-emerald-400">
                          100%
                        </span>
                        <QuotaRing percent={100} />
                      </div>
                    </div>
                  </div>
                </section>

                <section>
                  <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">
                    Endpoints, Namespace &amp; Optional Server Keys
                  </h3>
                  <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">
                          Ollama Account Namespace (optional)
                        </p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Optional handle prefix for Ollama Cloud library models.
                        </p>
                      </div>
                      <input
                        type="text"
                        value={settings.ollamaNamespace}
                        onChange={(e) =>
                          onUpdateSettings({ ollamaNamespace: e.target.value })
                        }
                        placeholder="e.g. threadforge"
                        className="min-h-[36px] w-48 rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-3 font-mono text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:border-[var(--q-accent)] focus:outline-none"
                      />
                    </div>

                    <dl className="space-y-2 p-4 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-[var(--q-fg-subtle)]">Forgecore Endpoint</dt>
                        <dd className="font-mono text-[var(--q-fg)]">
                          {providerStatus?.forgecoreUrl ?? 'http://127.0.0.1:4173'} ·{' '}
                          {providerStatus?.forgecoreReachable ? 'Online' : 'Adapter'}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-[var(--q-fg-subtle)]">Ollama Local</dt>
                        <dd className="font-mono text-[var(--q-fg)]">
                          {providerStatus?.ollamaLocalUrl ?? 'http://localhost:11434'} ·{' '}
                          {providerStatus?.ollamaLocalReachable
                            ? `${providerStatus.ollamaLocalModels.length} tags`
                            : 'Offline'}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-[var(--q-fg-subtle)]">OLLAMA_API_KEY (server env)</dt>
                        <dd className="font-mono text-[var(--q-fg)]">
                          {providerStatus?.ollamaCloudConfigured ? 'Configured' : 'Optional'}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-[var(--q-fg-subtle)]">GEMINI_API_KEY (server env)</dt>
                        <dd className="font-mono text-[var(--q-fg)]">
                          {health?.geminiConfigured ? 'Configured' : 'Optional'}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-[var(--q-fg-subtle)]">
                    API credentials are kept strictly on the server via environment variables rather than browser storage. When unset, FORGEX routes seamlessly to Local Ollama or Built-in Fallback at $0.0000.
                  </p>
                </section>
              </div>
            )}

            {/* 7. BROWSER */}
            {activeSection === 'browser' && (
              <div className="space-y-6">
                <section>
                  <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">
                    Built-in Preview &amp; Links
                  </h3>
                  <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">Open links in</p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Choose how grounded web citations open when clicked.
                        </p>
                      </div>
                      <div className="inline-flex rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] p-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ openLinksIn: 'external' })}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            settings.openLinksIn === 'external'
                              ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                              : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                          }`}
                        >
                          External Browser
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ openLinksIn: 'builtin_preview' })}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            settings.openLinksIn === 'builtin_preview'
                              ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                              : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                          }`}
                        >
                          Built-in Preview
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">
                          Download &amp; export behavior
                        </p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          Default format used when exporting from the coding workspace.
                        </p>
                      </div>
                      <div className="inline-flex rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] p-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ downloadBehavior: 'json_bundle' })}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            settings.downloadBehavior === 'json_bundle'
                              ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                              : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                          }`}
                        >
                          JSON Bundle
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ downloadBehavior: 'active_file' })}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            settings.downloadBehavior === 'active_file'
                              ? 'bg-[var(--q-muted)] text-[var(--q-fg)]'
                              : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                          }`}
                        >
                          Active File
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--q-fg)]">Browsing history</p>
                        <p className="text-xs text-[var(--q-fg-subtle)]">
                          {browsingHistory.length === 0
                            ? 'No visited links recorded in this browser.'
                            : `${browsingHistory.length} visited link${browsingHistory.length === 1 ? '' : 's'} stored locally.`}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={browsingHistory.length === 0}
                        onClick={onClearBrowsingHistory}
                        className="min-h-[34px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-medium text-[var(--q-fg)] hover:border-[var(--q-accent)] disabled:opacity-45"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                </section>

                <section>
                  <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">
                    Browser Actuation Rules
                  </h3>
                  <div className="mt-2.5 rounded-xl border border-[var(--q-border)] bg-[var(--q-card)] p-4">
                    <p className="text-xs text-[var(--q-fg-subtle)]">
                      Configure allowed and denied hostnames for built-in previews and citations.
                    </p>

                    <form onSubmit={handleAddRule} className="mt-3 flex flex-wrap gap-2">
                      <select
                        aria-label="Rule action"
                        value={newRuleAction}
                        onChange={(e) => setNewRuleAction(e.target.value as 'allow' | 'deny')}
                        className="min-h-[36px] rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-2.5 text-xs font-medium text-[var(--q-fg)]"
                      >
                        <option value="allow">Allow</option>
                        <option value="deny">Deny</option>
                      </select>
                      <input
                        type="text"
                        value={newRulePattern}
                        onChange={(e) => setNewRulePattern(e.target.value)}
                        placeholder="e.g. docs.example.com"
                        className="min-h-[36px] min-w-[160px] flex-1 rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-3 font-mono text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:border-[var(--q-accent)] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!newRulePattern.trim()}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[var(--q-accent)] px-3 text-xs font-semibold text-[var(--q-accent-fg)] disabled:opacity-45"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add</span>
                      </button>
                    </form>

                    <ul className="mt-3 divide-y divide-[var(--q-border-subtle)]">
                      {settings.browserActuationRules.map((rule) => (
                        <li
                          key={rule.id}
                          className="flex items-center justify-between gap-2 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-mono text-[11px] font-semibold uppercase ${
                                rule.action === 'allow' ? 'text-emerald-400' : 'text-red-400'
                              }`}
                            >
                              {rule.action}
                            </span>
                            <span className="font-mono text-[var(--q-fg)]">{rule.pattern}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveRule(rule.id)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--q-fg-subtle)] hover:bg-[var(--q-muted)] hover:text-red-400"
                            aria-label={`Remove rule ${rule.pattern}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              </div>
            )}

            {/* 8. PLUGINS & CONNECTORS */}
            {activeSection === 'plugins' && (
              <PluginsPanel settings={settings} onUpdateSettings={onUpdateSettings} />
            )}

            {/* 9. DESKTOP APP & LOCAL MCP EXTENSIONS */}
            {activeSection === 'desktop' && (
              <DesktopExtensionsPanel settings={settings} onUpdateSettings={onUpdateSettings} />
            )}

            {/* 10. CAPABILITIES & VOICE */}
            {activeSection === 'capabilities' && (
              <CapabilitiesPanel settings={settings} onUpdateSettings={onUpdateSettings} />
            )}

            {/* 11. PERSONALIZATION & MEMORY */}
            {activeSection === 'personalization' && (
              <PersonalizationPanel settings={settings} onUpdateSettings={onUpdateSettings} />
            )}

            {/* 12. ACCOUNT, PROFILE & SESSIONS */}
            {activeSection === 'account' && (
              <ProfileAccountPanel
                settings={settings}
                health={health}
                authSession={authSession}
                license={license}
                onUpdateSettings={onUpdateSettings}
                onResetSettings={onResetSettings}
                onExportWorkspace={onExportWorkspace}
                onClearAllLocalData={onClearAllLocalData}
                onResetProjects={onResetProjects}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
