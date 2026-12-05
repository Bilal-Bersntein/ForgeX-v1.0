import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BUILTIN_MODEL_CATALOG,
  FORGECORE_MODELS,
  OLLAMA_LOCAL_DEFAULTS,
  findCatalogModel,
} from '../config/models';
import { INITIAL_WORKSPACE_PROJECTS } from '../config/projects';
import {
  DEFAULT_QUARTZ_SETTINGS,
  FONT_FAMILY_OPTIONS,
  playCompletionChime,
  triggerAgentNotification,
} from '../config/settings';
import { QUARTZ_MODE_ORDER } from '../modes/modeDefinitions';
import { streamLocalFallback } from '../services/fallbackResponder';
import {
  fetchAuthSession,
  fetchBackendHealth,
  fetchLicenseContract,
  fetchMediaRuntimeStatus,
  fetchProviderCatalog,
  generateMediaAsset,
  QuartzClientError,
  runGroundedSearch,
  runMediaImagineSpec,
  streamCloudResponse,
} from '../services/quartzApiClient';
import { detectMediaIntent, type MediaIntentDetection } from '../utils/mediaIntent';
import type {
  AuthSessionContract,
  BackendHealth,
  BrowsingHistoryItem,
  ChatMessage,
  ConnectorRoute,
  DeterministicReport,
  ExecutionEngine,
  ExecutionEnvironment,
  GeneratedMediaArtifact,
  LicenseContract,
  MediaAssetSpec,
  MediaGenerationSettings,
  MediaRuntimeStatusResponse,
  ModelCatalogEntry,
  PromptAttachment,
  ProviderId,
  ProviderStatusSummary,
  QuartzError,
  QuartzModeId,
  QuartzSettings,
  ReasoningDepth,
  RequestLifecycle,
  SimulatedFaultMode,
  WorkspaceFile,
  WorkspaceProject,
} from '../types/quartz';

const THREADS_STORAGE_KEY = 'threadforge_quartz_android_threads_v1';
const PROJECTS_STORAGE_KEY = 'threadforge_quartz_projects_v1';
const MODEL_PREFS_STORAGE_KEY = 'threadforge_quartz_model_prefs_v1';
const SETTINGS_STORAGE_KEY = 'threadforge_quartz_settings_v1';
const HISTORY_STORAGE_KEY = 'threadforge_quartz_browsing_history_v1';

type MessagesByMode = Record<QuartzModeId, ChatMessage[]>;
type DraftsByMode = Record<QuartzModeId, string>;
type TurnActionKind = 'stream' | 'search' | 'imagine' | 'media_generate';

function createEmptyThreads(): MessagesByMode {
  return {
    chat: [],
    code: [],
    media: [],
    apps: [],
    games: [],
  };
}

function createEmptyDrafts(): DraftsByMode {
  return {
    chat: '',
    code: '',
    media: '',
    apps: '',
    games: '',
  };
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function inferLanguageFromPath(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  switch (ext) {
    case 'ts':
    case 'tsx':
      return 'ts';
    case 'js':
    case 'jsx':
    case 'mjs':
      return 'js';
    case 'kt':
    case 'kts':
      return 'kotlin';
    case 'rs':
      return 'rust';
    case 'py':
      return 'python';
    case 'sql':
      return 'sql';
    case 'json':
      return 'json';
    case 'css':
      return 'css';
    case 'html':
      return 'html';
    case 'md':
      return 'markdown';
    default:
      return 'text';
  }
}

function loadStoredThreads(): MessagesByMode {
  const empty = createEmptyThreads();
  if (typeof window === 'undefined') return empty;

  try {
    const raw = window.localStorage.getItem(THREADS_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<MessagesByMode>;
    for (const modeId of QUARTZ_MODE_ORDER) {
      const list = parsed[modeId];
      if (Array.isArray(list)) {
        empty[modeId] = list
          .filter(
            (m): m is ChatMessage =>
              Boolean(m) &&
              typeof m.id === 'string' &&
              typeof m.content === 'string' &&
              (m.role === 'user' || m.role === 'assistant')
          )
          .map((m) => ({
            ...m,
            status: m.status === 'streaming' ? 'aborted' : m.status,
          }));
      }
    }
  } catch {
    return empty;
  }
  return empty;
}

function loadStoredProjects(): WorkspaceProject[] {
  if (typeof window === 'undefined') return INITIAL_WORKSPACE_PROJECTS;
  try {
    const raw = window.localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return INITIAL_WORKSPACE_PROJECTS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const valid = parsed.filter(
        (p): p is WorkspaceProject =>
          Boolean(p) &&
          typeof p.id === 'string' &&
          typeof p.name === 'string' &&
          Array.isArray(p.files) &&
          p.files.length > 0
      );
      if (valid.length > 0) return valid;
    }
  } catch {
    return INITIAL_WORKSPACE_PROJECTS;
  }
  return INITIAL_WORKSPACE_PROJECTS;
}

interface StoredModelPrefs {
  provider: ProviderId;
  modelId: string;
  reasoningDepth: ReasoningDepth;
  activeProjectId: string;
}

function envForProvider(provider: ProviderId): ExecutionEnvironment {
  if (provider === 'local_fallback') return 'offline';
  if (provider === 'ollama_local') return 'local';
  return 'remote';
}

function loadModelPrefs(): StoredModelPrefs {
  const fallback: StoredModelPrefs = {
    provider: 'forgecore',
    modelId: FORGECORE_MODELS[0].id,
    reasoningDepth: 'balanced',
    activeProjectId: INITIAL_WORKSPACE_PROJECTS[0].id,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(MODEL_PREFS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredModelPrefs>;
    const provider: ProviderId =
      parsed.provider === 'forgecore' ||
      parsed.provider === 'ollama_local' ||
      parsed.provider === 'ollama_cloud' ||
      parsed.provider === 'gemini' ||
      parsed.provider === 'local_fallback'
        ? parsed.provider
        : fallback.provider;
    const modelId =
      typeof parsed.modelId === 'string' && parsed.modelId.trim()
        ? parsed.modelId.trim()
        : fallback.modelId;
    const reasoningDepth: ReasoningDepth =
      parsed.reasoningDepth === 'fast' ||
      parsed.reasoningDepth === 'balanced' ||
      parsed.reasoningDepth === 'deep'
        ? parsed.reasoningDepth
        : fallback.reasoningDepth;
    const activeProjectId =
      typeof parsed.activeProjectId === 'string' && parsed.activeProjectId.trim()
        ? parsed.activeProjectId.trim()
        : fallback.activeProjectId;
    return { provider, modelId, reasoningDepth, activeProjectId };
  } catch {
    return fallback;
  }
}

function loadStoredSettings(): QuartzSettings {
  if (typeof window === 'undefined') return DEFAULT_QUARTZ_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_QUARTZ_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<QuartzSettings>;
    return {
      ...DEFAULT_QUARTZ_SETTINGS,
      ...parsed,
      disabledShortcutIds: Array.isArray(parsed.disabledShortcutIds)
        ? parsed.disabledShortcutIds.filter((v): v is string => typeof v === 'string')
        : DEFAULT_QUARTZ_SETTINGS.disabledShortcutIds,
      browserActuationRules:
        Array.isArray(parsed.browserActuationRules) && parsed.browserActuationRules.length > 0
          ? parsed.browserActuationRules
          : DEFAULT_QUARTZ_SETTINGS.browserActuationRules,
      plugins:
        Array.isArray(parsed.plugins) && parsed.plugins.length > 0
          ? parsed.plugins.map((p) =>
              p.id === 'quartz-browser' && p.name === 'Quartz in Browser'
                ? { ...p, name: 'FORGEX in Browser', vendor: 'Threadforge Inc.' }
                : p
            )
          : DEFAULT_QUARTZ_SETTINGS.plugins,
      trustedFolders: Array.isArray(parsed.trustedFolders)
        ? parsed.trustedFolders.filter((v): v is string => typeof v === 'string')
        : DEFAULT_QUARTZ_SETTINGS.trustedFolders,
      installedExtensions: Array.isArray(parsed.installedExtensions)
        ? parsed.installedExtensions
        : DEFAULT_QUARTZ_SETTINGS.installedExtensions,
      mcpServers:
        Array.isArray(parsed.mcpServers) && parsed.mcpServers.length > 0
          ? parsed.mcpServers
          : DEFAULT_QUARTZ_SETTINGS.mcpServers,
      designSystem:
        parsed.designSystem && typeof parsed.designSystem === 'object'
          ? { ...DEFAULT_QUARTZ_SETTINGS.designSystem, ...parsed.designSystem }
          : DEFAULT_QUARTZ_SETTINGS.designSystem,
      mediaSettings:
        parsed.mediaSettings && typeof parsed.mediaSettings === 'object'
          ? { ...DEFAULT_QUARTZ_SETTINGS.mediaSettings, ...parsed.mediaSettings }
          : DEFAULT_QUARTZ_SETTINGS.mediaSettings,
      deniedApps: Array.isArray(parsed.deniedApps)
        ? parsed.deniedApps.filter((v): v is string => typeof v === 'string')
        : DEFAULT_QUARTZ_SETTINGS.deniedApps,
      memoryItems: Array.isArray(parsed.memoryItems)
        ? parsed.memoryItems
        : DEFAULT_QUARTZ_SETTINGS.memoryItems,
      activeSessions:
        Array.isArray(parsed.activeSessions) && parsed.activeSessions.length > 0
          ? parsed.activeSessions
          : DEFAULT_QUARTZ_SETTINGS.activeSessions,
    };
  } catch {
    return DEFAULT_QUARTZ_SETTINGS;
  }
}

function loadBrowsingHistory(): BrowsingHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
  } catch {
    return [];
  }
}

export function useQuartzStore() {
  const initialPrefs = useRef<StoredModelPrefs>(loadModelPrefs()).current;
  const initialProjects = useRef<WorkspaceProject[]>(loadStoredProjects()).current;

  const [activeMode, setActiveMode] = useState<QuartzModeId>('chat');
  const [messagesByMode, setMessagesByMode] = useState<MessagesByMode>(loadStoredThreads);
  const [draftsByMode, setDraftsByMode] = useState<DraftsByMode>(createEmptyDrafts);
  const [lifecycle, setLifecycle] = useState<RequestLifecycle>('idle');
  const [activeError, setActiveError] = useState<QuartzError | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<ProviderId>(initialPrefs.provider);
  const [selectedModelId, setSelectedModelId] = useState<string>(initialPrefs.modelId);
  const [reasoningDepth, setReasoningDepth] = useState<ReasoningDepth>(initialPrefs.reasoningDepth);
  const [executionEnv, setExecutionEnv] = useState<ExecutionEnvironment>(() =>
    envForProvider(initialPrefs.provider)
  );
  const [connectorRoute, setConnectorRouteState] = useState<ConnectorRoute>(
    initialPrefs.provider === 'local_fallback' ? 'local_fallback' : 'cloud_api'
  );
  const [modelCatalog, setModelCatalog] = useState<ModelCatalogEntry[]>(BUILTIN_MODEL_CATALOG);
  const [providerStatus, setProviderStatus] = useState<ProviderStatusSummary | null>(null);
  const [mediaRuntimeStatus, setMediaRuntimeStatus] =
    useState<MediaRuntimeStatusResponse | null>(null);
  const [simulateFault, setSimulateFault] = useState<SimulatedFaultMode>('none');
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [authSession, setAuthSession] = useState<AuthSessionContract | null>(null);
  const [license, setLicense] = useState<LicenseContract | null>(null);

  // Scoped Projects, Coding Session Workspace & Prompt Attachments
  const [projects, setProjects] = useState<WorkspaceProject[]>(initialProjects);
  const [activeProjectId, setActiveProjectId] = useState<string>(() => {
    const found = initialProjects.find((p) => p.id === initialPrefs.activeProjectId);
    return found ? found.id : initialProjects[0].id;
  });
  const [activeFileId, setActiveFileId] = useState<string>(
    () =>
      (initialProjects.find((p) => p.id === initialPrefs.activeProjectId) ?? initialProjects[0])
        ?.files[0]?.id ?? ''
  );
  const [includeActiveFileContext, setIncludeActiveFileContext] = useState(true);
  const [attachments, setAttachments] = useState<PromptAttachment[]>([]);
  const [lastUndoSnapshot, setLastUndoSnapshot] = useState<{
    fileId: string;
    path: string;
    previousContent: string;
  } | null>(null);
  const [degradedBanner, setDegradedBanner] = useState<string | null>(null);
  const [settings, setSettings] = useState<QuartzSettings>(loadStoredSettings);
  const [queuedPrompts, setQueuedPrompts] = useState<string[]>([]);
  const [browsingHistory, setBrowsingHistory] =
    useState<BrowsingHistoryItem[]>(loadBrowsingHistory);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const streamingMessageIdRef = useRef<string | null>(null);
  const messagesByModeRef = useRef<MessagesByMode>(messagesByMode);
  const settingsRef = useRef<QuartzSettings>(settings);
  const lastActionKindRef = useRef<TurnActionKind>('stream');
  const inFlightLockRef = useRef(false);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota issues
    }
  }, [settings]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(browsingHistory));
    } catch {
      // Ignore storage quota issues
    }
  }, [browsingHistory]);

  // Apply Appearance settings (Light/Dark/System, Dark Preset, Contrast, Font Family, Font Size, Zoom)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const root = document.documentElement;
    const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

    const applyTheme = () => {
      const resolvedDark =
        settings.theme === 'dark' || (settings.theme === 'system' && (media?.matches ?? true));
      root.dataset.theme = resolvedDark ? 'dark' : 'light';
      root.dataset.preset = settings.darkPreset;
      root.dataset.contrast = settings.contrast;
      root.classList.toggle('dark', resolvedDark);
      const fontMeta =
        FONT_FAMILY_OPTIONS.find((f) => f.id === settings.fontFamily) ?? FONT_FAMILY_OPTIONS[0];
      root.style.setProperty('--q-font-sans', fontMeta.stack);
      const scaledPx = Math.round((settings.fontSizePx * settings.uiZoom) / 100);
      root.style.setProperty('--q-font-size', `${Math.max(11, Math.min(20, scaledPx))}px`);
    };

    applyTheme();
    if (settings.theme === 'system' && media) {
      media.addEventListener('change', applyTheme);
      return () => media.removeEventListener('change', applyTheme);
    }
    return undefined;
  }, [
    settings.theme,
    settings.darkPreset,
    settings.contrast,
    settings.fontFamily,
    settings.fontSizePx,
    settings.uiZoom,
  ]);

  // Honor Prevent Sleep via browser Screen Wake Lock API when supported
  useEffect(() => {
    if (typeof navigator === 'undefined' || !settings.preventSleep) {
      setWakeLockActive(false);
      return undefined;
    }
    let released = false;
    let sentinel: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock) {
      nav.wakeLock
        .request('screen')
        .then((lock) => {
          if (released) {
            void lock.release().catch(() => {});
          } else {
            sentinel = lock;
            setWakeLockActive(true);
          }
        })
        .catch(() => {
          setWakeLockActive(false);
        });
    }
    return () => {
      released = true;
      setWakeLockActive(false);
      if (sentinel) {
        void sentinel.release().catch(() => {});
      }
    };
  }, [settings.preventSleep]);

  useEffect(() => {
    messagesByModeRef.current = messagesByMode;
  }, [messagesByMode]);

  const activeProject =
    projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const workspaceFiles = activeProject.files;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        MODEL_PREFS_STORAGE_KEY,
        JSON.stringify({
          provider: selectedProvider,
          modelId: selectedModelId,
          reasoningDepth,
          activeProjectId,
        })
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [selectedProvider, selectedModelId, reasoningDepth, activeProjectId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(THREADS_STORAGE_KEY, JSON.stringify(messagesByMode));
    } catch {
      // Ignore storage quota issues
    }
  }, [messagesByMode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
    } catch {
      // Ignore storage quota issues
    }
  }, [projects]);

  const refreshContracts = useCallback(async () => {
    const [nextHealth, nextCatalog, nextAuth, nextLicense, nextMediaStatus] = await Promise.all([
      fetchBackendHealth(),
      fetchProviderCatalog(),
      fetchAuthSession(),
      fetchLicenseContract(),
      fetchMediaRuntimeStatus(),
    ]);
    setHealth(nextHealth);
    setModelCatalog(nextCatalog.models);
    setProviderStatus(nextCatalog.providers);
    if (nextAuth) setAuthSession(nextAuth);
    if (nextLicense) setLicense(nextLicense);
    if (nextMediaStatus) setMediaRuntimeStatus(nextMediaStatus);
    if (nextHealth.ok && nextHealth.geminiConfigured) {
      setDegradedBanner(null);
    }
  }, []);

  useEffect(() => {
    void refreshContracts();
  }, [refreshContracts]);

  const selectModel = useCallback((entry: ModelCatalogEntry) => {
    setSelectedProvider(entry.provider);
    setSelectedModelId(entry.id);
    setExecutionEnv(envForProvider(entry.provider));
    setConnectorRouteState(entry.provider === 'local_fallback' ? 'local_fallback' : 'cloud_api');
    setDegradedBanner(null);
  }, []);

  const addCustomModel = useCallback((entry: ModelCatalogEntry) => {
    setModelCatalog((prev) => {
      const filtered = prev.filter(
        (m) => !(m.provider === entry.provider && m.id === entry.id)
      );
      return [entry, ...filtered];
    });
  }, []);

  const selectExecutionEnv = useCallback(
    (env: ExecutionEnvironment) => {
      setExecutionEnv(env);
      setDegradedBanner(null);
      if (env === 'offline') {
        setConnectorRouteState('local_fallback');
        setSelectedProvider('local_fallback');
        setSelectedModelId('quartz-local-fallback');
        return;
      }
      setConnectorRouteState('cloud_api');
      if (env === 'local') {
        const localModel =
          modelCatalog.find((m) => m.provider === 'ollama_local' && m.discovered) ??
          modelCatalog.find((m) => m.provider === 'ollama_local') ??
          OLLAMA_LOCAL_DEFAULTS[0];
        setSelectedProvider('ollama_local');
        setSelectedModelId(localModel.id);
      } else {
        // Remote / Hosted Cloud
        if (selectedProvider === 'local_fallback' || selectedProvider === 'ollama_local') {
          setSelectedProvider('forgecore');
          setSelectedModelId(FORGECORE_MODELS[0].id);
        }
      }
    },
    [modelCatalog, selectedProvider]
  );

  const setConnectorRoute = useCallback(
    (route: ConnectorRoute) => {
      selectExecutionEnv(route === 'local_fallback' ? 'offline' : 'remote');
    },
    [selectExecutionEnv]
  );

  const selectProject = useCallback(
    (projectId: string) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      setActiveProjectId(target.id);
      setActiveFileId(target.files[0]?.id ?? '');
      setLastUndoSnapshot(null);
    },
    [projects]
  );

  const createProject = useCallback((rawName: string, description = 'Custom workspace scope') => {
    const trimmed = rawName.trim().replace(/^\/+/, '');
    if (!trimmed) return null;
    const normalizedName = trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
    const starterFile: WorkspaceFile = {
      id: createId('file'),
      path: 'src/index.ts',
      language: 'ts',
      content: `// ${normalizedName} starter module\nexport const projectName = ${JSON.stringify(normalizedName)};\n`,
      updatedAt: Date.now(),
    };
    const nextProject: WorkspaceProject = {
      id: createId('proj'),
      name: normalizedName,
      description,
      files: [starterFile],
    };
    setProjects((prev) => [...prev, nextProject]);
    setActiveProjectId(nextProject.id);
    setActiveFileId(starterFile.id);
    setLastUndoSnapshot(null);
    return nextProject;
  }, []);

  const updateActiveProjectFiles = useCallback(
    (updater: (files: WorkspaceFile[]) => WorkspaceFile[]) => {
      setProjects((prev) =>
        prev.map((proj) =>
          proj.id === activeProject.id ? { ...proj, files: updater(proj.files) } : proj
        )
      );
    },
    [activeProject.id]
  );

  const updateSettings = useCallback((patch: Partial<QuartzSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_QUARTZ_SETTINGS);
  }, []);

  const recordVisitedLink = useCallback((url: string, title: string) => {
    setBrowsingHistory((prev) => [
      { id: createId('hist'), url, title: title || url, visitedAt: Date.now() },
      ...prev.filter((item) => item.url !== url).slice(0, 39),
    ]);
  }, []);

  const clearBrowsingHistory = useCallback(() => {
    setBrowsingHistory([]);
  }, []);

  const clearAllLocalData = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    inFlightLockRef.current = false;
    setMessagesByMode(createEmptyThreads());
    setDraftsByMode(createEmptyDrafts());
    setQueuedPrompts([]);
    setBrowsingHistory([]);
    setAttachments([]);
    setActiveError(null);
    setDegradedBanner(null);
    setLifecycle('idle');
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(THREADS_STORAGE_KEY);
        window.localStorage.removeItem(HISTORY_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const resetProjectsToDefaults = useCallback(() => {
    setProjects(INITIAL_WORKSPACE_PROJECTS);
    setActiveProjectId(INITIAL_WORKSPACE_PROJECTS[0].id);
    setActiveFileId(INITIAL_WORKSPACE_PROJECTS[0].files[0]?.id ?? '');
    setLastUndoSnapshot(null);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(PROJECTS_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const exportWorkspaceBundle = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (settingsRef.current.downloadBehavior === 'active_file' && workspaceFiles.length > 0) {
      const target = workspaceFiles.find((f) => f.id === activeFileId) ?? workspaceFiles[0];
      if (target) {
        const blob = new Blob([target.content], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = target.path.split('/').pop() || 'file.txt';
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        return;
      }
    }
    const bundle = {
      app: 'FORGEX v1.0 (Threadforge Inc.)',
      version: health?.version ?? '1.0.0',
      exportedAt: new Date().toISOString(),
      project: activeProject.name,
      executionEnv,
      activeMode,
      model: {
        provider: selectedProvider,
        modelId: selectedModelId,
        reasoningDepth,
      },
      files: workspaceFiles.map((f) => ({
        path: f.path,
        language: f.language,
        content: f.content,
      })),
      threadMessages: messagesByMode[activeMode].map((m) => ({
        role: m.role,
        content: m.content,
        modelLabel: m.modelLabel,
        createdAt: m.createdAt,
      })),
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeProj = activeProject.name.replace(/[^a-zA-Z0-9_-]/g, '') || 'workspace';
    link.download = `forgex-${safeProj}-${activeMode}-${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, [
    activeFileId,
    activeMode,
    activeProject.name,
    executionEnv,
    health?.version,
    messagesByMode,
    reasoningDepth,
    selectedModelId,
    selectedProvider,
    workspaceFiles,
  ]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const stopStreaming = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    inFlightLockRef.current = false;
  }, []);

  const selectMode = useCallback(
    (modeId: QuartzModeId) => {
      if (modeId === activeMode) return;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      inFlightLockRef.current = false;
      setActiveMode(modeId);
      setLifecycle('idle');
      setActiveError(null);
    },
    [activeMode]
  );

  const setDraft = useCallback(
    (value: string) => {
      setDraftsByMode((prev) => ({
        ...prev,
        [activeMode]: value,
      }));
    },
    [activeMode]
  );

  // Workspace File Operations (scoped to activeProject)
  const activeFile =
    workspaceFiles.find((f) => f.id === activeFileId) ?? workspaceFiles[0] ?? null;

  const createWorkspaceFile = useCallback(
    (rawPath: string, initialContent = '') => {
      const cleanPath = rawPath.trim().replace(/^\/+/, '');
      if (!cleanPath) return null;
      const existing = workspaceFiles.find((f) => f.path === cleanPath);
      if (existing) {
        setActiveFileId(existing.id);
        return existing;
      }
      const created: WorkspaceFile = {
        id: createId('file'),
        path: cleanPath,
        language: inferLanguageFromPath(cleanPath),
        content: initialContent,
        updatedAt: Date.now(),
      };
      updateActiveProjectFiles((prev) => [...prev, created]);
      setActiveFileId(created.id);
      return created;
    },
    [updateActiveProjectFiles, workspaceFiles]
  );

  const updateWorkspaceFileContent = useCallback(
    (fileId: string, nextContent: string) => {
      updateActiveProjectFiles((prev) =>
        prev.map((file) =>
          file.id === fileId
            ? { ...file, content: nextContent, updatedAt: Date.now() }
            : file
        )
      );
    },
    [updateActiveProjectFiles]
  );

  const deleteWorkspaceFile = useCallback(
    (fileId: string) => {
      updateActiveProjectFiles((prev) => {
        if (prev.length <= 1) return prev;
        const filtered = prev.filter((f) => f.id !== fileId);
        if (activeFileId === fileId && filtered[0]) {
          setActiveFileId(filtered[0].id);
        }
        return filtered;
      });
    },
    [activeFileId, updateActiveProjectFiles]
  );

  const applyCodeToWorkspace = useCallback(
    (code: string, suggestedPath?: string) => {
      const cleanSuggested = suggestedPath?.trim().replace(/^\/+/, '');
      if (cleanSuggested) {
        const matched = workspaceFiles.find((f) => f.path === cleanSuggested);
        if (matched) {
          setLastUndoSnapshot({
            fileId: matched.id,
            path: matched.path,
            previousContent: matched.content,
          });
          updateWorkspaceFileContent(matched.id, code);
          setActiveFileId(matched.id);
          return { path: matched.path, created: false };
        }
        const created = createWorkspaceFile(cleanSuggested, code);
        return { path: created?.path ?? cleanSuggested, created: true };
      }

      if (activeFile) {
        setLastUndoSnapshot({
          fileId: activeFile.id,
          path: activeFile.path,
          previousContent: activeFile.content,
        });
        updateWorkspaceFileContent(activeFile.id, code);
        return { path: activeFile.path, created: false };
      }

      const fallback = createWorkspaceFile('src/generatedSnippet.ts', code);
      return { path: fallback?.path ?? 'src/generatedSnippet.ts', created: true };
    },
    [activeFile, createWorkspaceFile, updateWorkspaceFileContent, workspaceFiles]
  );

  const undoLastApply = useCallback(() => {
    if (!lastUndoSnapshot) return;
    updateWorkspaceFileContent(lastUndoSnapshot.fileId, lastUndoSnapshot.previousContent);
    setActiveFileId(lastUndoSnapshot.fileId);
    setLastUndoSnapshot(null);
  }, [lastUndoSnapshot, updateWorkspaceFileContent]);

  // Prompt Attachments (Local files + Google Drive excerpts)
  const addAttachment = useCallback(
    (name: string, content: string, source: PromptAttachment['source']) => {
      const trimmedName = name.trim();
      if (!trimmedName || !content.trim()) return;
      setAttachments((prev) => [
        ...prev.filter((a) => a.name !== trimmedName).slice(-3),
        {
          id: createId('att'),
          name: trimmedName,
          source,
          content: content.slice(0, 8000),
        },
      ]);
    },
    []
  );

  const removeAttachment = useCallback((id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const buildContextPayload = useCallback(
    (modeId: QuartzModeId): Array<{ path: string; content: string }> => {
      const items: Array<{ path: string; content: string }> = [];
      if (modeId === 'code' && includeActiveFileContext && activeFile) {
        items.push({ path: activeFile.path, content: activeFile.content });
      }
      for (const att of attachments) {
        if (!items.some((i) => i.path === att.name)) {
          items.push({ path: att.name, content: att.content });
        }
      }
      return items;
    },
    [activeFile, attachments, includeActiveFileContext]
  );

  const runTurn = useCallback(
    async (options: {
      modeId: QuartzModeId;
      prompt: string;
      route: ConnectorRoute;
      actionKind?: TurnActionKind;
      appendUserMessage: boolean;
      faultOverride?: SimulatedFaultMode;
      aspectRatio?: MediaAssetSpec['aspectRatio'];
      mediaIntent?: MediaIntentDetection;
      mediaOverrides?: Partial<MediaGenerationSettings>;
      retryCount?: number;
    }) => {
      const {
        modeId,
        prompt,
        route,
        actionKind = 'stream',
        appendUserMessage,
        faultOverride,
        aspectRatio,
        mediaIntent,
        mediaOverrides,
        retryCount = 0,
      } = options;
      const trimmed = prompt.trim();
      if (!trimmed || inFlightLockRef.current) return;

      inFlightLockRef.current = true;
      lastActionKindRef.current = actionKind;

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const requestId = createId('req');
      const existingHistory = messagesByModeRef.current[modeId]
        .filter((m) => m.status !== 'error' && m.content.trim().length > 0 && !m.deterministicReport)
        .map((m) => ({ role: m.role, content: m.content }));
      const workspaceContext = buildContextPayload(modeId);
      const attachmentNames = workspaceContext.map((c) => c.path);

      if (appendUserMessage) {
        const userMessage: ChatMessage = {
          id: createId('msg_u'),
          role: 'user',
          content: trimmed,
          modeId,
          createdAt: Date.now(),
          status: 'complete',
          routeUsed: route,
          attachmentNames: attachmentNames.length > 0 ? attachmentNames : undefined,
        };
        setMessagesByMode((prev) => ({
          ...prev,
          [modeId]: [...prev[modeId], userMessage],
        }));
        if (attachments.length > 0) {
          setAttachments([]);
        }
      }

      setActiveError(null);
      setLifecycle('loading');

      const assistantId = createId('msg_a');
      streamingMessageIdRef.current = assistantId;
      let hasReceivedFirstToken = false;
      const effectiveProvider: ProviderId =
        route === 'local_fallback' ? 'local_fallback' : selectedProvider;
      let resolvedModel =
        route === 'local_fallback' ? 'quartz-local-fallback' : selectedModelId;
      let resolvedAdapterLabel: string | undefined;
      let effectiveRoute: ConnectorRoute = route;

      const resolveEngineForProvider = (prov: ProviderId): ExecutionEngine => {
        if (prov === 'local_fallback') return 'local_fallback';
        if (prov === 'ollama_local') return 'ollama_local';
        if (prov === 'ollama_cloud') return 'ollama_cloud';
        if (prov === 'forgecore') return 'forgecore_stream';
        if (prov === 'openrouter') return 'openrouter_stream';
        if (prov === 'nvidia') return 'nvidia_nim_stream';
        if (prov === 'openai') return 'openai_stream';
        if (prov === 'anthropic') return 'anthropic_stream';
        return 'generative_stream';
      };

      const currentSettings = settingsRef.current;
      const activeAutonomy =
        executionEnv === 'local'
          ? currentSettings.localPermission
          : currentSettings.remotePermission;

      const workspaceIndexSnapshot = {
        activeProjectName: activeProject.name,
        activeProjectFiles: activeProject.files.map((f) => ({
          path: f.path,
          language: f.language,
          sizeBytes: f.content.length,
        })),
        projects: projects.map((p) => ({
          name: p.name,
          fileCount: p.files.length,
        })),
        activeConnectors: currentSettings.plugins
          .filter((p) => p.active)
          .map((p) => p.name),
        runningMcpServers: currentSettings.mcpServers
          .filter((s) => s.status === 'running')
          .map((s) => ({ name: s.name, command: s.command })),
        capabilities: {
          artifacts: currentSettings.artifactsEnabled,
          chartsDiagrams: currentSettings.chartsDiagramsEnabled,
          createEditFiles: currentSettings.createEditFilesEnabled,
          internetWhileMakingFiles: currentSettings.internetWhileMakingFiles,
          browserAssistant: currentSettings.browserAssistantEnabled,
          computerUse: currentSettings.computerUseEnabled,
        },
        autonomyLevel: activeAutonomy,
        webSearchEnabled,
        memoryCount: currentSettings.memoryItems.length,
        interfaceLayout: currentSettings.interfaceLayout,
      };

      let resolvedFailoverFrom: string | undefined;
      let resolvedFailoverReason: string | undefined;
      let resolvedWebGrounded = webSearchEnabled;
      let resolvedIndexedItemCount: number | undefined;

      const handleDelta = (chunk: string) => {
        if (!chunk) return;
        if (!hasReceivedFirstToken) {
          hasReceivedFirstToken = true;
          setLifecycle('streaming');
          const initialAssistant: ChatMessage = {
            id: assistantId,
            role: 'assistant',
            content: chunk,
            modeId,
            createdAt: Date.now(),
            status: 'streaming',
            routeUsed: effectiveRoute,
            providerUsed: effectiveRoute === 'local_fallback' ? 'local_fallback' : effectiveProvider,
            modelLabel: resolvedModel,
            telemetry: {
              costMicroUsd: 0,
              billed: false,
              engine: resolveEngineForProvider(
                effectiveRoute === 'local_fallback' ? 'local_fallback' : effectiveProvider
              ),
              provider: effectiveRoute === 'local_fallback' ? 'local_fallback' : effectiveProvider,
              requestedProvider: effectiveProvider,
              requestedModel: selectedModelId,
              adapterLabel: resolvedAdapterLabel,
              failoverFrom: resolvedFailoverFrom,
              failoverReason: resolvedFailoverReason,
              webGrounded: resolvedWebGrounded,
              indexedItemCount: resolvedIndexedItemCount,
              reasoningDepth,
              requestId,
            },
          };
          setMessagesByMode((prev) => ({
            ...prev,
            [modeId]: [...prev[modeId], initialAssistant],
          }));
        } else {
          setMessagesByMode((prev) => ({
            ...prev,
            [modeId]: prev[modeId].map((msg) =>
              msg.id === assistantId ? { ...msg, content: msg.content + chunk } : msg
            ),
          }));
        }
      };

      try {
        const effectiveFault = faultOverride ?? simulateFault;

        if (route === 'cloud_api' && actionKind === 'search') {
          const searchResult = await runGroundedSearch({
            requestId,
            query: trimmed,
            simulateFault: effectiveFault,
            signal: controller.signal,
          });
          const searchMessage: ChatMessage = {
            id: assistantId,
            role: 'assistant',
            content: searchResult.summary,
            modeId,
            createdAt: Date.now(),
            status: 'complete',
            routeUsed: 'cloud_api',
            providerUsed: 'gemini',
            modelLabel: searchResult.model,
            sources: searchResult.sources,
            telemetry: {
              latencyMs: searchResult.latencyMs,
              costMicroUsd: searchResult.costMicroUsd,
              billed: searchResult.billed,
              engine: 'grounded_search',
              provider: 'gemini',
              webGrounded: true,
              indexedItemCount:
                workspaceIndexSnapshot.activeProjectFiles.length +
                workspaceIndexSnapshot.activeConnectors.length +
                workspaceIndexSnapshot.runningMcpServers.length,
              reasoningDepth,
              requestId: searchResult.requestId,
            },
          };
          setMessagesByMode((prev) => ({
            ...prev,
            [modeId]: [...prev[modeId], searchMessage],
          }));
          setLifecycle('idle');
          void fetchLicenseContract().then((next) => next && setLicense(next));
          return;
        }

        if (route === 'cloud_api' && actionKind === 'media_generate') {
          const mediaCfg = {
            ...currentSettings.mediaSettings,
            ...mediaOverrides,
          };
          const resolvedOutputKind =
            mediaOverrides?.outputKind ?? mediaIntent?.outputKind ?? mediaCfg.outputKind;
          const resolvedAspect =
            mediaOverrides?.aspectRatio ??
            aspectRatio ??
            mediaIntent?.aspectRatio ??
            mediaCfg.aspectRatio;
          const resolvedProfile =
            mediaOverrides?.profileId ??
            mediaIntent?.requestedProfileId ??
            (resolvedOutputKind === 'video' ? 'forgex-motion-v1' : mediaCfg.profileId);

          const synthRes = await generateMediaAsset({
            requestId,
            prompt: trimmed,
            normalizedPrompt: mediaIntent?.normalizedPrompt ?? trimmed,
            outputKind: resolvedOutputKind,
            aspectRatio: resolvedAspect,
            profileId: resolvedProfile,
            runtime: mediaCfg.runtime,
            steps: mediaIntent?.steps ?? mediaCfg.steps,
            cfgScale: mediaCfg.cfgScale,
            seed: mediaOverrides?.seed ?? mediaIntent?.seed ?? mediaCfg.seed,
            durationSec: mediaIntent?.durationSec ?? mediaCfg.durationSec,
            strictRuntime: mediaCfg.strictRuntime,
            simulateFault: effectiveFault,
            signal: controller.signal,
          });

          const artifact = synthRes.artifact;
          const mediaMessage: ChatMessage = {
            id: assistantId,
            role: 'assistant',
            content: artifact.summary,
            modeId,
            createdAt: Date.now(),
            status: 'complete',
            routeUsed: 'cloud_api',
            providerUsed: artifact.runtimeUsed === 'scene_synth' ? 'gemini' : 'forgecore',
            modelLabel: artifact.profileLabel,
            generatedMedia: artifact,
            telemetry: {
              latencyMs: artifact.latencyMs,
              costMicroUsd: artifact.costMicroUsd,
              billed: artifact.billed,
              engine: 'media_synthesis',
              provider: artifact.runtimeUsed === 'scene_synth' ? 'gemini' : 'forgecore',
              adapterLabel: artifact.runtimeLabel,
              failoverFrom: artifact.failoverFrom,
              failoverReason: artifact.failoverReason,
              reasoningDepth,
              requestId: synthRes.requestId,
            },
          };

          setMessagesByMode((prev) => ({
            ...prev,
            [modeId]: [...prev[modeId], mediaMessage],
          }));
          setLifecycle('idle');
          if (artifact.failoverFrom) {
            const sourceLabel = /^local\b/i.test(artifact.failoverFrom)
              ? artifact.failoverFrom
              : `Local ${artifact.failoverFrom}`;
            setDegradedBanner(
              `[Failover Active] ${sourceLabel} offline -> Routed via ${artifact.runtimeLabel}: Render completed successfully`
            );
          } else {
            setDegradedBanner(null);
          }
          if (settingsRef.current.soundEnabled) {
            playCompletionChime(settingsRef.current.soundVolume);
          }
          if (settingsRef.current.notificationsEnabled) {
            triggerAgentNotification(
              `FORGEX ${artifact.outputKind === 'video' ? 'Video' : 'Image'} ready`,
              `${artifact.profileLabel} rendered "${artifact.title}" (${artifact.aspectRatio}).`
            );
          }
          void fetchLicenseContract().then((next) => next && setLicense(next));
          return;
        }

        if (route === 'cloud_api' && actionKind === 'imagine') {
          const mediaResult = await runMediaImagineSpec({
            requestId,
            prompt: trimmed,
            aspectRatio,
            simulateFault: effectiveFault,
            signal: controller.signal,
          });
          const mediaMessage: ChatMessage = {
            id: assistantId,
            role: 'assistant',
            content: mediaResult.spec.compositionNotes,
            modeId,
            createdAt: Date.now(),
            status: 'complete',
            routeUsed: 'cloud_api',
            providerUsed: 'gemini',
            modelLabel: mediaResult.model,
            mediaSpec: mediaResult.spec,
            telemetry: {
              latencyMs: mediaResult.latencyMs,
              costMicroUsd: mediaResult.costMicroUsd,
              billed: mediaResult.billed,
              engine: 'media_spec',
              provider: 'gemini',
              reasoningDepth,
              requestId: mediaResult.requestId,
            },
          };
          setMessagesByMode((prev) => ({
            ...prev,
            [modeId]: [...prev[modeId], mediaMessage],
          }));
          setLifecycle('idle');
          void fetchLicenseContract().then((next) => next && setLicense(next));
          return;
        }

        const activeMemories =
          currentSettings.generateMemoryEnabled || currentSettings.searchPastChatsEnabled
            ? currentSettings.memoryItems
                .filter((m) => currentSettings.includeSensitiveMemory || !m.sensitive)
                .map((m) => m.content)
                .slice(0, 12)
            : [];

        const result =
          route === 'local_fallback'
            ? await streamLocalFallback({
                requestId,
                modeId,
                prompt: trimmed,
                history: existingHistory,
                workspaceContext,
                workspaceIndex: workspaceIndexSnapshot,
                signal: controller.signal,
                onDelta: handleDelta,
              })
            : await streamCloudResponse({
                requestId,
                modeId,
                prompt: trimmed,
                history: existingHistory,
                workspaceContext,
                workspaceIndex: workspaceIndexSnapshot,
                projectScope: activeProject.name,
                executionEnv,
                webSearchEnabled,
                autonomyLevel: activeAutonomy,
                provider: effectiveProvider,
                modelId: selectedModelId,
                reasoningDepth,
                attachNemotronLlmsTxt: currentSettings.attachNemotronLlmsTxt,
                activeSkillIds: currentSettings.plugins
                  .filter((p) => p.active)
                  .map((p) => p.id),
                groundKnowledge: true,
                personalization: {
                  customInstructions: currentSettings.customInstructions,
                  responseStyle: currentSettings.responseStyle,
                  preferredName: currentSettings.preferredName,
                  memories: activeMemories,
                },
                simulateFault: effectiveFault,
                signal: controller.signal,
                onMeta: (meta) => {
                  resolvedModel = meta.model;
                  resolvedAdapterLabel = meta.adapterLabel;
                  resolvedFailoverFrom = meta.failoverFrom;
                  resolvedFailoverReason = meta.failoverReason;
                  if (typeof meta.webGrounded === 'boolean') {
                    resolvedWebGrounded = meta.webGrounded;
                  }
                  resolvedIndexedItemCount = meta.indexedItemCount;
                },
                onDelta: handleDelta,
              });

        const finalProvider: ProviderId =
          route === 'local_fallback'
            ? 'local_fallback'
            : ('provider' in result && result.provider ? result.provider : effectiveProvider);

        const failoverFrom = 'failoverFrom' in result ? result.failoverFrom : resolvedFailoverFrom;
        const failoverReason =
          'failoverReason' in result ? result.failoverReason : resolvedFailoverReason;
        const resultSources = 'sources' in result ? result.sources : undefined;
        const resultWebGrounded =
          'webGrounded' in result ? result.webGrounded : resolvedWebGrounded;
        const resultIndexedItemCount =
          'indexedItemCount' in result ? result.indexedItemCount : resolvedIndexedItemCount;

        setMessagesByMode((prev) => ({
          ...prev,
          [modeId]: prev[modeId].map((msg) =>
            msg.id === assistantId
              ? {
                  ...msg,
                  status: 'complete',
                  providerUsed: finalProvider,
                  modelLabel: result.model,
                  sources: resultSources ?? msg.sources,
                  telemetry: {
                    latencyMs: result.latencyMs,
                    firstTokenMs: result.firstTokenMs,
                    costMicroUsd: result.costMicroUsd,
                    billed: result.billed,
                    engine: resolveEngineForProvider(finalProvider),
                    provider: finalProvider,
                    requestedProvider:
                      'requestedProvider' in result ? result.requestedProvider : effectiveProvider,
                    requestedModel:
                      'requestedModel' in result ? result.requestedModel : selectedModelId,
                    adapterLabel:
                      'adapterLabel' in result ? result.adapterLabel : resolvedAdapterLabel,
                    failoverFrom,
                    failoverReason,
                    webGrounded: resultWebGrounded,
                    indexedItemCount: resultIndexedItemCount,
                    reasoningDepth,
                    requestId: result.requestId,
                  },
                }
              : msg
          ),
        }));
        setLifecycle('idle');
        if (settingsRef.current.soundEnabled) {
          playCompletionChime(settingsRef.current.soundVolume);
        }
        if (settingsRef.current.notificationsEnabled) {
          triggerAgentNotification(
            `FORGEX ${modeId.toUpperCase()} finished`,
            `${result.model} completed your request.`
          );
        }
        if (route === 'cloud_api') {
          if (failoverFrom && failoverReason) {
            setDegradedBanner(
              `Failover active: ${failoverFrom} -> ${result.model} (${failoverReason})`
            );
          } else {
            setDegradedBanner(null);
          }
          void fetchLicenseContract().then((next) => next && setLicense(next));
        }
      } catch (err) {
        const clientErr =
          err instanceof QuartzClientError
            ? err
            : new QuartzClientError({
                requestId,
                category: 'server',
                title: 'Unexpected assistant error',
                causeDetail:
                  err instanceof Error ? err.message : 'An unknown error interrupted generation.',
                suggestion: 'Zero credits charged. Tap Retry or inspect offline workspace tools.',
                costMicroUsd: 0,
                billed: false,
              });

        if (clientErr.category === 'aborted') {
          if (hasReceivedFirstToken) {
            setMessagesByMode((prev) => ({
              ...prev,
              [modeId]: prev[modeId].map((msg) =>
                msg.id === assistantId
                  ? {
                      ...msg,
                      status: 'aborted',
                      telemetry: {
                        costMicroUsd: 0,
                        billed: false,
                        engine:
                          effectiveRoute === 'local_fallback'
                            ? 'local_fallback'
                            : 'generative_stream',
                        requestId,
                      },
                    }
                  : msg
              ),
            }));
          }
          setLifecycle('idle');
        } else {
          if (hasReceivedFirstToken) {
            setMessagesByMode((prev) => ({
              ...prev,
              [modeId]: prev[modeId].map((msg) =>
                msg.id === assistantId
                  ? {
                      ...msg,
                      status: 'error',
                      telemetry: {
                        costMicroUsd: 0,
                        billed: false,
                        engine:
                          effectiveRoute === 'local_fallback'
                            ? 'local_fallback'
                            : 'generative_stream',
                        requestId,
                      },
                    }
                  : msg
              ),
            }));
          }
          setActiveError({
            id: createId('err'),
            requestId: clientErr.requestId ?? requestId,
            category: clientErr.category,
            title: clientErr.title,
            cause: clientErr.causeDetail,
            suggestion: clientErr.suggestion,
            httpStatus: clientErr.httpStatus,
            failedPrompt: trimmed,
            modeId,
            timestamp: Date.now(),
            canRetry: clientErr.canRetry,
            canUseFallback: clientErr.canUseFallback,
            costMicroUsd: 0,
            billed: false,
            retryCount,
          });
          setLifecycle('error');
        }
      } finally {
        inFlightLockRef.current = false;
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        if (streamingMessageIdRef.current === assistantId) {
          streamingMessageIdRef.current = null;
        }
      }
    },
    [
      activeProject.files,
      activeProject.name,
      attachments.length,
      buildContextPayload,
      executionEnv,
      projects,
      reasoningDepth,
      selectedModelId,
      selectedProvider,
      simulateFault,
      webSearchEnabled,
    ]
  );

  const sendPrompt = useCallback(
    async (promptText?: string, actionOverride?: TurnActionKind) => {
      const textToSend = (promptText ?? draftsByMode[activeMode]).trim();
      if (!textToSend) return;

      // Honor queued follow-up messages when agent is currently busy
      if (inFlightLockRef.current) {
        if (settingsRef.current.queuedMessageBehavior === 'queue') {
          setQueuedPrompts((prev) => [...prev, textToSend]);
          setDraftsByMode((prev) => ({
            ...prev,
            [activeMode]: '',
          }));
          return;
        }
        stopStreaming();
      }

      setDraftsByMode((prev) => ({
        ...prev,
        [activeMode]: '',
      }));

      // Intercept image & video generation prompts in Chat and Media Studio before text chat execution
      let resolvedAction: TurnActionKind = actionOverride ?? 'stream';
      let detectedMediaIntent: MediaIntentDetection | undefined;

      if (!actionOverride && connectorRoute === 'cloud_api') {
        const candidateIntent = detectMediaIntent(
          textToSend,
          activeMode,
          settingsRef.current.mediaSettings
        );
        if (candidateIntent.isMediaRequest) {
          resolvedAction = 'media_generate';
          detectedMediaIntent = candidateIntent;
        }
      }

      await runTurn({
        modeId: activeMode,
        prompt: textToSend,
        route: connectorRoute,
        actionKind: resolvedAction,
        mediaIntent: detectedMediaIntent,
        appendUserMessage: true,
      });
    },
    [activeMode, connectorRoute, draftsByMode, runTurn, stopStreaming]
  );

  const regenerateMediaArtifact = useCallback(
    async (
      artifact: GeneratedMediaArtifact,
      overrides?: Partial<MediaGenerationSettings>
    ) => {
      await runTurn({
        modeId: activeMode,
        prompt: artifact.prompt,
        route: 'cloud_api',
        actionKind: 'media_generate',
        mediaOverrides: {
          outputKind: overrides?.outputKind ?? artifact.outputKind,
          aspectRatio: overrides?.aspectRatio ?? artifact.aspectRatio,
          profileId: overrides?.profileId ?? artifact.profileId,
          seed: overrides?.seed ?? Math.floor(100_000 + Math.random() * 899_999),
          durationSec: overrides?.durationSec ?? artifact.durationSec ?? 5,
        },
        appendUserMessage: false,
      });
    },
    [activeMode, runTurn]
  );

  // Automatically drain queued follow-up messages once the active turn settles
  useEffect(() => {
    if (lifecycle === 'idle' && !inFlightLockRef.current && queuedPrompts.length > 0) {
      const [nextPrompt, ...rest] = queuedPrompts;
      setQueuedPrompts(rest);
      if (nextPrompt) {
        void sendPrompt(nextPrompt);
      }
    }
  }, [lifecycle, queuedPrompts, sendPrompt]);

  const removeQueuedPrompt = useCallback((index: number) => {
    setQueuedPrompts((prev) => prev.filter((_, idx) => idx !== index));
  }, []);

  const clearQueuedPrompts = useCallback(() => {
    setQueuedPrompts([]);
  }, []);

  const runMediaSpecPrompt = useCallback(
    async (promptText?: string, aspectRatio: MediaAssetSpec['aspectRatio'] = '16:9') => {
      const textToSend = (promptText ?? draftsByMode[activeMode]).trim();
      if (!textToSend) return;

      setDraftsByMode((prev) => ({
        ...prev,
        [activeMode]: '',
      }));

      await runTurn({
        modeId: activeMode,
        prompt: textToSend,
        route: connectorRoute,
        actionKind: connectorRoute === 'cloud_api' ? 'imagine' : 'stream',
        aspectRatio,
        appendUserMessage: true,
      });
    },
    [activeMode, connectorRoute, draftsByMode, runTurn]
  );

  const insertDeterministicReport = useCallback(
    (report: DeterministicReport) => {
      const reportMessage: ChatMessage = {
        id: createId('msg_det'),
        role: 'assistant',
        content: report.summary,
        modeId: activeMode,
        createdAt: Date.now(),
        status: 'complete',
        routeUsed: 'local_fallback',
        modelLabel: 'deterministic-local',
        deterministicReport: report,
        telemetry: {
          latencyMs: report.durationMs,
          costMicroUsd: 0,
          billed: false,
          engine: 'deterministic',
        },
      };
      setMessagesByMode((prev) => ({
        ...prev,
        [activeMode]: [...prev[activeMode], reportMessage],
      }));
      setActiveError(null);
      if (lifecycle === 'error') {
        setLifecycle('idle');
      }
    },
    [activeMode, lifecycle]
  );

  const retryLastError = useCallback(async () => {
    if (!activeError) return;
    const { failedPrompt, modeId, retryCount } = activeError;
    if (simulateFault !== 'none') {
      setSimulateFault('none');
    }
    await runTurn({
      modeId,
      prompt: failedPrompt,
      route: connectorRoute,
      actionKind: lastActionKindRef.current,
      appendUserMessage: false,
      faultOverride: 'none',
      retryCount: retryCount + 1,
    });
  }, [activeError, connectorRoute, runTurn, simulateFault]);

  const recoverWithFallback = useCallback(async () => {
    if (!activeError) return;
    const { failedPrompt, modeId } = activeError;
    setConnectorRoute('local_fallback');
    setSimulateFault('none');
    await runTurn({
      modeId,
      prompt: failedPrompt,
      route: 'local_fallback',
      actionKind: 'stream',
      appendUserMessage: false,
      faultOverride: 'none',
    });
  }, [activeError, runTurn]);

  const switchModeFromError = useCallback(
    (targetMode: QuartzModeId) => {
      const carryPrompt = activeError?.failedPrompt ?? '';
      setActiveError(null);
      setLifecycle('idle');
      setActiveMode(targetMode);
      if (carryPrompt) {
        setDraftsByMode((prev) => ({
          ...prev,
          [targetMode]: carryPrompt,
        }));
      }
    },
    [activeError]
  );

  const dismissError = useCallback(() => {
    setActiveError(null);
    setLifecycle('idle');
  }, []);

  const clearCurrentThread = useCallback(() => {
    stopStreaming();
    setMessagesByMode((prev) => ({
      ...prev,
      [activeMode]: [],
    }));
    setActiveError(null);
    setLifecycle('idle');
  }, [activeMode, stopStreaming]);

  const triggerSampleError = useCallback(
    async (fault: Exclude<SimulatedFaultMode, 'none'>) => {
      const samplePrompt =
        draftsByMode[activeMode].trim() ||
        `Verify ${activeMode} recovery flow under ${fault.replace('_', ' ')} conditions.`;
      setSimulateFault(fault);
      await runTurn({
        modeId: activeMode,
        prompt: samplePrompt,
        route: 'cloud_api',
        actionKind: 'stream',
        appendUserMessage: true,
        faultOverride: fault,
      });
    },
    [activeMode, draftsByMode, runTurn]
  );

  const messages = messagesByMode[activeMode];
  const draft = draftsByMode[activeMode];
  const threadCounts: Record<QuartzModeId, number> = {
    chat: messagesByMode.chat.length,
    code: messagesByMode.code.length,
    media: messagesByMode.media.length,
    apps: messagesByMode.apps.length,
    games: messagesByMode.games.length,
  };

  const selectedModel = findCatalogModel(selectedModelId, modelCatalog, selectedProvider);

  return {
    activeMode,
    messages,
    draft,
    lifecycle,
    activeError,
    connectorRoute,
    executionEnv,
    projects,
    activeProject,
    selectedProvider,
    selectedModelId,
    selectedModel,
    reasoningDepth,
    modelCatalog,
    providerStatus,
    mediaRuntimeStatus,
    simulateFault,
    webSearchEnabled,
    health,
    authSession,
    license,
    threadCounts,
    degradedBanner,
    workspaceFiles,
    activeFile,
    includeActiveFileContext,
    attachments,
    lastUndoSnapshot,
    settings,
    queuedPrompts,
    browsingHistory,
    wakeLockActive,
    selectMode,
    selectExecutionEnv,
    selectProject,
    createProject,
    selectModel,
    addCustomModel,
    setReasoningDepth,
    setDraft,
    sendPrompt,
    regenerateMediaArtifact,
    runMediaSpecPrompt,
    insertDeterministicReport,
    stopStreaming,
    retryLastError,
    recoverWithFallback,
    switchModeFromError,
    dismissError,
    clearCurrentThread,
    setConnectorRoute,
    setSimulateFault,
    setWebSearchEnabled,
    setActiveFileId,
    setIncludeActiveFileContext,
    createWorkspaceFile,
    updateWorkspaceFileContent,
    deleteWorkspaceFile,
    applyCodeToWorkspace,
    undoLastApply,
    addAttachment,
    removeAttachment,
    exportWorkspaceBundle,
    updateSettings,
    resetSettings,
    removeQueuedPrompt,
    clearQueuedPrompts,
    recordVisitedLink,
    clearBrowsingHistory,
    clearAllLocalData,
    resetProjectsToDefaults,
    dismissDegradedBanner: () => setDegradedBanner(null),
    refreshHealth: refreshContracts,
    triggerSampleError,
  };
}
