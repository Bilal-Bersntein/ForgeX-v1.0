import type {
  ModelCatalogEntry,
  ModelPricingTier,
  ProviderId,
  ProviderStatusSummary,
  ReasoningDepth,
  VaultProviderId,
} from '../types/quartz';

export const NEMOTRON_LLMS_TXT_URL =
  'https://openrouter.ai/nvidia/nemotron-3.5-lightning/llms.txt';

export const OPENROUTER_MODELS: ModelCatalogEntry[] = [
  {
    id: 'nvidia/nemotron-3.5-lightning:free',
    label: 'NVIDIA: Nemotron 3.5 Lightning (Free)',
    provider: 'openrouter',
    pricingTier: 'free',
    contextWindow: '256K',
    capabilities: ['chat', 'code', 'reasoning', 'agentic', 'llms.txt'],
    costHint: '$0.00 · OpenRouter Free Tier',
    requiresKeyEnv: 'OPENROUTER_API_KEY',
    vaultProvider: 'openrouter',
    llmsTxtUrl: NEMOTRON_LLMS_TXT_URL,
    summary:
      'Ultra-fast NVIDIA Nemotron 3.5 Lightning via OpenRouter free tier with built-in llms.txt reference support',
    supportsCode: true,
    supportsReasoning: true,
    featured: true,
  },
  {
    id: 'nvidia/nemotron-3.5-lightning',
    label: 'NVIDIA: Nemotron 3.5 Lightning',
    provider: 'openrouter',
    pricingTier: 'paid-frontier',
    contextWindow: '256K',
    capabilities: ['chat', 'code', 'reasoning', 'agentic', 'tools', 'llms.txt'],
    costHint: 'OpenRouter credits · High throughput SLA',
    requiresKeyEnv: 'OPENROUTER_API_KEY',
    vaultProvider: 'openrouter',
    llmsTxtUrl: NEMOTRON_LLMS_TXT_URL,
    summary:
      'Full-throughput production NVIDIA Nemotron 3.5 Lightning on OpenRouter with higher rate limits and llms.txt spec',
    supportsCode: true,
    supportsReasoning: true,
    featured: true,
  },
  {
    id: 'deepseek/deepseek-r1-0528:free',
    label: 'DeepSeek R1 (OpenRouter Free)',
    provider: 'openrouter',
    pricingTier: 'free',
    contextWindow: '164K',
    capabilities: ['reasoning', 'code', 'research'],
    costHint: '$0.00 · OpenRouter Free Tier',
    requiresKeyEnv: 'OPENROUTER_API_KEY',
    vaultProvider: 'openrouter',
    summary: 'Open-weights frontier reasoning model via OpenRouter free tier',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'qwen/qwen3-coder:free',
    label: 'Qwen3 Coder 480B (OpenRouter Free)',
    provider: 'openrouter',
    pricingTier: 'free',
    contextWindow: '262K',
    capabilities: ['code', 'agentic', 'diffs'],
    costHint: '$0.00 · OpenRouter Free Tier',
    requiresKeyEnv: 'OPENROUTER_API_KEY',
    vaultProvider: 'openrouter',
    summary: 'Agentic multi-file coding and refactoring specialist on OpenRouter free tier',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'meta-llama/llama-3.3-70b-instruct:free',
    label: 'Llama 3.3 70B Instruct (Free)',
    provider: 'openrouter',
    pricingTier: 'free',
    contextWindow: '128K',
    capabilities: ['chat', 'writing', 'code'],
    costHint: '$0.00 · OpenRouter Free Tier',
    requiresKeyEnv: 'OPENROUTER_API_KEY',
    vaultProvider: 'openrouter',
    summary: 'Balanced open-weights general writing and instruction model via OpenRouter',
    supportsCode: true,
    supportsReasoning: false,
  },
  {
    id: 'anthropic/claude-sonnet-4.5',
    label: 'Claude Sonnet 4.5 (via OpenRouter)',
    provider: 'openrouter',
    pricingTier: 'paid-frontier',
    contextWindow: '200K',
    capabilities: ['code', 'reasoning', 'agentic', 'writing'],
    costHint: 'Paid OpenRouter credits required',
    requiresKeyEnv: 'OPENROUTER_API_KEY',
    vaultProvider: 'openrouter',
    summary: 'Frontier coding and long-horizon reasoning routed through OpenRouter',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'openai/gpt-5',
    label: 'GPT-5 (via OpenRouter)',
    provider: 'openrouter',
    pricingTier: 'paid-frontier',
    contextWindow: '400K',
    capabilities: ['chat', 'code', 'reasoning', 'research'],
    costHint: 'Paid OpenRouter credits required',
    requiresKeyEnv: 'OPENROUTER_API_KEY',
    vaultProvider: 'openrouter',
    summary: 'OpenAI flagship reasoning model routed through OpenRouter unified API',
    supportsCode: true,
    supportsReasoning: true,
  },
];

export const NVIDIA_NIM_MODELS: ModelCatalogEntry[] = [
  {
    id: 'nvidia/nemotron-3.5-lightning',
    label: 'NVIDIA NIM: Nemotron 3.5 Lightning',
    provider: 'nvidia',
    pricingTier: 'free',
    contextWindow: '256K',
    capabilities: ['chat', 'code', 'reasoning', 'agentic', 'llms.txt'],
    costHint: 'NVIDIA NIM free dev credits / API key',
    requiresKeyEnv: 'NVIDIA_API_KEY',
    vaultProvider: 'nvidia',
    llmsTxtUrl: NEMOTRON_LLMS_TXT_URL,
    summary: 'Direct NVIDIA NIM inference endpoint for Nemotron 3.5 Lightning (ultra-low latency)',
    supportsCode: true,
    supportsReasoning: true,
    featured: true,
  },
  {
    id: 'nvidia/llama-3.3-nemotron-super-49b-v1',
    label: 'NVIDIA NIM: Nemotron Super 49B',
    provider: 'nvidia',
    pricingTier: 'free',
    contextWindow: '128K',
    capabilities: ['reasoning', 'code', 'agentic'],
    costHint: 'NVIDIA NIM API key',
    requiresKeyEnv: 'NVIDIA_API_KEY',
    vaultProvider: 'nvidia',
    summary: 'High-efficiency NVIDIA Nemotron reasoning model hosted on NVIDIA NIM',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'nvidia/llama-3.1-nemotron-ultra-253b-v1',
    label: 'NVIDIA NIM: Nemotron Ultra 253B',
    provider: 'nvidia',
    pricingTier: 'paid-frontier',
    contextWindow: '128K',
    capabilities: ['reasoning', 'research', 'code', 'agentic'],
    costHint: 'NVIDIA Enterprise / NIM credits',
    requiresKeyEnv: 'NVIDIA_API_KEY',
    vaultProvider: 'nvidia',
    summary: 'Flagship 253B NVIDIA reasoning powerhouse for architecture and scientific research',
    supportsCode: true,
    supportsReasoning: true,
  },
];

export const OPENAI_MODELS: ModelCatalogEntry[] = [
  {
    id: 'gpt-4.1-mini',
    label: 'GPT-4.1 Mini',
    provider: 'openai',
    pricingTier: 'paid-frontier',
    contextWindow: '1M',
    capabilities: ['chat', 'code', 'tools', 'fast'],
    costHint: 'OpenAI API key · Low cost',
    requiresKeyEnv: 'OPENAI_API_KEY',
    vaultProvider: 'openai',
    summary: 'Fast 1M-context OpenAI model for interactive coding and structured extraction',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'gpt-5',
    label: 'GPT-5',
    provider: 'openai',
    pricingTier: 'paid-frontier',
    contextWindow: '400K',
    capabilities: ['chat', 'code', 'reasoning', 'research', 'agentic'],
    costHint: 'Paid OpenAI API credits required',
    requiresKeyEnv: 'OPENAI_API_KEY',
    vaultProvider: 'openai',
    summary: 'OpenAI frontier reasoning and software engineering model',
    supportsCode: true,
    supportsReasoning: true,
    featured: true,
  },
  {
    id: 'o3',
    label: 'OpenAI o3',
    provider: 'openai',
    pricingTier: 'paid-frontier',
    contextWindow: '200K',
    capabilities: ['reasoning', 'research', 'code', 'math'],
    costHint: 'Paid OpenAI API credits required',
    requiresKeyEnv: 'OPENAI_API_KEY',
    vaultProvider: 'openai',
    summary: 'Deep multi-step reasoning model for complex systems debugging and math',
    supportsCode: true,
    supportsReasoning: true,
  },
];

export const ANTHROPIC_MODELS: ModelCatalogEntry[] = [
  {
    id: 'claude-sonnet-4-5',
    label: 'Claude Sonnet 4.5',
    provider: 'anthropic',
    pricingTier: 'paid-frontier',
    contextWindow: '200K',
    capabilities: ['code', 'agentic', 'writing', 'reasoning'],
    costHint: 'Paid Anthropic API credits required',
    requiresKeyEnv: 'ANTHROPIC_API_KEY',
    vaultProvider: 'anthropic',
    summary: 'Anthropic flagship developer & agentic coding model with crisp precision',
    supportsCode: true,
    supportsReasoning: true,
    featured: true,
  },
  {
    id: 'claude-opus-4-1',
    label: 'Claude Opus 4.1',
    provider: 'anthropic',
    pricingTier: 'paid-frontier',
    contextWindow: '200K',
    capabilities: ['reasoning', 'architecture', 'research', 'code'],
    costHint: 'Paid Anthropic API credits required',
    requiresKeyEnv: 'ANTHROPIC_API_KEY',
    vaultProvider: 'anthropic',
    summary: 'Heavyweight Anthropic frontier model for architecture audits and long-horizon planning',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'claude-haiku-4-5',
    label: 'Claude Haiku 4.5',
    provider: 'anthropic',
    pricingTier: 'paid-frontier',
    contextWindow: '200K',
    capabilities: ['chat', 'code', 'fast'],
    costHint: 'Paid Anthropic API key · Fast tier',
    requiresKeyEnv: 'ANTHROPIC_API_KEY',
    vaultProvider: 'anthropic',
    summary: 'Near-instant Anthropic assistant for fast code edits and lightweight automation',
    supportsCode: true,
    supportsReasoning: false,
  },
];

export const GEMINI_MODELS: ModelCatalogEntry[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Free Tier)',
    provider: 'gemini',
    pricingTier: 'free',
    contextWindow: '1M',
    capabilities: ['chat', 'code', 'reasoning', 'web-grounding'],
    costHint: '$0.00 · Gemini Free Tier',
    requiresKeyEnv: 'GEMINI_API_KEY',
    vaultProvider: 'gemini',
    summary: 'Hosted Gemini free-tier flagship with live streaming and Google Search grounding',
    supportsCode: true,
    supportsReasoning: true,
    featured: true,
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite (Free Tier)',
    provider: 'gemini',
    pricingTier: 'free',
    contextWindow: '1M',
    capabilities: ['chat', 'code', 'fast', 'web-grounding'],
    costHint: '$0.00 · Gemini Free Tier',
    requiresKeyEnv: 'GEMINI_API_KEY',
    vaultProvider: 'gemini',
    summary: 'High-speed free-tier Gemini model with resilient multi-pool failover',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon (Paid Frontier)',
    provider: 'gemini',
    pricingTier: 'paid-frontier',
    contextWindow: '1M',
    capabilities: ['reasoning', 'code', 'research', 'agentic'],
    costHint: 'Paid Gemini API key required',
    requiresKeyEnv: 'GEMINI_API_KEY',
    vaultProvider: 'gemini',
    summary: 'Paid frontier Gemini reasoning model unlocked when a paid Gemini API key is configured in the Vault',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon (Paid Frontier)',
    provider: 'gemini',
    pricingTier: 'paid-frontier',
    contextWindow: '2M',
    capabilities: ['reasoning', 'architecture', 'code', 'research'],
    costHint: 'Paid Gemini API key required',
    requiresKeyEnv: 'GEMINI_API_KEY',
    vaultProvider: 'gemini',
    summary: 'Flagship deep-reasoning Gemini model unlocked with a paid Gemini API key in the Vault',
    supportsCode: true,
    supportsReasoning: true,
  },
];

export const FORGECORE_MODELS: ModelCatalogEntry[] = [
  {
    id: 'Forgecore-Pulsar9',
    label: 'Forgecore-Pulsar9',
    provider: 'forgecore',
    pricingTier: 'free',
    contextWindow: '256K',
    capabilities: ['chat', 'code', 'reasoning', 'agentic'],
    costHint: 'Built-in Forgecore / Cloud Adapter',
    tier: 5,
    summary: 'Tier 5 flagship reasoning, architecture, and deep synthesis',
    supportsCode: true,
    supportsReasoning: true,
    featured: true,
  },
  {
    id: 'Forgecore-Titanium',
    label: 'Forgecore-Titanium',
    provider: 'forgecore',
    pricingTier: 'free',
    contextWindow: '256K',
    capabilities: ['code', 'diffs', 'reasoning'],
    costHint: 'Built-in Forgecore / Cloud Adapter',
    tier: 5,
    summary: 'Tier 5 heavyweight systems engineering and multi-file coding',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'Forgecore-Titan1',
    label: 'Forgecore-Titan1',
    provider: 'forgecore',
    pricingTier: 'free',
    contextWindow: '128K',
    capabilities: ['code', 'reasoning', 'review'],
    costHint: 'Built-in Forgecore / Cloud Adapter',
    tier: 4,
    summary: 'Tier 4 high-throughput software design, refactoring, and review',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'Forgecore-Genesis1',
    label: 'Forgecore-Genesis1',
    provider: 'forgecore',
    pricingTier: 'free',
    contextWindow: '128K',
    capabilities: ['writing', 'chat', 'visual-specs'],
    costHint: 'Built-in Forgecore / Cloud Adapter',
    tier: 4,
    summary: 'Tier 4 long-form writing, editorial craft, and visual specs',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'Forgecore-Thor-1',
    label: 'Forgecore-Thor-1',
    provider: 'forgecore',
    pricingTier: 'free',
    contextWindow: '128K',
    capabilities: ['chat', 'code', 'planning'],
    costHint: 'Built-in Forgecore / Cloud Adapter',
    tier: 3,
    summary: 'Tier 3 balanced everyday chat, planning, and full-stack coding',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'Forgecore-Ronin-1',
    label: 'Forgecore-Ronin-1',
    provider: 'forgecore',
    pricingTier: 'free',
    contextWindow: '128K',
    capabilities: ['code', 'debugging', 'diffs'],
    costHint: 'Built-in Forgecore / Cloud Adapter',
    tier: 3,
    summary: 'Tier 3 autonomous debugging, diffs, and test generation',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'Forgecore-Spark-1',
    label: 'Forgecore-Spark-1',
    provider: 'forgecore',
    pricingTier: 'free',
    contextWindow: '64K',
    capabilities: ['chat', 'code', 'fast'],
    costHint: 'Built-in Forgecore / Cloud Adapter',
    tier: 2,
    summary: 'Tier 2 fast interactive coding and concise answers',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'Forgecore-Spark-0',
    label: 'Forgecore-Spark-0',
    provider: 'forgecore',
    pricingTier: 'free',
    contextWindow: '32K',
    capabilities: ['chat', 'fast'],
    costHint: 'Built-in Forgecore / Cloud Adapter',
    tier: 1,
    summary: 'Tier 1 ultra-low-latency edge and quick draft model',
    supportsCode: true,
    supportsReasoning: false,
  },
  {
    id: 'Forgecore-Tier-5',
    label: 'Forgecore Tier 5 (Auto Flagship)',
    provider: 'forgecore',
    pricingTier: 'free',
    contextWindow: '256K',
    capabilities: ['reasoning', 'code', 'agentic'],
    costHint: 'Built-in Auto-Tier',
    tier: 5,
    summary: 'Automatic Tier 5 routing (Pulsar9 / Titanium class)',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'Forgecore-Tier-4',
    label: 'Forgecore Tier 4 (Auto Pro)',
    provider: 'forgecore',
    pricingTier: 'free',
    contextWindow: '128K',
    capabilities: ['code', 'writing', 'reasoning'],
    costHint: 'Built-in Auto-Tier',
    tier: 4,
    summary: 'Automatic Tier 4 routing (Titan1 / Genesis1 class)',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'Forgecore-Tier-3',
    label: 'Forgecore Tier 3 (Auto Balanced)',
    provider: 'forgecore',
    pricingTier: 'free',
    contextWindow: '128K',
    capabilities: ['chat', 'code'],
    costHint: 'Built-in Auto-Tier',
    tier: 3,
    summary: 'Automatic Tier 3 routing (Thor-1 / Ronin-1 class)',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'Forgecore-Tier-2',
    label: 'Forgecore Tier 2 (Auto Fast)',
    provider: 'forgecore',
    pricingTier: 'free',
    contextWindow: '64K',
    capabilities: ['chat', 'fast'],
    costHint: 'Built-in Auto-Tier',
    tier: 2,
    summary: 'Automatic Tier 2 routing (Spark-1 class)',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'Forgecore-Tier-1',
    label: 'Forgecore Tier 1 (Auto Lite)',
    provider: 'forgecore',
    pricingTier: 'free',
    contextWindow: '32K',
    capabilities: ['chat', 'fast'],
    costHint: 'Built-in Auto-Tier',
    tier: 1,
    summary: 'Automatic Tier 1 routing (Spark-0 edge class)',
    supportsCode: true,
    supportsReasoning: false,
  },
];

export const OLLAMA_LOCAL_DEFAULTS: ModelCatalogEntry[] = [
  {
    id: 'qwen2.5-coder:14b',
    label: 'qwen2.5-coder:14b',
    provider: 'ollama_local',
    pricingTier: 'local',
    contextWindow: '128K',
    capabilities: ['code', 'diffs', 'local'],
    costHint: '$0.00 · Local Ollama',
    vaultProvider: 'ollama',
    summary: 'Local Ollama coding model (http://localhost:11434)',
    supportsCode: true,
    supportsReasoning: true,
    localOnly: true,
  },
  {
    id: 'llama3.2',
    label: 'llama3.2',
    provider: 'ollama_local',
    pricingTier: 'local',
    contextWindow: '128K',
    capabilities: ['chat', 'writing', 'local'],
    costHint: '$0.00 · Local Ollama',
    vaultProvider: 'ollama',
    summary: 'Local Ollama general chat & writing ($0.0000)',
    supportsCode: true,
    supportsReasoning: false,
    localOnly: true,
  },
  {
    id: 'deepseek-r1:8b',
    label: 'deepseek-r1:8b',
    provider: 'ollama_local',
    pricingTier: 'local',
    contextWindow: '64K',
    capabilities: ['reasoning', 'code', 'local'],
    costHint: '$0.00 · Local Ollama',
    vaultProvider: 'ollama',
    summary: 'Local Ollama step-by-step reasoning ($0.0000)',
    supportsCode: true,
    supportsReasoning: true,
    localOnly: true,
  },
  {
    id: 'codellama:13b',
    label: 'codellama:13b',
    provider: 'ollama_local',
    pricingTier: 'local',
    contextWindow: '16K',
    capabilities: ['code', 'local'],
    costHint: '$0.00 · Local Ollama',
    vaultProvider: 'ollama',
    summary: 'Local Ollama refactoring & diff engine ($0.0000)',
    supportsCode: true,
    supportsReasoning: false,
    localOnly: true,
  },
  {
    id: 'mistral',
    label: 'mistral',
    provider: 'ollama_local',
    pricingTier: 'local',
    contextWindow: '32K',
    capabilities: ['chat', 'fast', 'local'],
    costHint: '$0.00 · Local Ollama',
    vaultProvider: 'ollama',
    summary: 'Fast local Ollama assistant ($0.0000)',
    supportsCode: true,
    supportsReasoning: false,
    localOnly: true,
  },
];

export const OLLAMA_CLOUD_MODELS: ModelCatalogEntry[] = [
  {
    id: 'qwen3-coder:480b',
    label: 'qwen3-coder:480b',
    provider: 'ollama_cloud',
    pricingTier: 'paid-frontier',
    contextWindow: '256K',
    capabilities: ['code', 'agentic', 'reasoning'],
    costHint: 'OLLAMA_API_KEY required',
    requiresKeyEnv: 'OLLAMA_API_KEY',
    vaultProvider: 'ollama',
    summary: 'Ollama Cloud coding specialist (https://ollama.com/api)',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'deepseek-v3.1:671b',
    label: 'deepseek-v3.1:671b',
    provider: 'ollama_cloud',
    pricingTier: 'paid-frontier',
    contextWindow: '128K',
    capabilities: ['reasoning', 'research', 'code'],
    costHint: 'OLLAMA_API_KEY required',
    requiresKeyEnv: 'OLLAMA_API_KEY',
    vaultProvider: 'ollama',
    summary: 'Ollama Cloud deep reasoning & synthesis',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'gpt-oss:120b',
    label: 'gpt-oss:120b',
    provider: 'ollama_cloud',
    pricingTier: 'free',
    contextWindow: '128K',
    capabilities: ['chat', 'code', 'reasoning'],
    costHint: 'Ollama Cloud API key (free/pro quota)',
    requiresKeyEnv: 'OLLAMA_API_KEY',
    vaultProvider: 'ollama',
    summary: 'Ollama Cloud open-weights flagship',
    supportsCode: true,
    supportsReasoning: true,
  },
  {
    id: 'kimi-k2:1t',
    label: 'kimi-k2:1t',
    provider: 'ollama_cloud',
    pricingTier: 'paid-frontier',
    contextWindow: '256K',
    capabilities: ['code', 'agentic', 'research'],
    costHint: 'OLLAMA_API_KEY required',
    requiresKeyEnv: 'OLLAMA_API_KEY',
    vaultProvider: 'ollama',
    summary: 'Ollama Cloud long-context engineering',
    supportsCode: true,
    supportsReasoning: true,
  },
];

export const LOCAL_FALLBACK_MODELS: ModelCatalogEntry[] = [
  {
    id: 'quartz-local-fallback',
    label: 'FORGEX Offline Inspector',
    provider: 'local_fallback',
    pricingTier: 'local',
    contextWindow: 'Local',
    capabilities: ['offline', 'workspace-audit'],
    costHint: '$0.00 · Deterministic Local',
    summary: 'Zero-network local workspace inspector and deterministic tool runner ($0.0000)',
    supportsCode: true,
    supportsReasoning: false,
    localOnly: true,
  },
];

export const BUILTIN_MODEL_CATALOG: ModelCatalogEntry[] = [
  ...OPENROUTER_MODELS,
  ...NVIDIA_NIM_MODELS,
  ...GEMINI_MODELS,
  ...OPENAI_MODELS,
  ...ANTHROPIC_MODELS,
  ...FORGECORE_MODELS,
  ...OLLAMA_LOCAL_DEFAULTS,
  ...OLLAMA_CLOUD_MODELS,
  ...LOCAL_FALLBACK_MODELS,
];

export const PROVIDER_META: Record<
  ProviderId,
  { label: string; shortLabel: string; description: string }
> = {
  openrouter: {
    label: 'OpenRouter',
    shortLabel: 'OpenRouter',
    description:
      'Unified multi-model gateway including NVIDIA: Nemotron 3.5 Lightning (:free & standard) with llms.txt reference support',
  },
  nvidia: {
    label: 'NVIDIA NIM',
    shortLabel: 'NVIDIA',
    description: 'Direct NVIDIA NIM API (Nemotron 3.5 Lightning, Nemotron Super & Ultra)',
  },
  openai: {
    label: 'OpenAI',
    shortLabel: 'OpenAI',
    description: 'GPT-5, GPT-4.1 Mini, and o3 via OpenAI API (supports custom compatible base URL)',
  },
  anthropic: {
    label: 'Anthropic (Claude)',
    shortLabel: 'Claude',
    description: 'Claude Sonnet 4.5, Opus 4.1, and Haiku 4.5 via Anthropic Messages API',
  },
  gemini: {
    label: 'Google (Gemini)',
    shortLabel: 'Gemini',
    description: 'Free-tier Gemini streaming & web grounding plus paid frontier Gemini tiers',
  },
  forgecore: {
    label: 'Forgecore',
    shortLabel: 'Forgecore',
    description:
      'Built-in Forgecore models (Pulsar9, Titanium, Titan1, Genesis1, Thor-1, Ronin-1, Spark-1/0 & Tiers 1–5)',
  },
  ollama_local: {
    label: 'Ollama Local',
    shortLabel: 'Ollama Local',
    description: 'Local Ollama runtime on http://localhost:11434 ($0.0000)',
  },
  ollama_cloud: {
    label: 'Ollama Cloud',
    shortLabel: 'Ollama Cloud',
    description: 'Remote Ollama Cloud API at https://ollama.com/api (OLLAMA_API_KEY)',
  },
  local_fallback: {
    label: 'Offline Inspector',
    shortLabel: 'Offline',
    description: 'Always-available deterministic local workspace inspector ($0.0000)',
  },
};

export const REASONING_DEPTH_OPTIONS: Array<{
  id: ReasoningDepth;
  label: string;
  hint: string;
}> = [
  { id: 'fast', label: 'Fast', hint: 'Lowest latency for quick answers and edits' },
  { id: 'balanced', label: 'Balanced', hint: 'Everyday speed with structured reasoning' },
  { id: 'deep', label: 'Deep', hint: 'Thorough analysis, architecture, and multi-file diffs' },
];

export function isVaultProviderConfigured(
  vaultProvider: VaultProviderId | undefined,
  providerStatus: ProviderStatusSummary | null
): boolean {
  if (!vaultProvider || !providerStatus) return false;
  if (vaultProvider === 'openai') return providerStatus.openaiConfigured;
  if (vaultProvider === 'anthropic') return providerStatus.anthropicConfigured;
  if (vaultProvider === 'gemini') return providerStatus.geminiConfigured;
  if (vaultProvider === 'openrouter') return providerStatus.openrouterConfigured;
  if (vaultProvider === 'nvidia') return providerStatus.nvidiaConfigured;
  if (vaultProvider === 'ollama') {
    return providerStatus.ollamaCloudConfigured || providerStatus.ollamaLocalReachable;
  }
  return false;
}

export function isModelTierLocked(
  entry: ModelCatalogEntry,
  providerStatus: ProviderStatusSummary | null
): boolean {
  if (entry.pricingTier !== 'paid-frontier') return false;
  if (!entry.vaultProvider) return false;
  if (!providerStatus) return true;
  if (entry.provider === 'ollama_cloud') {
    return !providerStatus.ollamaCloudConfigured;
  }
  // For Gemini paid-frontier models, require explicit Vault-configured key (not just free preview key)
  if (entry.provider === 'gemini') {
    const gemVault = providerStatus.vaultProviders?.find((v) => v.id === 'gemini');
    return !(gemVault && gemVault.source === 'vault' && gemVault.configured);
  }
  return !isVaultProviderConfigured(entry.vaultProvider, providerStatus);
}

export function pricingTierLabel(tier: ModelPricingTier): string {
  if (tier === 'free') return 'Free';
  if (tier === 'local') return 'Local';
  return 'Paid Frontier';
}

export function findCatalogModel(
  modelId: string,
  catalog: ModelCatalogEntry[] = BUILTIN_MODEL_CATALOG,
  provider?: ProviderId
): ModelCatalogEntry {
  if (provider) {
    const exact =
      catalog.find((m) => m.id === modelId && m.provider === provider) ??
      BUILTIN_MODEL_CATALOG.find((m) => m.id === modelId && m.provider === provider);
    if (exact) return exact;
  }
  return (
    catalog.find((m) => m.id === modelId) ??
    BUILTIN_MODEL_CATALOG.find((m) => m.id === modelId) ??
    FORGECORE_MODELS[0]
  );
}
