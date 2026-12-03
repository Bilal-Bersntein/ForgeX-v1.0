export type QuartzModeId = 'chat' | 'code' | 'media' | 'apps' | 'games';

export type ConnectorRoute = 'cloud_api' | 'local_fallback';

export type ExecutionEnvironment = 'remote' | 'local' | 'offline';

export type ProviderId =
  | 'forgecore'
  | 'openrouter'
  | 'nvidia'
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'ollama_local'
  | 'ollama_cloud'
  | 'local_fallback';

export type VaultProviderId =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'openrouter'
  | 'nvidia'
  | 'ollama';

export type ModelPricingTier = 'free' | 'local' | 'paid-frontier';

export type ReasoningDepth = 'fast' | 'balanced' | 'deep';

export type RequestLifecycle = 'idle' | 'loading' | 'streaming' | 'error';

export type MessageRole = 'user' | 'assistant';

export type MessageDeliveryStatus = 'complete' | 'streaming' | 'aborted' | 'error';

export type ExecutionEngine =
  | 'generative_stream'
  | 'forgecore_stream'
  | 'openrouter_stream'
  | 'nvidia_nim_stream'
  | 'openai_stream'
  | 'anthropic_stream'
  | 'ollama_local'
  | 'ollama_cloud'
  | 'grounded_search'
  | 'media_spec'
  | 'media_synthesis'
  | 'deterministic'
  | 'local_fallback';

export type VerificationVerdict = 'passed' | 'failed' | 'blocked';

export type ErrorCategory =
  | 'network'
  | 'auth'
  | 'rate_limit'
  | 'timeout'
  | 'server'
  | 'validation'
  | 'stream_disconnect'
  | 'aborted';

export type SimulatedFaultMode = 'none' | 'network' | 'rate_limit' | 'auth' | 'stream_disconnect';

export interface ModelCatalogEntry {
  id: string;
  label: string;
  provider: ProviderId;
  pricingTier: ModelPricingTier;
  contextWindow: string;
  capabilities: string[];
  costHint: string;
  requiresKeyEnv?: string;
  vaultProvider?: VaultProviderId;
  llmsTxtUrl?: string;
  tier?: 1 | 2 | 3 | 4 | 5;
  summary: string;
  supportsCode: boolean;
  supportsReasoning: boolean;
  localOnly?: boolean;
  discovered?: boolean;
  featured?: boolean;
}

export interface VaultProviderStatus {
  id: VaultProviderId;
  label: string;
  envVars: string[];
  configured: boolean;
  source: 'env' | 'vault' | 'missing';
  maskedKey: string | null;
  baseUrl: string;
  defaultBaseUrl: string;
  supportsBaseUrlOverride: boolean;
  lastTestedAt?: number;
  lastTestOk?: boolean;
  lastTestStatus?: number;
  lastTestMessage?: string;
}

export interface VaultStatusResponse {
  ok: boolean;
  providers: VaultProviderStatus[];
  checkedAt: number;
}

export interface VaultTestResult {
  ok: boolean;
  provider: VaultProviderId;
  status: number;
  latencyMs: number;
  message: string;
  endpoint: string;
  checkedAt: number;
}

export interface LlmsTxtReferenceResponse {
  ok: boolean;
  modelId: string;
  sourceUrl: string;
  sourceMode: 'live' | 'cached' | 'offline_snapshot';
  fetchedAt: number;
  title: string;
  summary: string;
  content: string;
  endpoints: string[];
  warning?: string;
}

export interface ProviderStatusSummary {
  geminiConfigured: boolean;
  openaiConfigured: boolean;
  anthropicConfigured: boolean;
  openrouterConfigured: boolean;
  nvidiaConfigured: boolean;
  ollamaLocalUrl: string;
  ollamaLocalReachable: boolean;
  ollamaLocalModels: string[];
  ollamaCloudUrl: string;
  ollamaCloudConfigured: boolean;
  forgecoreUrl: string;
  forgecoreReachable: boolean;
  vaultProviders?: VaultProviderStatus[];
}

export interface ProviderCatalogResponse {
  models: ModelCatalogEntry[];
  providers: ProviderStatusSummary;
  checkedAt: number;
}

export interface WorkspaceFile {
  id: string;
  path: string;
  language: string;
  content: string;
  updatedAt: number;
}

export interface WorkspaceProject {
  id: string;
  name: string;
  description: string;
  files: WorkspaceFile[];
}

export interface PromptAttachment {
  id: string;
  name: string;
  source: 'local_file' | 'google_drive' | 'workspace_file';
  content: string;
}

export interface GroundedSource {
  title: string;
  uri: string;
}

export type MediaAspectRatio = '9:16' | '1:1' | '16:9' | '4:3';

export type MediaOutputKind = 'image' | 'video';

export type MediaRuntimeId =
  | 'auto'
  | 'cloud_mesh'
  | 'sd_server'
  | 'onnx'
  | 'tensorrt'
  | 'scene_synth';

export type MediaModelProfileId =
  | 'qwen-image-2.1'
  | 'flux-2-klein-4b'
  | 'flux-2-dev'
  | 'hunyuan-image-3.0-distil'
  | 'forgex-motion-v1';

export interface MediaModelProfile {
  id: MediaModelProfileId;
  label: string;
  tier: 'local_12_16gb' | 'workstation_24_48gb';
  tierLabel: string;
  quantization: string;
  supportedRuntimes: Exclude<MediaRuntimeId, 'auto'>[];
  supportsVideo: boolean;
  defaultSteps: number;
  defaultCfgScale: number;
  summary: string;
}

export interface MediaMotionPlan {
  cameraMotion: 'dolly_in' | 'pan_right' | 'pan_left' | 'orbit_glow';
  durationSec: number;
  fps: number;
  ambientParticles: 'embers' | 'dust' | 'stars' | 'rain' | 'none';
  lightingPulseHex: string;
  caption: string;
}

export interface MediaGenerationSettings {
  profileId: MediaModelProfileId;
  runtime: MediaRuntimeId;
  outputKind: MediaOutputKind;
  aspectRatio: MediaAspectRatio;
  steps: number;
  cfgScale: number;
  seed: number;
  durationSec: number;
  strictRuntime: boolean;
}

export interface MediaRuntimeProbe {
  id: Exclude<MediaRuntimeId, 'auto'>;
  label: string;
  configured: boolean;
  reachable: boolean;
  endpoint: string;
  detail: string;
}

export interface MediaRuntimeStatusResponse {
  ok: boolean;
  runtimes: MediaRuntimeProbe[];
  profiles: MediaModelProfile[];
  failoverOrder: string[];
  liveMediaEngines: number;
  checkedAt: number;
}

export interface GeneratedMediaArtifact {
  id: string;
  outputKind: MediaOutputKind;
  title: string;
  summary: string;
  prompt: string;
  normalizedPrompt: string;
  enhancedPrompt?: string;
  styleTokens?: string[];
  aspectRatio: MediaAspectRatio;
  width: number;
  height: number;
  mimeType: string;
  assetUrl: string;
  posterUrl?: string;
  motionPlan?: MediaMotionPlan;
  paletteHexes: string[];
  profileId: MediaModelProfileId;
  profileLabel: string;
  runtimeUsed: Exclude<MediaRuntimeId, 'auto'>;
  runtimeLabel: string;
  requestedRuntime: MediaRuntimeId;
  failoverFrom?: string;
  failoverReason?: string;
  seed: number;
  steps: number;
  cfgScale: number;
  durationSec?: number;
  latencyMs: number;
  costMicroUsd: number;
  billed: boolean;
  createdAt: number;
}

export interface MediaAssetSpec {
  title: string;
  aspectRatio: MediaAspectRatio;
  paletteHexes: string[];
  compositionNotes: string;
  productionPrompt: string;
  exportSpecs: string[];
  renderMode: 'structured_vector_spec';
  focalShape: 'hex_crystal' | 'layered_cards' | 'editorial_grid';
}

export interface DeterministicCheckItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface DeterministicReport {
  toolName: string;
  verdict: VerificationVerdict;
  summary: string;
  metrics: Array<{ label: string; value: string }>;
  checks: DeterministicCheckItem[];
  durationMs: number;
}

export interface WorkspaceIndexSnapshot {
  activeProjectName: string;
  activeProjectFiles: Array<{
    path: string;
    language: string;
    sizeBytes: number;
  }>;
  projects: Array<{
    name: string;
    fileCount: number;
  }>;
  activeConnectors: string[];
  runningMcpServers: Array<{
    name: string;
    command: string;
  }>;
  capabilities: {
    artifacts: boolean;
    chartsDiagrams: boolean;
    createEditFiles: boolean;
    internetWhileMakingFiles: boolean;
    browserAssistant: boolean;
    computerUse: boolean;
  };
  autonomyLevel: AutonomyLevel;
  webSearchEnabled: boolean;
  memoryCount: number;
  interfaceLayout: InterfaceLayout;
}

export interface ForgeXIndexResponse {
  ok: boolean;
  version: string;
  evergreenStack: string;
  routingOrder: string[];
  providers: ProviderStatusSummary;
  liveEnginesAvailable: number;
  modelCatalogCount: number;
  capabilities: {
    liveStreaming: boolean;
    webGrounding: boolean;
    mediaSpec: boolean;
    workspaceIndexGrounding: boolean;
    memoryPortability: boolean;
    zeroChargeOnFailure: boolean;
  };
  checkedAt: number;
}

export interface MessageTelemetry {
  latencyMs?: number;
  firstTokenMs?: number;
  costMicroUsd: number;
  billed: boolean;
  engine: ExecutionEngine;
  provider?: ProviderId;
  requestedProvider?: ProviderId;
  requestedModel?: string;
  adapterLabel?: string;
  failoverFrom?: string;
  failoverReason?: string;
  webGrounded?: boolean;
  indexedItemCount?: number;
  reasoningDepth?: ReasoningDepth;
  requestId?: string;
  degradedGracefully?: boolean;
}

export interface QuartzError {
  id: string;
  requestId?: string;
  category: ErrorCategory;
  title: string;
  cause: string;
  suggestion: string;
  httpStatus?: number;
  failedPrompt: string;
  modeId: QuartzModeId;
  timestamp: number;
  canRetry: boolean;
  canUseFallback: boolean;
  costMicroUsd: number;
  billed: boolean;
  retryCount: number;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  modeId: QuartzModeId;
  createdAt: number;
  status: MessageDeliveryStatus;
  routeUsed: ConnectorRoute;
  providerUsed?: ProviderId;
  modelLabel?: string;
  attachmentNames?: string[];
  telemetry?: MessageTelemetry;
  sources?: GroundedSource[];
  mediaSpec?: MediaAssetSpec;
  generatedMedia?: GeneratedMediaArtifact;
  deterministicReport?: DeterministicReport;
}

export interface ModeQuickAction {
  id: string;
  label: string;
  description: string;
  prompt: string;
}

export interface QuartzModeDefinition {
  id: QuartzModeId;
  label: string;
  shortLabel: string;
  surfaceName: string;
  tagline: string;
  description: string;
  placeholder: string;
  accentHex: string;
  capabilities: string[];
  quickActions: ModeQuickAction[];
  systemInstruction: string;
}

export interface BackendHealth {
  ok: boolean;
  geminiConfigured: boolean;
  model: string;
  version: string;
  endpoints: string[];
  providers?: {
    geminiConfigured: boolean;
    ollamaCloudConfigured: boolean;
    ollamaLocalUrl: string;
    forgecoreUrl: string;
  };
  checkedAt: number;
}

export interface AuthSessionContract {
  authenticated: boolean;
  principal: string;
  surface: 'threadforgeofficial.com' | 'threadforge.cloud' | 'threadforge.live';
  entitlementMode: 'guest_preview' | 'oidc_verified' | 'owner_passkey';
  oidcIssuerConfigured: boolean;
  checkedAt: number;
}

export interface LicenseContract {
  version: string;
  policyKeyId: string;
  verificationStatus: 'local_preview' | 'ed25519_verified';
  tier: string;
  sessionSpentMicroUsd: number;
  sessionBudgetMicroUsd: number;
  zeroChargeOnFailure: boolean;
  maxAutoRetries: number;
  billingProviderConfigured: boolean;
  checkedAt: number;
}

export type SettingsSectionId =
  | 'general'
  | 'vault'
  | 'models'
  | 'personalization'
  | 'capabilities'
  | 'plugins'
  | 'desktop'
  | 'application'
  | 'appearance'
  | 'shortcuts'
  | 'notifications'
  | 'browser'
  | 'account';

export type InterfaceLayout = 'knowledge' | 'engineering';
export type AutonomyLevel = 'turbo' | 'balanced' | 'ask';
export type QueuedMessageBehavior = 'queue' | 'send_immediately';
export type SendKeyBehavior = 'enter' | 'ctrl_enter';
export type ConversationDetailLevel = 'default' | 'verbose';
export type ThemeMode = 'system' | 'light' | 'dark';
export type ContrastLevel = 'default' | 'strong';
export type FontFamilyChoice = 'plus-jakarta' | 'dm-sans' | 'system' | 'jetbrains-mono';
export type DarkThemePreset = 'midnight' | 'vesper' | 'obsidian' | 'graphite';
export type LinkOpenBehavior = 'external' | 'builtin_preview';
export type DownloadExportBehavior = 'json_bundle' | 'active_file';
export type SitePermissionPolicy = 'ask' | 'trusted_only' | 'allow_all';
export type ResponseStyle = 'balanced' | 'concise' | 'mellow' | 'technical' | 'creative';
export type PluginCategory = 'connector' | 'skill';

export interface PluginItem {
  id: string;
  name: string;
  vendor: string;
  category: PluginCategory;
  description: string;
  transportLabel: string;
  active: boolean;
  builtIn?: boolean;
  localDev?: boolean;
  createdByUser?: boolean;
  statusNote?: string;
}

export interface InstalledExtension {
  id: string;
  name: string;
  filename: string;
  format: 'mcpb' | 'dxt' | 'json';
  version: string;
  enabled: boolean;
  installedAt: number;
}

export interface LocalMcpServer {
  id: string;
  name: string;
  status: 'running' | 'stopped';
  command: string;
  args: string[];
  description?: string;
}

export interface DesignSystemTokens {
  name: string;
  primaryColor: string;
  accentColor: string;
  surfaceColor: string;
  displayFont: string;
  radiusScale: 'sharp' | 'balanced' | 'soft';
}

export interface MemoryItem {
  id: string;
  content: string;
  category: 'preference' | 'project' | 'workflow' | 'imported';
  sensitive?: boolean;
  updatedAt: number;
}

export interface ActiveSessionDevice {
  id: string;
  device: string;
  platform: string;
  location: string;
  signedInAt: string;
  lastActive: string;
  current?: boolean;
}

export interface BrowserActuationRule {
  id: string;
  pattern: string;
  action: 'allow' | 'deny';
}

export interface BrowsingHistoryItem {
  id: string;
  title: string;
  url: string;
  visitedAt: number;
}

export interface QuartzSettings {
  // General
  interfaceLayout: InterfaceLayout;
  localPermission: AutonomyLevel;
  remotePermission: AutonomyLevel;
  queuedMessageBehavior: QueuedMessageBehavior;
  sendKeyBehavior: SendKeyBehavior;
  // Application
  preventSleep: boolean;
  keepInBackground: boolean;
  remoteControlEnabled: boolean;
  deviceName: string;
  // Appearance
  conversationSteps: ConversationDetailLevel;
  theme: ThemeMode;
  contrast: ContrastLevel;
  fontFamily: FontFamilyChoice;
  fontSizePx: number;
  darkPreset: DarkThemePreset;
  uiZoom: number;
  // Shortcuts
  disabledShortcutIds: string[];
  // Notifications
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  soundVolume: number;
  // Models & Orchestrator
  orchestratorModelId: string;
  executorModelId: string;
  ollamaNamespace: string;
  attachNemotronLlmsTxt: boolean;
  mediaSettings: MediaGenerationSettings;
  // Browser
  openLinksIn: LinkOpenBehavior;
  downloadBehavior: DownloadExportBehavior;
  browserActuationRules: BrowserActuationRule[];
  // Plugins & Connectors
  plugins: PluginItem[];
  // Desktop App & Extensions / MCP
  storageFolderPath: string;
  trustedFolders: string[];
  browserExtensionConnected: boolean;
  installedExtensions: InstalledExtension[];
  extensionAutoUpdate: boolean;
  extensionSandboxStrict: boolean;
  mcpServers: LocalMcpServer[];
  // Capabilities
  artifactsEnabled: boolean;
  chartsDiagramsEnabled: boolean;
  createEditFilesEnabled: boolean;
  internetWhileMakingFiles: boolean;
  designSystem: DesignSystemTokens;
  browserAssistantEnabled: boolean;
  sitePermissionPolicy: SitePermissionPolicy;
  computerUseEnabled: boolean;
  unhideAppsOnFinish: boolean;
  deniedApps: string[];
  spokenLanguage: string;
  responseStyle: ResponseStyle;
  // Personalization (Instructions & Memory)
  customInstructions: string;
  searchPastChatsEnabled: boolean;
  generateMemoryEnabled: boolean;
  includeSensitiveMemory: boolean;
  memoryItems: MemoryItem[];
  // Account & Profile
  profilePhotoDataUrl: string;
  fullName: string;
  preferredName: string;
  workRole: string;
  organizationId: string;
  activeSessions: ActiveSessionDevice[];
  telemetryEnabled: boolean;
  releaseUpdatesEnabled: boolean;
}


