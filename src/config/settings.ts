import type {
  DarkThemePreset,
  FontFamilyChoice,
  QuartzSettings,
} from '../types/quartz';
import { DEFAULT_MEDIA_SETTINGS } from './mediaModels';

export interface DarkPresetMeta {
  id: DarkThemePreset;
  label: string;
  background: string;
  surface: string;
  foreground: string;
  accent: string;
}

export const DARK_THEME_PRESETS: DarkPresetMeta[] = [
  {
    id: 'midnight',
    label: 'FORGEX Obsidian',
    background: '#0B0D12',
    surface: '#0F131C',
    foreground: '#F8FAFC',
    accent: '#00D8FF',
  },
  {
    id: 'vesper',
    label: 'Slate Azure',
    background: '#0E0F12',
    surface: '#14161B',
    foreground: '#FFFFFF',
    accent: '#38BDF8',
  },
  {
    id: 'obsidian',
    label: 'Ultraviolet Void',
    background: '#07080C',
    surface: '#0D1017',
    foreground: '#FAFAFA',
    accent: '#9D4EDD',
  },
  {
    id: 'graphite',
    label: 'Cobalt Graphite',
    background: '#11151E',
    surface: '#171D29',
    foreground: '#F1F5F9',
    accent: '#2E8BFF',
  },
];

export const FONT_FAMILY_OPTIONS: Array<{
  id: FontFamilyChoice;
  label: string;
  stack: string;
}> = [
  {
    id: 'plus-jakarta',
    label: 'Plus Jakarta Sans',
    stack:
      '"Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  {
    id: 'dm-sans',
    label: 'DM Sans',
    stack: '"DM Sans", "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'system',
    label: 'System UI',
    stack: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    stack: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  },
];

export const FONT_SIZE_OPTIONS = [13, 14, 15, 16] as const;

export interface ShortcutDefinition {
  id: string;
  category: 'Navigation' | 'Panels & Editor' | 'View';
  label: string;
  description: string;
  keys: string[];
}

export const QUARTZ_SHORTCUTS: ShortcutDefinition[] = [
  {
    id: 'open_settings_search',
    category: 'Navigation',
    label: 'Open Settings & Quick Search',
    description: 'Jump directly to searchable settings and preferences.',
    keys: ['Ctrl+K', 'Ctrl+,'],
  },
  {
    id: 'open_file_search',
    category: 'Navigation',
    label: 'Open File Explorer / Code Pane',
    description: 'Open or focus the workspace file explorer and editor.',
    keys: ['Ctrl+P'],
  },
  {
    id: 'new_conversation',
    category: 'Navigation',
    label: 'New Conversation',
    description: 'Start a fresh thread in the current mode.',
    keys: ['Ctrl+Shift+L'],
  },
  {
    id: 'switch_mode_chat',
    category: 'Navigation',
    label: 'Switch to Chat Mode',
    description: 'Focus general writing, research, and conversation mode.',
    keys: ['Alt+1'],
  },
  {
    id: 'switch_mode_code',
    category: 'Navigation',
    label: 'Switch to Code Mode',
    description: 'Open Code mode with live workspace explorer and preview.',
    keys: ['Alt+2'],
  },
  {
    id: 'toggle_sidebar',
    category: 'Panels & Editor',
    label: 'Toggle Left Sidebar',
    description: 'Collapse or expand the desktop mode navigation rail.',
    keys: ['Ctrl+B'],
  },
  {
    id: 'toggle_code_pane',
    category: 'Panels & Editor',
    label: 'Toggle Side Code Panel',
    description: 'Show or hide the code explorer, editor, and preview pane.',
    keys: ['Ctrl+Shift+B'],
  },
  {
    id: 'toggle_tools_drawer',
    category: 'Panels & Editor',
    label: 'Toggle Tools & Drive Drawer',
    description: 'Open TradeMath, Drive context, and diagnostics drawer.',
    keys: ['Ctrl+Shift+T'],
  },
  {
    id: 'zoom_in',
    category: 'View',
    label: 'Zoom In',
    description: 'Increase workspace text and control scale.',
    keys: ['Ctrl+='],
  },
  {
    id: 'zoom_out',
    category: 'View',
    label: 'Zoom Out',
    description: 'Decrease workspace text and control scale.',
    keys: ['Ctrl+-'],
  },
  {
    id: 'reset_zoom',
    category: 'View',
    label: 'Reset Zoom',
    description: 'Restore default 100% workspace scale.',
    keys: ['Ctrl+0'],
  },
];

export const SPOKEN_LANGUAGE_OPTIONS = [
  { code: 'en-US', label: 'English' },
  { code: 'es-ES', label: 'Spanish' },
  { code: 'fr-FR', label: 'French' },
  { code: 'de-DE', label: 'German' },
  { code: 'ja-JP', label: 'Japanese' },
  { code: 'ur-PK', label: 'Urdu' },
  { code: 'ar-SA', label: 'Arabic' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'zh-CN', label: 'Chinese' },
] as const;

export const RESPONSE_STYLE_OPTIONS = [
  { id: 'balanced', label: 'Balanced', hint: 'Clear, structured everyday tone' },
  { id: 'concise', label: 'Concise', hint: 'Short, direct answers with minimal filler' },
  { id: 'mellow', label: 'Mellow', hint: 'Calm, thoughtful conversational style' },
  { id: 'technical', label: 'Technical', hint: 'Precise engineering depth and terminology' },
  { id: 'creative', label: 'Creative', hint: 'Expressive prose and vivid storytelling' },
] as const;

export const WORK_ROLE_OPTIONS = [
  'Software engineer',
  'Founder',
  'Researcher',
  'Scientist',
  'Student',
  'Writer',
  'Designer',
  'Educator',
  'Consultant',
  'Healthcare',
  'Legal',
  'Other',
] as const;

export const MEMORY_IMPORT_PROMPT = `Export a concise bulleted list of my preferences, current projects, preferred tech stack, and communication style that I should bring into my new FORGEX v1.0 workspace. Keep each memory to one clear sentence.`;

export const DEFAULT_QUARTZ_SETTINGS: QuartzSettings = {
  interfaceLayout: 'engineering',
  localPermission: 'turbo',
  remotePermission: 'turbo',
  queuedMessageBehavior: 'queue',
  sendKeyBehavior: 'enter',
  preventSleep: false,
  keepInBackground: true,
  remoteControlEnabled: false,
  deviceName: 'FORGEX-Workstation',
  conversationSteps: 'default',
  theme: 'dark',
  contrast: 'default',
  fontFamily: 'plus-jakarta',
  fontSizePx: 14,
  darkPreset: 'midnight',
  uiZoom: 100,
  disabledShortcutIds: [],
  notificationsEnabled: false,
  soundEnabled: false,
  soundVolume: 75,
  orchestratorModelId: 'Forgecore-Pulsar9',
  executorModelId: 'Forgecore-Spark-1',
  ollamaNamespace: '',
  attachNemotronLlmsTxt: true,
  mediaSettings: DEFAULT_MEDIA_SETTINGS,
  openLinksIn: 'external',
  downloadBehavior: 'json_bundle',
  browserActuationRules: [
    { id: 'rule-official', pattern: 'threadforgeofficial.com', action: 'allow' },
    { id: 'rule-live', pattern: 'threadforge.live', action: 'allow' },
    { id: 'rule-cloud', pattern: 'threadforge.cloud', action: 'allow' },
    { id: 'rule-local', pattern: 'localhost:11434', action: 'allow' },
  ],
  plugins: [
    {
      id: 'quartz-browser',
      name: 'FORGEX in Browser',
      vendor: 'Threadforge Inc.',
      category: 'connector',
      description: 'Read tabs, inspect DOM trees, and automate approved browser workflows.',
      transportLabel: 'Included · Local MCP server',
      active: true,
      builtIn: true,
    },
    {
      id: 'figma',
      name: 'Figma',
      vendor: 'Figma',
      category: 'connector',
      description: 'Inspect design frames, tokens, and component specs directly in workspace sessions.',
      transportLabel: 'Connector · By Figma',
      active: true,
    },
    {
      id: 'forgecore-5size',
      name: 'forgecore-5size',
      vendor: 'ThreadForge Local',
      category: 'connector',
      description: 'Local Forgecore MCP gateway bridging workspace tools and model inference.',
      transportLabel: 'Local dev · Local MCP server',
      active: true,
      localDev: true,
    },
    {
      id: 'github',
      name: 'GitHub',
      vendor: 'ThreadForge',
      category: 'connector',
      description: 'Browse repositories, pull requests, diffs, and release workflows.',
      transportLabel: 'Built-in integration',
      active: true,
      builtIn: true,
    },
    {
      id: 'godaddy',
      name: 'GoDaddy',
      vendor: 'GoDaddy',
      category: 'connector',
      description: 'Inspect DNS records, domains, and TLS routing for production sites.',
      transportLabel: 'Connector · By GoDaddy',
      active: true,
    },
    {
      id: 'microsoft-learn',
      name: 'Microsoft Learn',
      vendor: 'Microsoft',
      category: 'connector',
      description: 'Search official cloud, TypeScript, and platform documentation.',
      transportLabel: 'Connector · By Microsoft',
      active: true,
    },
    {
      id: 'terraform',
      name: 'Terraform',
      vendor: 'HashiCorp / MCP',
      category: 'connector',
      description: 'Validate HCL modules, infrastructure plans, and provider schemas.',
      transportLabel: 'Local MCP server',
      active: true,
    },
    {
      id: 'skill-code-audit',
      name: 'Release Preflight Skill',
      vendor: 'ThreadForge',
      category: 'skill',
      description: 'Deterministic verification checklist for Android AAB, TLS, and secret hygiene.',
      transportLabel: 'Skill · Built-in',
      active: true,
      builtIn: true,
    },
    {
      id: 'open-montage',
      name: 'Open Montage',
      vendor: 'FORGEX Studio',
      category: 'skill',
      description: 'Timeline-driven video assembly, transitions, audio pacing, and WebM/FFmpeg exports.',
      transportLabel: 'Skill · Video & Montage',
      active: true,
      builtIn: true,
    },
    {
      id: 'nvidia-blueprints',
      name: 'NVIDIA Blueprints & NIM',
      vendor: 'NVIDIA / FORGEX',
      category: 'connector',
      description: 'Enterprise RAG ingestion, semantic retrieval, guardrails, and Nemotron orchestration.',
      transportLabel: 'Built-in · Enterprise RAG',
      active: true,
      builtIn: true,
    },
    {
      id: 'hyperframes',
      name: 'Hyperframes',
      vendor: 'FORGEX Motion',
      category: 'skill',
      description: 'Frame-accurate motion graphics, kinetic typography, and deterministic render curves.',
      transportLabel: 'Skill · Motion Graphics',
      active: true,
      builtIn: true,
    },
    {
      id: 'threejs-engine',
      name: 'Three.js 3D Studio',
      vendor: 'Three.js / WebGL',
      category: 'skill',
      description: 'Interactive 3D viewports, PBR lighting rigs, shaders, and procedural scenes.',
      transportLabel: 'Skill · 3D & WebGL',
      active: true,
      builtIn: true,
    },
    {
      id: 'gsap-motion',
      name: 'GSAP Choreography',
      vendor: 'GSAP / FORGEX',
      category: 'skill',
      description: 'GPU-composited timelines, scroll interactions, and reduced-motion animations.',
      transportLabel: 'Skill · Web Animation',
      active: true,
      builtIn: true,
    },
    {
      id: 'design-dna',
      name: 'Design DNA',
      vendor: 'FORGEX Design',
      category: 'skill',
      description: 'Domain-native typography, 60-30-10 color balance, and WCAG AA component systems.',
      transportLabel: 'Skill · UI/UX Systems',
      active: true,
      builtIn: true,
    },
    {
      id: 'impeccable',
      name: 'Impeccable UI',
      vendor: 'FORGEX Design',
      category: 'skill',
      description: 'Anti-clutter editorial hierarchy, zero-pill restraint, and responsive polish.',
      transportLabel: 'Skill · Frontend Craft',
      active: true,
      builtIn: true,
    },
    {
      id: 'chatterbox-voice',
      name: 'Chatterbox Voice',
      vendor: 'FORGEX Audio',
      category: 'skill',
      description: 'Expressive neural voice synthesis scripts, pacing cues, and narration workflows.',
      transportLabel: 'Skill · Audio & Voice',
      active: true,
      builtIn: true,
    },
    {
      id: 'unreal-claude',
      name: 'Unreal Claude',
      vendor: 'FORGEX 3D / Games',
      category: 'skill',
      description: 'Game loop architecture, Blueprints/C++ scripting, and 3D level tooling.',
      transportLabel: 'Skill · Game Dev',
      active: true,
      builtIn: true,
    },
    {
      id: 'superpowers',
      name: 'Superpowers',
      vendor: 'FORGEX Agentic',
      category: 'skill',
      description: 'Multi-step engineering plans, surgical file diffs, and self-verifying execution.',
      transportLabel: 'Skill · Agentic Core',
      active: true,
      builtIn: true,
    },
    {
      id: 'hallmark',
      name: 'Hallmark QA',
      vendor: 'FORGEX Verify',
      category: 'skill',
      description: 'Automated edge-case checks, type safety audits, and security verification.',
      transportLabel: 'Skill · Quality Gate',
      active: true,
      builtIn: true,
    },
    {
      id: 'coolify',
      name: 'Coolify Deploy',
      vendor: 'Coolify / Self-Host',
      category: 'connector',
      description: 'Docker Compose stacks, reverse-proxy TLS, and self-hosted rollout workflows.',
      transportLabel: 'Built-in · Deployment',
      active: false,
      builtIn: true,
    },
    {
      id: 'astryx',
      name: 'Astryx Orchestrator',
      vendor: 'Astryx',
      category: 'connector',
      description: 'Resilient API choreography, workflow automation, and runtime observability.',
      transportLabel: 'Built-in · Automation',
      active: false,
      builtIn: true,
    },
    {
      id: 'cloudflare',
      name: 'Cloudflare Developer Platform',
      vendor: 'Cloudflare',
      category: 'connector',
      description: 'Manage Workers, Pages, DNS routes, and Full (strict) TLS rules.',
      transportLabel: 'Connector · By Cloudflare',
      active: false,
    },
    {
      id: 'cloudinary',
      name: 'Cloudinary',
      vendor: 'Cloudinary',
      category: 'connector',
      description: 'Optimize media pipelines, responsive image transforms, and asset storage.',
      transportLabel: 'Connector · By Cloudinary',
      active: false,
    },
    {
      id: 'control-plane',
      name: 'Control Plane',
      vendor: 'Control Plane Corp',
      category: 'connector',
      description: 'Coordinate multi-cloud workloads and container rollout health.',
      transportLabel: 'Connector · By Control Plane',
      active: false,
    },
    {
      id: 'descript',
      name: 'Descript',
      vendor: 'Descript',
      category: 'connector',
      description: 'Transcribe, edit, and summarize podcast and video scripts.',
      transportLabel: 'Connector · By Descript',
      active: false,
    },
    {
      id: 'framer',
      name: 'Framer',
      vendor: 'Framer',
      category: 'connector',
      description: 'Sync landing page components and CMS collections.',
      transportLabel: 'Connector · By Framer',
      active: false,
    },
    {
      id: 'gmail',
      name: 'Gmail',
      vendor: 'Google',
      category: 'connector',
      description: 'Draft messages and search workspace email threads on demand.',
      transportLabel: 'Connector · By Google',
      active: false,
    },
    {
      id: 'pdf-viewer',
      name: 'PDF Viewer',
      vendor: 'MCP Community',
      category: 'connector',
      description: 'Extract structured tables, text, and citations from local PDF documents.',
      transportLabel: 'Connector · MCP Community',
      active: false,
    },
    {
      id: 'supabase',
      name: 'Supabase',
      vendor: 'Supabase',
      category: 'connector',
      description: 'Inspect Postgres schemas, edge functions, and RLS policies.',
      transportLabel: 'Connector · By Supabase',
      active: false,
    },
    {
      id: 'mailerlite',
      name: 'MailerLite',
      vendor: 'MailerLite',
      category: 'connector',
      description: 'Manage newsletter drafts and subscriber campaign metrics.',
      transportLabel: 'Connector · By MailerLite',
      active: false,
      statusNote: 'Reconnect when needed',
    },
  ],
  storageFolderPath: '~/.threadforge/forgex-workspace',
  trustedFolders: ['(OFFICIAL)/', 'forgex-mobile/', 'forgecore-kernel/'],
  browserExtensionConnected: true,
  installedExtensions: [],
  extensionAutoUpdate: true,
  extensionSandboxStrict: true,
  mcpServers: [
    {
      id: 'mcp-forgecore-5size',
      name: 'forgecore-5size',
      status: 'running',
      command: 'node',
      args: ['~/.threadforge/forgecore-gateway/forgecore-mcp-stdio.mjs'],
      description: 'Local Forgecore gateway & multi-tier inference MCP bridge.',
    },
  ],
  artifactsEnabled: true,
  chartsDiagramsEnabled: true,
  createEditFilesEnabled: true,
  internetWhileMakingFiles: false,
  designSystem: {
    name: 'FORGEX Obsidian System',
    primaryColor: '#00D8FF',
    accentColor: '#7B2CBF',
    surfaceColor: '#0B0D12',
    displayFont: 'Space Grotesk',
    radiusScale: 'balanced',
  },
  browserAssistantEnabled: true,
  sitePermissionPolicy: 'trusted_only',
  computerUseEnabled: false,
  unhideAppsOnFinish: true,
  deniedApps: [],
  spokenLanguage: 'en-US',
  responseStyle: 'balanced',
  customInstructions: '',
  searchPastChatsEnabled: true,
  generateMemoryEnabled: true,
  includeSensitiveMemory: false,
  memoryItems: [
    {
      id: 'mem-forgex-stack',
      content: 'Prefer crisp, production-ready TypeScript, obsidian-cyan UI clarity, and direct execution.',
      category: 'preference',
      updatedAt: Date.now() - 86400000,
    },
  ],
  profilePhotoDataUrl: '',
  fullName: 'Bilal',
  preferredName: 'Bilal',
  workRole: 'Software engineer',
  organizationId: '309fa764-601e-4261-bda9-be28f8d30092',
  activeSessions: [
    {
      id: 'sess-current',
      device: 'FORGEX v1.0 Web Studio (This Browser)',
      platform: 'Web',
      location: 'Local Session',
      signedInAt: 'Active now',
      lastActive: 'Just now',
      current: true,
    },
    {
      id: 'sess-android',
      device: 'FORGEX v1.0 Companion (Android)',
      platform: 'Android',
      location: 'Mobile Companion',
      signedInAt: 'Recent',
      lastActive: 'Synced',
    },
  ],
  telemetryEnabled: false,
  releaseUpdatesEnabled: false,
};

export function playCompletionChime(volumePercent: number): void {
  if (typeof window === 'undefined') return;
  const clamped = Math.max(0, Math.min(100, volumePercent)) / 100;
  if (clamped <= 0) return;

  try {
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14 * clamped, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    gain.connect(ctx.destination);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now); // D5
    osc1.frequency.setValueAtTime(880, now + 0.11); // A5
    osc1.connect(gain);
    osc1.start(now);
    osc1.stop(now + 0.34);

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 450);
  } catch {
    // Ignore autoplay restriction errors
  }
}

export function triggerAgentNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (window.Notification.permission !== 'granted') return;
  try {
    new window.Notification(title, {
      body: body.slice(0, 140),
      silent: true,
    });
  } catch {
    // Ignore browser notification constraints
  }
}
