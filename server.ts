import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { QUARTZ_DOMAINS, QUARTZ_RELEASE_META } from './src/config/domains.ts';
import {
  BUILTIN_MODEL_CATALOG,
  FORGECORE_MODELS,
  findCatalogModel,
} from './src/config/models.ts';
import {
  MEDIA_MODEL_PROFILES,
  findMediaModelProfile,
  getDimensionsForAspectRatio,
  sanitizeMediaProfileId,
  sanitizeMediaRuntimeId,
} from './src/config/mediaModels.ts';
import { buildDeterministicEnhancedPrompt } from './src/core/promptEnhancer.ts';
import {
  buildActiveSkillsDirective,
  buildKnowledgeGroundingBlock,
  deleteKnowledgeDocument,
  getDesktopReleaseBundleDownload,
  ingestKnowledgeDocument,
  listDesktopReleaseBundles,
  listKnowledgeDocuments,
  searchKnowledgeBase,
} from './src/server/knowledgeRag.ts';
import {
  buildNemotronReferencePromptBlock,
  fetchNemotronLlmsTxt,
} from './src/server/llmsTxtService.ts';
import {
  streamAnthropicChat,
  streamOpenAiCompatibleChat,
} from './src/server/providerAdapters.ts';
import {
  getAllVaultStatuses,
  isVaultProviderId,
  resolveProviderBaseUrl,
  resolveProviderKey,
  testVaultProviderConnection,
  updateVaultProvider,
} from './src/server/providerVault.ts';
import { QUARTZ_MODES } from './src/modes/modeDefinitions.ts';
import type {
  ErrorCategory,
  GeneratedMediaArtifact,
  GroundedSource,
  MediaAspectRatio,
  MediaAssetSpec,
  MediaMotionPlan,
  MediaOutputKind,
  MediaRuntimeId,
  MediaRuntimeProbe,
  ModelCatalogEntry,
  ProviderId,
  QuartzModeId,
  ReasoningDepth,
  WorkspaceIndexSnapshot,
} from './src/types/quartz.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Always bind to port 3000 in AI Studio / Cloud Run preview (nginx owns PORT=8080 and proxies to 3000)
const PORT = Number(process.env.APP_PORT ?? 3000);
const MODEL_ID = 'gemini-4-hydrogen';
const CLOUD_SYNTH_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
const APP_VERSION = '10.21.0';
const OWNER_POLICY_KEY_ID = process.env.QUARTZ_OWNER_KEY_ID?.trim() || 'fecef81a7f13b2de';

// Allowlisted server-side upstream base URLs (never accepted from untrusted client payloads)
function resolveSafeEndpoint(raw: string | undefined, fallback: string, allowedHosts: string[]): string {
  const candidate = raw?.trim() || fallback;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fallback;
    }
    if (allowedHosts.length > 0 && !allowedHosts.includes(parsed.hostname.toLowerCase())) {
      return fallback;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

const OLLAMA_LOCAL_URL = resolveSafeEndpoint(
  process.env.OLLAMA_BASE_URL,
  'http://localhost:11434',
  ['localhost', '127.0.0.1', '::1', 'host.docker.internal']
);
const OLLAMA_CLOUD_URL = resolveSafeEndpoint(
  process.env.OLLAMA_CLOUD_URL,
  'https://ollama.com/api',
  ['ollama.com', 'api.ollama.com']
);
const FORGECORE_SERVER_URL = resolveSafeEndpoint(
  process.env.FORGECORE_SERVER_URL,
  'http://127.0.0.1:4173',
  ['localhost', '127.0.0.1', '::1', 'threadforge.live', 'threadforge.cloud']
);

const CLOUD_MESH_MEDIA_URL = process.env.CLOUD_MESH_MEDIA_URL?.trim()
  ? resolveSafeEndpoint(process.env.CLOUD_MESH_MEDIA_URL, '', [
      'localhost',
      '127.0.0.1',
      '::1',
      'host.docker.internal',
      'threadforge.live',
      'api.threadforge.live',
      'threadforge.cloud',
    ])
  : '';
const SD_SERVER_URL = resolveSafeEndpoint(
  process.env.SD_SERVER_URL,
  'http://127.0.0.1:8188',
  ['localhost', '127.0.0.1', '::1', 'host.docker.internal']
);
const ONNX_MEDIA_URL = resolveSafeEndpoint(
  process.env.ONNX_MEDIA_URL,
  'http://127.0.0.1:8190',
  ['localhost', '127.0.0.1', '::1', 'host.docker.internal']
);
const TENSORRT_MEDIA_URL = resolveSafeEndpoint(
  process.env.TENSORRT_MEDIA_URL,
  'http://127.0.0.1:8192',
  ['localhost', '127.0.0.1', '::1', 'host.docker.internal']
);

function getCloudMeshApiKey(): string | null {
  const key = process.env.CLOUD_MESH_API_KEY?.trim();
  if (!key) return null;
  return key;
}

function getHuggingFaceToken(): string | null {
  const token = process.env.HF_API_TOKEN?.trim();
  if (!token) return null;
  return token;
}

function isTransientCloudError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toUpperCase();
  return (
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('504') ||
    msg.includes('429') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('HIGH DEMAND') ||
    msg.includes('OVERLOADED') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('FETCH FAILED')
  );
}

async function generateContentWithCloudFailover(
  ai: GoogleGenAI,
  params: {
    contents: string;
    config: Record<string, unknown>;
  }
): Promise<{ response: Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>; modelUsed: string }> {
  let lastError: unknown;
  for (let i = 0; i < CLOUD_SYNTH_MODELS.length; i++) {
    const candidateModel = CLOUD_SYNTH_MODELS[i];
    try {
      const response = await ai.models.generateContent({
        model: candidateModel,
        contents: params.contents,
        config: params.config,
      });
      return { response, modelUsed: candidateModel };
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      if (isTransientCloudError(err) && i < CLOUD_SYNTH_MODELS.length - 1) {
        console.warn(
          `[FORGEX Cloud Failover] ${candidateModel} transient failure (${errMsg.slice(0, 120)}) -> switching to ${CLOUD_SYNTH_MODELS[i + 1]}`
        );
        await new Promise((resolve) => setTimeout(resolve, 250));
        continue;
      }
      throw err;
    }
  }
  throw lastError ?? new Error('All Cloud Neural Synth models failed');
}

async function tryHuggingFaceFluxRuntime(params: {
  prompt: string;
  width: number;
  height: number;
  seed: number;
}): Promise<
  | { ok: true; mimeType: string; assetUrl: string; modelLabel: string }
  | { ok: false; reason: string }
> {
  const token = getHuggingFaceToken();
  if (!token) {
    return { ok: false, reason: 'HF_API_TOKEN not configured' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 24_000);
  try {
    const response = await fetch(
      'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'image/png, image/jpeg',
        },
        body: JSON.stringify({
          inputs: params.prompt,
          parameters: {
            width: Math.min(1024, Math.max(512, Math.round(params.width / 64) * 64)),
            height: Math.min(1024, Math.max(512, Math.round(params.height / 64) * 64)),
            seed: params.seed,
          },
        }),
        signal: controller.signal,
      }
    );
    if (!response.ok) {
      return { ok: false, reason: `Cloud FLUX.1 returned HTTP ${response.status}` };
    }
    const contentType = response.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) {
      return { ok: false, reason: `Cloud FLUX.1 returned non-image response (${contentType})` };
    }
    const arrayBuf = await response.arrayBuffer();
    if (arrayBuf.byteLength < 512) {
      return { ok: false, reason: 'Cloud FLUX.1 returned empty image payload' };
    }
    const b64 = Buffer.from(arrayBuf).toString('base64');
    const mimeType = contentType.split(';')[0].trim();
    return {
      ok: true,
      mimeType,
      assetUrl: `data:${mimeType};base64,${b64}`,
      modelLabel: 'Cloud Mesh (FLUX.1-schnell)',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'connection failed';
    return { ok: false, reason: `Cloud FLUX.1 unreachable (${msg.slice(0, 60)})` };
  } finally {
    clearTimeout(timer);
  }
}

// Deterministic integer micro-USD accounting (1 USD = 1,000,000 micro-USD)
// Failed, aborted, disconnected, or local requests ALWAYS record 0 micro-USD.
const SESSION_BUDGET_MICRO_USD = 1_000_000;
let sessionSpentMicroUsd = 0;

// In-flight + short-TTL idempotency guard to prevent duplicate billing or runaway retry loops
const inFlightRequests = new Set<string>();
const completedRequestCache = new Map<string, number>();

function cleanupIdempotencyCache() {
  const now = Date.now();
  for (const [key, expiresAt] of completedRequestCache.entries()) {
    if (expiresAt <= now) {
      completedRequestCache.delete(key);
    }
  }
}

function estimateMicroUsd(inputChars: number, outputChars: number): number {
  const inputTokens = Math.max(1, Math.ceil(inputChars / 4));
  const outputTokens = Math.max(1, Math.ceil(outputChars / 4));
  return Math.max(1, Math.round(inputTokens * 0.15 + outputTokens * 0.6));
}

interface IncomingHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

interface StreamRequestBody {
  requestId?: unknown;
  modeId?: unknown;
  prompt?: unknown;
  history?: unknown;
  workspaceContext?: unknown;
  workspaceIndex?: unknown;
  projectScope?: unknown;
  executionEnv?: unknown;
  webSearchEnabled?: unknown;
  autonomyLevel?: unknown;
  provider?: unknown;
  modelId?: unknown;
  reasoningDepth?: unknown;
  attachNemotronLlmsTxt?: unknown;
  activeSkillIds?: unknown;
  groundKnowledge?: unknown;
  personalization?: unknown;
  simulateFault?: unknown;
}

interface IncomingContextFile {
  path: string;
  content: string;
}

function sanitizeWorkspaceContext(raw: unknown): IncomingContextFile[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is IncomingContextFile =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as IncomingContextFile).path === 'string' &&
        typeof (item as IncomingContextFile).content === 'string' &&
        (item as IncomingContextFile).path.trim().length > 0
    )
    .slice(0, 6)
    .map((item) => ({
      path: item.path.trim().slice(0, 140),
      content: item.content.slice(0, 8000),
    }));
}

function sanitizeWorkspaceIndex(raw: unknown): WorkspaceIndexSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const activeProjectName =
    typeof obj.activeProjectName === 'string' ? obj.activeProjectName.trim().slice(0, 80) : '';
  if (!activeProjectName) return null;

  const activeProjectFiles = Array.isArray(obj.activeProjectFiles)
    ? obj.activeProjectFiles
        .filter((f): f is { path: string; language?: string; sizeBytes?: number } =>
          Boolean(f) && typeof f === 'object' && typeof (f as { path?: unknown }).path === 'string'
        )
        .slice(0, 24)
        .map((f) => ({
          path: f.path.trim().slice(0, 140),
          language: typeof f.language === 'string' ? f.language.trim().slice(0, 24) : 'text',
          sizeBytes: typeof f.sizeBytes === 'number' && Number.isFinite(f.sizeBytes) ? Math.max(0, Math.round(f.sizeBytes)) : 0,
        }))
    : [];

  const projects = Array.isArray(obj.projects)
    ? obj.projects
        .filter((p): p is { name: string; fileCount?: number } =>
          Boolean(p) && typeof p === 'object' && typeof (p as { name?: unknown }).name === 'string'
        )
        .slice(0, 12)
        .map((p) => ({
          name: p.name.trim().slice(0, 80),
          fileCount: typeof p.fileCount === 'number' && Number.isFinite(p.fileCount) ? Math.max(0, Math.round(p.fileCount)) : 0,
        }))
    : [];

  const activeConnectors = Array.isArray(obj.activeConnectors)
    ? obj.activeConnectors
        .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        .slice(0, 20)
        .map((c) => c.trim().slice(0, 60))
    : [];

  const runningMcpServers = Array.isArray(obj.runningMcpServers)
    ? obj.runningMcpServers
        .filter((s): s is { name: string; command?: string } =>
          Boolean(s) && typeof s === 'object' && typeof (s as { name?: unknown }).name === 'string'
        )
        .slice(0, 12)
        .map((s) => ({
          name: s.name.trim().slice(0, 60),
          command: typeof s.command === 'string' ? s.command.trim().slice(0, 80) : '',
        }))
    : [];

  const capObj = (obj.capabilities && typeof obj.capabilities === 'object'
    ? obj.capabilities
    : {}) as Record<string, unknown>;

  const autonomyLevel =
    obj.autonomyLevel === 'turbo' || obj.autonomyLevel === 'ask' ? obj.autonomyLevel : 'balanced';
  const interfaceLayout = obj.interfaceLayout === 'knowledge' ? 'knowledge' : 'engineering';

  return {
    activeProjectName,
    activeProjectFiles,
    projects,
    activeConnectors,
    runningMcpServers,
    capabilities: {
      artifacts: Boolean(capObj.artifacts),
      chartsDiagrams: Boolean(capObj.chartsDiagrams),
      createEditFiles: Boolean(capObj.createEditFiles),
      internetWhileMakingFiles: Boolean(capObj.internetWhileMakingFiles),
      browserAssistant: Boolean(capObj.browserAssistant),
      computerUse: Boolean(capObj.computerUse),
    },
    autonomyLevel,
    webSearchEnabled: Boolean(obj.webSearchEnabled),
    memoryCount:
      typeof obj.memoryCount === 'number' && Number.isFinite(obj.memoryCount)
        ? Math.max(0, Math.round(obj.memoryCount))
        : 0,
    interfaceLayout,
  };
}

function buildWorkspaceIndexPromptBlock(
  index: WorkspaceIndexSnapshot | null,
  executionEnv: string,
  runtimeStatus: {
    forgecoreReachable: boolean;
    ollamaLocalReachable: boolean;
    ollamaCloudConfigured: boolean;
    geminiConfigured: boolean;
  }
): { block: string; indexedItemCount: number } {
  if (!index) return { block: '', indexedItemCount: 0 };

  const enabledCaps = Object.entries(index.capabilities)
    .filter(([, enabled]) => enabled)
    .map(([key]) => key);

  const filesSummary =
    index.activeProjectFiles.length > 0
      ? index.activeProjectFiles
          .map((f) => `${f.path} (${f.language}, ${f.sizeBytes}B)`)
          .join(', ')
      : 'none';

  const projectsSummary =
    index.projects.length > 0
      ? index.projects.map((p) => `${p.name} [${p.fileCount} files]`).join(', ')
      : index.activeProjectName;

  const mcpSummary =
    index.runningMcpServers.length > 0
      ? index.runningMcpServers.map((s) => `${s.name}${s.command ? ` (${s.command})` : ''}`).join(', ')
      : 'none running';

  const indexedItemCount =
    index.activeProjectFiles.length + index.activeConnectors.length + index.runningMcpServers.length;

  const block = [
    '[FORGEX v1.0 LIVE WORKSPACE INDEX — ThreadForge Quartz 10.21.0 Evergreen Core]',
    `Execution Env: ${executionEnv} | Autonomy Policy: ${index.autonomyLevel} | Layout: ${index.interfaceLayout} | Web Grounding: ${index.webSearchEnabled ? 'ON' : 'OFF'} | Saved Memories: ${index.memoryCount}`,
    `Active Project: ${index.activeProjectName}`,
    `Indexed Files in Active Project (${index.activeProjectFiles.length}): ${filesSummary}`,
    `All Workspace Projects (${index.projects.length}): ${projectsSummary}`,
    `Active Connectors/Plugins (${index.activeConnectors.length}): ${index.activeConnectors.length > 0 ? index.activeConnectors.join(', ') : 'none'}`,
    `Running Local MCP Servers (${index.runningMcpServers.length}): ${mcpSummary}`,
    `Enabled Capabilities: ${enabledCaps.length > 0 ? enabledCaps.join(', ') : 'standard'}`,
    `Backend Runtime Probes: Gemini=${runtimeStatus.geminiConfigured ? 'configured' : 'not_set'}, Forgecore=${runtimeStatus.forgecoreReachable ? 'online' : 'offline'}, OllamaLocal=${runtimeStatus.ollamaLocalReachable ? 'online' : 'offline'}, OllamaCloud=${runtimeStatus.ollamaCloudConfigured ? 'configured' : 'not_set'}`,
    'GROUNDING & HONESTY RULES: Use this real live index when answering questions about projects, files, connectors, MCP servers, tools, or capabilities. Never fabricate unseen file contents, never pretend an offline daemon executed a command, and never emit generic filler templates.',
  ].join('\n');

  return { block, indexedItemCount };
}

function isValidModeId(value: unknown): value is QuartzModeId {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(QUARTZ_MODES, value)
  );
}

function sanitizeProvider(raw: unknown): ProviderId {
  if (
    raw === 'forgecore' ||
    raw === 'openrouter' ||
    raw === 'nvidia' ||
    raw === 'openai' ||
    raw === 'anthropic' ||
    raw === 'gemini' ||
    raw === 'ollama_local' ||
    raw === 'ollama_cloud' ||
    raw === 'local_fallback'
  ) {
    return raw;
  }
  return 'forgecore';
}

function sanitizeModelId(raw: unknown, provider: ProviderId): string {
  if (typeof raw === 'string' && /^[a-zA-Z0-9._:/-]{2,100}$/.test(raw.trim())) {
    return raw.trim();
  }
  if (provider === 'openrouter') return 'nvidia/nemotron-3.5-lightning:free';
  if (provider === 'nvidia') return 'nvidia/nemotron-3.5-lightning';
  if (provider === 'openai') return 'gpt-5';
  if (provider === 'anthropic') return 'claude-sonnet-4-5';
  if (provider === 'forgecore') return FORGECORE_MODELS[0].id;
  if (provider === 'ollama_local') return 'qwen2.5-coder:14b';
  if (provider === 'ollama_cloud') return 'qwen3-coder:480b';
  if (provider === 'local_fallback') return 'quartz-local-fallback';
  return MODEL_ID;
}

function sanitizeReasoningDepth(raw: unknown): ReasoningDepth {
  if (raw === 'fast' || raw === 'balanced' || raw === 'deep') {
    return raw;
  }
  return 'balanced';
}

// gemini-4-hydrogen supports LOW, MEDIUM, HIGH, XHIGH (never MINIMAL, which returns HTTP 400).
function mapReasoningToThinkingLevel(depth: ReasoningDepth): ThinkingLevel {
  if (depth === 'fast') return ThinkingLevel.LOW;
  if (depth === 'deep') return ThinkingLevel.HIGH;
  return ThinkingLevel.MEDIUM;
}

function sanitizeRequestId(raw: unknown): string {
  if (typeof raw === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(raw.trim())) {
    return raw.trim();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeHistory(raw: unknown): IncomingHistoryItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is IncomingHistoryItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        ((item as IncomingHistoryItem).role === 'user' ||
          (item as IncomingHistoryItem).role === 'assistant') &&
        typeof (item as IncomingHistoryItem).content === 'string' &&
        (item as IncomingHistoryItem).content.trim().length > 0
    )
    .slice(-12)
    .map((item) => ({
      role: item.role,
      content: item.content.slice(0, 8000),
    }));
}

function classifyGeminiError(err: unknown): {
  status: number;
  category: ErrorCategory;
  title: string;
  cause: string;
  suggestion: string;
  costMicroUsd: 0;
  billed: false;
} {
  const message =
    err instanceof Error ? err.message : typeof err === 'string' ? err : 'Unexpected server error';
  const upper = message.toUpperCase();

  if (
    upper.includes('API_KEY') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('UNAUTHENTICATED') ||
    upper.includes('401') ||
    upper.includes('403')
  ) {
    return {
      status: 403,
      category: 'auth',
      title: 'Assistant credentials unavailable',
      cause: 'The server could not authenticate with the upstream AI provider.',
      suggestion:
        'Check server environment secrets or continue with Local Fallback ($0.0000).',
      costMicroUsd: 0,
      billed: false,
    };
  }

  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429') || upper.includes('QUOTA')) {
    return {
      status: 429,
      category: 'rate_limit',
      title: 'Rate limit reached',
      cause: 'Upstream AI quota or requests-per-minute limit was exceeded.',
      suggestion:
        'Wait a few seconds and tap Retry, or use Local Fallback for immediate offline guidance.',
      costMicroUsd: 0,
      billed: false,
    };
  }

  if (upper.includes('DEADLINE_EXCEEDED') || upper.includes('TIMEOUT') || upper.includes('ETIMEDOUT')) {
    return {
      status: 504,
      category: 'timeout',
      title: 'Response timed out',
      cause: 'The upstream model did not respond within the timeout window.',
      suggestion: 'Tap Retry with a shorter prompt or switch to Local Fallback.',
      costMicroUsd: 0,
      billed: false,
    };
  }

  return {
    status: 502,
    category: 'server',
    title: 'Assistant service interrupted',
    cause: message.slice(0, 220),
    suggestion: 'Tap Retry to reconnect, switch models, or continue with Local Fallback.',
    costMicroUsd: 0,
    billed: false,
  };
}

function getAiClient(): GoogleGenAI | null {
  const { key: apiKey } = resolveProviderKey('gemini');
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getOllamaApiKey(): string | null {
  return resolveProviderKey('ollama').key;
}

async function probeLocalOllama(): Promise<{ reachable: boolean; models: string[] }> {
  const ollamaUrl = resolveProviderBaseUrl('ollama');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1400);
  try {
    const resp = await fetch(`${ollamaUrl}/api/tags`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!resp.ok) return { reachable: false, models: [] };
    const data = (await resp.json()) as { models?: Array<{ name?: string }> };
    const names = Array.isArray(data.models)
      ? data.models
          .map((m) => (typeof m?.name === 'string' ? m.name.trim() : ''))
          .filter(Boolean)
          .slice(0, 20)
      : [];
    return { reachable: true, models: names };
  } catch {
    return { reachable: false, models: [] };
  } finally {
    clearTimeout(timer);
  }
}

async function probeForgecoreServer(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1200);
  try {
    const resp = await fetch(`${FORGECORE_SERVER_URL}/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    return resp.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function streamOllamaChat(params: {
  endpointUrl: string;
  bearerToken?: string | null;
  modelId: string;
  systemInstruction: string;
  history: IncomingHistoryItem[];
  userPrompt: string;
  signal: AbortSignal;
  onDelta: (text: string) => void;
}): Promise<{ ok: true; emittedChars: number } | { ok: false; status: number; message: string }> {
  const { endpointUrl, bearerToken, modelId, systemInstruction, history, userPrompt, signal, onDelta } = params;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/x-ndjson, application/json',
  };
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }

  let response: Response;
  try {
    response = await fetch(endpointUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: modelId,
        stream: true,
        messages: [
          { role: 'system', content: systemInstruction },
          ...history.map((h) => ({ role: h.role, content: h.content })),
          { role: 'user', content: userPrompt },
        ],
      }),
      signal,
    });
  } catch (err) {
    return {
      ok: false,
      status: 503,
      message: err instanceof Error ? err.message : 'Endpoint unreachable',
    };
  }

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => '');
    return {
      ok: false,
      status: response.status || 503,
      message: errText.slice(0, 180) || `Upstream returned HTTP ${response.status}`,
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let emittedChars = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        try {
          const parsed = JSON.parse(line) as {
            message?: { content?: string };
            response?: string;
          };
          const chunk = parsed.message?.content ?? parsed.response ?? '';
          if (chunk) {
            emittedChars += chunk.length;
            onDelta(chunk);
          }
        } catch {
          // Skip partial/malformed keepalive lines
        }
      }
    }
    if (buffer.trim()) {
      try {
        const parsed = JSON.parse(buffer.trim()) as {
          message?: { content?: string };
          response?: string;
        };
        const chunk = parsed.message?.content ?? parsed.response ?? '';
        if (chunk) {
          emittedChars += chunk.length;
          onDelta(chunk);
        }
      } catch {
        // Ignore trailing fragment
      }
    }
  } finally {
    reader.releaseLock();
  }

  return { ok: true, emittedChars };
}

function buildDepthInstruction(
  baseInstruction: string,
  reasoningDepth: ReasoningDepth,
  selectedModelLabel?: string
): string {
  const depthGuidance =
    reasoningDepth === 'fast'
      ? 'Keep the response crisp, direct, and concise while remaining accurate.'
      : reasoningDepth === 'deep'
        ? 'Provide thorough, deeply reasoned analysis, edge-case coverage, and complete apply-ready implementations.'
        : 'Balance clarity, completeness, and conciseness.';
  const modelLine = selectedModelLabel
    ? `Active profile: ${selectedModelLabel}. `
    : '';
  return `${baseInstruction}\n\n${modelLine}${depthGuidance}`;
}

function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value.trim())) {
    return value.trim().toUpperCase();
  }
  return fallback;
}

function sanitizeAspectRatio(value: unknown): MediaAssetSpec['aspectRatio'] {
  if (value === '9:16' || value === '1:1' || value === '16:9' || value === '4:3') {
    return value;
  }
  return '16:9';
}

function sanitizeFocalShape(value: unknown): MediaAssetSpec['focalShape'] {
  if (value === 'hex_crystal' || value === 'layered_cards' || value === 'editorial_grid') {
    return value;
  }
  return 'hex_crystal';
}

function sanitizeSvgMarkup(rawSvg: string, width: number, height: number): string | null {
  const match = rawSvg.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return null;
  let svg = match[0]
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[^>]*>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<link[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\b(?:javascript|vbscript):/gi, '')
    .replace(/\b(?:xlink:)?href\s*=\s*["']https?:\/\/[^"']*["']/gi, '')
    .replace(/url\(\s*['"]?https?:\/\/[^)]+\)/gi, 'none');

  // Ensure valid xmlns and exact viewBox / dimensions
  svg = svg.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
    const cleanedAttrs = attrs
      .replace(/\bxmlns\s*=\s*["'][^"']*["']/gi, '')
      .replace(/\bviewBox\s*=\s*["'][^"']*["']/gi, '')
      .replace(/\bwidth\s*=\s*["'][^"']*["']/gi, '')
      .replace(/\bheight\s*=\s*["'][^"']*["']/gi, '')
      .trim();
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"${cleanedAttrs ? ` ${cleanedAttrs}` : ''}>`;
  });

  // Require real rendered vector primitives (not an empty frame)
  const primitiveCount = (svg.match(/<(?:path|circle|ellipse|polygon|rect|polyline)\b/gi) ?? []).length;
  if (primitiveCount < 4) return null;
  return svg;
}

function sanitizeMotionPlan(
  raw: unknown,
  durationSec: number,
  fallbackHex: string,
  fallbackCaption: string
): MediaMotionPlan {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const cameraMotion: MediaMotionPlan['cameraMotion'] =
    obj.cameraMotion === 'dolly_in' ||
    obj.cameraMotion === 'pan_right' ||
    obj.cameraMotion === 'pan_left' ||
    obj.cameraMotion === 'orbit_glow'
      ? obj.cameraMotion
      : 'dolly_in';
  const ambientParticles: MediaMotionPlan['ambientParticles'] =
    obj.ambientParticles === 'embers' ||
    obj.ambientParticles === 'dust' ||
    obj.ambientParticles === 'stars' ||
    obj.ambientParticles === 'rain' ||
    obj.ambientParticles === 'none'
      ? obj.ambientParticles
      : 'dust';
  const clampedDuration = Math.max(3, Math.min(10, Math.round(durationSec)));
  return {
    cameraMotion,
    durationSec: clampedDuration,
    fps: 30,
    ambientParticles,
    lightingPulseHex: sanitizeHexColor(obj.lightingPulseHex, fallbackHex),
    caption:
      typeof obj.caption === 'string' && obj.caption.trim()
        ? obj.caption.trim().slice(0, 140)
        : fallbackCaption.slice(0, 140),
  };
}

async function probeHttpMediaHealth(url: string, paths: string[]): Promise<boolean> {
  if (!url) return false;
  for (const probePath of paths) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 850);
    try {
      const response = await fetch(`${url}${probePath}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (response.ok || response.status === 401 || response.status === 405) {
        return true;
      }
    } catch {
      // Try next probe path
    } finally {
      clearTimeout(timer);
    }
  }
  return false;
}

async function probeMediaRuntimes(): Promise<MediaRuntimeProbe[]> {
  const geminiConfigured = Boolean(getAiClient());
  const hfConfigured = Boolean(getHuggingFaceToken());
  const cloudMeshEndpoint = CLOUD_MESH_MEDIA_URL || (hfConfigured ? 'https://router.huggingface.co' : FORGECORE_SERVER_URL);
  const [cloudMeshOk, sdServerOk, onnxOk, tensorrtOk] = await Promise.all([
    CLOUD_MESH_MEDIA_URL
      ? probeHttpMediaHealth(CLOUD_MESH_MEDIA_URL, ['/health', '/api/health', '/v1/models'])
      : probeHttpMediaHealth(FORGECORE_SERVER_URL, ['/v1/images/health', '/api/media/health']),
    probeHttpMediaHealth(SD_SERVER_URL, ['/health', '/v1/models', '/sdapi/v1/sd-models']),
    probeHttpMediaHealth(ONNX_MEDIA_URL, ['/health', '/v1/models']),
    probeHttpMediaHealth(TENSORRT_MEDIA_URL, ['/health', '/v1/models']),
  ]);

  return [
    {
      id: 'cloud_mesh',
      label: 'Cloud Mesh Gateway',
      configured: Boolean(CLOUD_MESH_MEDIA_URL || hfConfigured),
      reachable: cloudMeshOk || hfConfigured,
      endpoint: cloudMeshEndpoint,
      detail: cloudMeshOk
        ? 'Connected to remote Cloud Mesh media cluster'
        : hfConfigured
          ? 'Connected via Cloud FLUX.1 Inference Router (HF_API_TOKEN)'
          : CLOUD_MESH_MEDIA_URL
            ? 'Configured endpoint unreachable'
            : 'Optional · set CLOUD_MESH_MEDIA_URL or HF_API_TOKEN in server env',
    },
    {
      id: 'sd_server',
      label: 'Local sd-server (stable-diffusion.cpp)',
      configured: true,
      reachable: sdServerOk,
      endpoint: SD_SERVER_URL,
      detail: sdServerOk
        ? 'Local C++ GGUF diffusion server online'
        : 'Offline · auto-fails over to Cloud Neural Synth',
    },
    {
      id: 'tensorrt',
      label: 'Local TensorRT Engine',
      configured: true,
      reachable: tensorrtOk,
      endpoint: TENSORRT_MEDIA_URL,
      detail: tensorrtOk
        ? 'Local TensorRT workstation accelerator online'
        : 'Offline · optional NVIDIA TensorRT runtime',
    },
    {
      id: 'onnx',
      label: 'Local ONNX Runtime',
      configured: true,
      reachable: onnxOk,
      endpoint: ONNX_MEDIA_URL,
      detail: onnxOk
        ? 'Local ONNX inference service online'
        : 'Offline · optional ONNX DirectML/CUDA runtime',
    },
    {
      id: 'scene_synth',
      label: 'Cloud Neural Synth',
      configured: geminiConfigured,
      reachable: geminiConfigured,
      endpoint: `cloud://${CLOUD_SYNTH_MODELS.join(' -> ')}`,
      detail: geminiConfigured
        ? `Live multi-pool failover (${CLOUD_SYNTH_MODELS.join(' → ')}) with PNG + 30fps WebM export`
        : 'Requires server-side GEMINI_API_KEY',
    },
  ];
}

async function tryHttpMediaRuntime(params: {
  runtimeId: Exclude<MediaRuntimeId, 'auto' | 'scene_synth'>;
  baseUrl: string;
  apiKey?: string | null;
  outputKind: MediaOutputKind;
  prompt: string;
  profileId: string;
  width: number;
  height: number;
  steps: number;
  cfgScale: number;
  seed: number;
  durationSec: number;
}): Promise<
  | { ok: true; mimeType: string; assetUrl: string; posterUrl?: string }
  | { ok: false; reason: string }
> {
  const {
    runtimeId,
    baseUrl,
    apiKey,
    outputKind,
    prompt,
    profileId,
    width,
    height,
    steps,
    cfgScale,
    seed,
    durationSec,
  } = params;
  if (!baseUrl) {
    return { ok: false, reason: `${runtimeId} endpoint not configured` };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const controller = new AbortController();
  const timeoutMs = runtimeId === 'cloud_mesh' ? 18_000 : 8_000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (outputKind === 'video') {
      const videoRes = await fetch(`${baseUrl}/v1/videos/generations`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: profileId,
          prompt,
          width,
          height,
          duration_seconds: durationSec,
          fps: 30,
          seed,
          response_format: 'b64_json',
        }),
        signal: controller.signal,
      });
      if (!videoRes.ok) {
        return { ok: false, reason: `${runtimeId} video route HTTP ${videoRes.status}` };
      }
      const data = (await videoRes.json().catch(() => ({}))) as {
        data?: Array<{ b64_json?: string; mime_type?: string; poster_b64?: string }>;
        video_b64?: string;
        mime_type?: string;
      };
      const b64 = data.data?.[0]?.b64_json || data.video_b64;
      const mime = data.data?.[0]?.mime_type || data.mime_type || 'video/mp4';
      if (typeof b64 === 'string' && b64.length > 64) {
        const posterB64 = data.data?.[0]?.poster_b64;
        return {
          ok: true,
          mimeType: mime,
          assetUrl: b64.startsWith('data:') ? b64 : `data:${mime};base64,${b64}`,
          posterUrl:
            typeof posterB64 === 'string' && posterB64.length > 32
              ? `data:image/png;base64,${posterB64}`
              : undefined,
        };
      }
      return { ok: false, reason: `${runtimeId} returned no playable video payload` };
    }

    // 1) Try OpenAI / stable-diffusion.cpp sd-server compatible /v1/images/generations
    const openAiRes = await fetch(`${baseUrl}/v1/images/generations`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: profileId,
        prompt,
        size: `${width}x${height}`,
        steps,
        cfg_scale: cfgScale,
        seed,
        response_format: 'b64_json',
      }),
      signal: controller.signal,
    });

    if (openAiRes.ok) {
      const data = (await openAiRes.json().catch(() => ({}))) as {
        data?: Array<{ b64_json?: string; url?: string; mime_type?: string }>;
      };
      const first = data.data?.[0];
      if (first?.b64_json && first.b64_json.length > 64) {
        const mime = first.mime_type || 'image/png';
        return {
          ok: true,
          mimeType: mime,
          assetUrl: first.b64_json.startsWith('data:')
            ? first.b64_json
            : `data:${mime};base64,${first.b64_json}`,
        };
      }
      if (first?.url && first.url.startsWith('data:image/')) {
        return {
          ok: true,
          mimeType: 'image/png',
          assetUrl: first.url,
        };
      }
    }

    // 2) Fallback for sd-server / Automatic1111 / Forge /sdapi/v1/txt2img
    if (runtimeId === 'sd_server') {
      const a1111Res = await fetch(`${baseUrl}/sdapi/v1/txt2img`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt,
          width,
          height,
          steps,
          cfg_scale: cfgScale,
          seed,
        }),
        signal: controller.signal,
      });
      if (a1111Res.ok) {
        const data = (await a1111Res.json().catch(() => ({}))) as { images?: string[] };
        const img = data.images?.[0];
        if (typeof img === 'string' && img.length > 64) {
          return {
            ok: true,
            mimeType: 'image/png',
            assetUrl: img.startsWith('data:') ? img : `data:image/png;base64,${img}`,
          };
        }
      }
    }

    return { ok: false, reason: `${runtimeId} returned HTTP ${openAiRes.status}` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'connection refused';
    return {
      ok: false,
      reason: msg.includes('abort') ? `${runtimeId} probe timed out` : `${runtimeId} offline (${msg.slice(0, 60)})`,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function synthesizeNeuralSceneWithGemini(
  ai: GoogleGenAI,
  params: {
    prompt: string;
    enhancedPrompt: string;
    outputKind: MediaOutputKind;
    aspectRatio: MediaAspectRatio;
    width: number;
    height: number;
    profileLabel: string;
    durationSec: number;
    seed: number;
  }
): Promise<{
  title: string;
  summary: string;
  paletteHexes: string[];
  svgMarkup: string;
  motionPlan?: MediaMotionPlan;
  rawLength: number;
  modelUsed: string;
}> {
  const {
    prompt,
    enhancedPrompt,
    outputKind,
    aspectRatio,
    width,
    height,
    profileLabel,
    durationSec,
    seed,
  } = params;

  const isVideo = outputKind === 'video';
  const sceneInstruction = [
    'You are the FORGEX v1.0 Cloud Neural Synth engine (Threadforge Inc.).',
    `Render a richly detailed, subject-faithful, multi-layered artwork as clean standalone SVG markup with viewBox="0 0 ${width} ${height}".`,
    'CRITICAL ART DIRECTION:',
    '- Depict the EXACT subject requested by the user with unmistakable silhouette, natural facial/anatomical/architectural fidelity, rich layered studio or golden-hour lighting, soft gradients (<linearGradient>, <radialGradient>), shadows, catchlights, depth of field bokeh, and foreground/background separation.',
    '- NEVER render generic space/cosmic planets, abstract wireframe hexagons, mountain placeholders, or empty geometric frames unless the user explicitly asked for space or mountains.',
    '- Use 24-48 crafted SVG elements (<path>, <ellipse>, <circle>, <polygon>, <g>) organized cleanly into background bokeh/environment, key & rim lighting, primary hero subject geometry and fine details (eyes, hair strands, textures, clothing, foliage, etc.), and subtle atmospheric foreground highlights.',
    '- Do NOT include <script>, <foreignObject>, external URLs, or event attributes.',
    '- Return pure valid JSON matching the schema.',
  ].join('\n');

  const userPrompt = isVideo
    ? `Synthesize a cinematic ${durationSec}-second ${aspectRatio} (${width}x${height}) keyframe scene and motion plan.\nOriginal request: "${prompt}"\nEnhanced art direction: "${enhancedPrompt}"\nStyle profile: ${profileLabel} | Seed: ${seed}.`
    : `Synthesize a high-craft ${aspectRatio} (${width}x${height}) visual render.\nOriginal request: "${prompt}"\nEnhanced art direction: "${enhancedPrompt}"\nStyle profile: ${profileLabel} | Seed: ${seed}.`;

  const { response, modelUsed } = await generateContentWithCloudFailover(ai, {
    contents: userPrompt,
    config: {
      systemInstruction: sceneInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          summary: { type: Type.STRING },
          paletteHexes: { type: Type.ARRAY, items: { type: Type.STRING } },
          svgMarkup: { type: Type.STRING },
          cameraMotion: { type: Type.STRING },
          ambientParticles: { type: Type.STRING },
          lightingPulseHex: { type: Type.STRING },
          motionCaption: { type: Type.STRING },
        },
        required: ['title', 'summary', 'paletteHexes', 'svgMarkup'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  const parsed = JSON.parse(rawText) as {
    title?: string;
    summary?: string;
    paletteHexes?: string[];
    svgMarkup?: string;
    cameraMotion?: string;
    ambientParticles?: string;
    lightingPulseHex?: string;
    motionCaption?: string;
  };

  const paletteHexes = Array.isArray(parsed.paletteHexes)
    ? parsed.paletteHexes
        .slice(0, 4)
        .map((hex, i) =>
          sanitizeHexColor(hex, ['#1A1412', '#E8B898', '#F59E0B', '#38BDF8'][i] ?? '#00D8FF')
        )
    : ['#1A1412', '#E8B898', '#F59E0B', '#38BDF8'];

  const sanitizedSvg = sanitizeSvgMarkup(parsed.svgMarkup ?? '', width, height);
  if (!sanitizedSvg) {
    throw new Error('Cloud Neural Synth returned invalid or empty scene geometry.');
  }

  const title =
    typeof parsed.title === 'string' && parsed.title.trim()
      ? parsed.title.trim().slice(0, 96)
      : prompt.slice(0, 64);

  const summary =
    typeof parsed.summary === 'string' && parsed.summary.trim()
      ? parsed.summary.trim().slice(0, 320)
      : `Rendered ${aspectRatio} ${outputKind} scene for "${prompt}".`;

  const motionPlan = isVideo
    ? sanitizeMotionPlan(
        {
          cameraMotion: parsed.cameraMotion,
          ambientParticles: parsed.ambientParticles,
          lightingPulseHex: parsed.lightingPulseHex,
          caption: parsed.motionCaption,
        },
        durationSec,
        paletteHexes[1] ?? '#00D8FF',
        summary
      )
    : undefined;

  return {
    title,
    summary,
    paletteHexes,
    svgMarkup: sanitizedSvg,
    motionPlan,
    rawLength: rawText.length,
    modelUsed,
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    const geminiConfigured = Boolean(resolveProviderKey('gemini').key);
    const ollamaCloudConfigured = Boolean(getOllamaApiKey());
    const openaiConfigured = Boolean(resolveProviderKey('openai').key);
    const anthropicConfigured = Boolean(resolveProviderKey('anthropic').key);
    const openrouterConfigured = Boolean(resolveProviderKey('openrouter').key);
    const nvidiaConfigured = Boolean(resolveProviderKey('nvidia').key);
    res.json({
      ok: true,
      geminiConfigured,
      model: MODEL_ID,
      version: APP_VERSION,
      endpoints: [
        '/api/health',
        '/api/forgex/index',
        '/api/forgex/vault/status',
        '/api/forgex/vault/keys',
        '/api/forgex/vault/test',
        '/api/forgex/models/llms-txt',
        '/api/forgex/media/status',
        '/api/forgex/media/generate',
        '/api/auth/me',
        '/api/quartz/license',
        '/api/quartz/domains',
        '/api/quartz/models',
        '/api/quartz/stream',
        '/api/quartz/search',
        '/api/quartz/imagine',
      ],
      providers: {
        geminiConfigured,
        openaiConfigured,
        anthropicConfigured,
        openrouterConfigured,
        nvidiaConfigured,
        ollamaCloudConfigured,
        ollamaLocalUrl: resolveProviderBaseUrl('ollama'),
        forgecoreUrl: FORGECORE_SERVER_URL,
      },
      checkedAt: Date.now(),
    });
  });

  // Multi-Provider API Key Vault (server-side secret storage & masking; never exposes raw keys)
  app.get('/api/forgex/vault/status', (_req, res) => {
    res.json({
      ok: true,
      providers: getAllVaultStatuses(),
      checkedAt: Date.now(),
    });
  });

  app.post('/api/forgex/vault/keys', (req, res) => {
    const body = (req.body ?? {}) as {
      provider?: unknown;
      apiKey?: unknown;
      baseUrl?: unknown;
      clearKey?: unknown;
    };
    if (!isVaultProviderId(body.provider)) {
      res.status(400).json({
        ok: false,
        error: 'Invalid provider. Expected one of: openai, anthropic, gemini, openrouter, nvidia, ollama.',
      });
      return;
    }
    const result = updateVaultProvider({
      provider: body.provider,
      apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
      baseUrl: typeof body.baseUrl === 'string' ? body.baseUrl : undefined,
      clearKey: Boolean(body.clearKey),
    });
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.json({
      ok: true,
      provider: result.status,
      providers: getAllVaultStatuses(),
      checkedAt: Date.now(),
    });
  });

  app.post('/api/forgex/vault/test', async (req, res) => {
    const body = (req.body ?? {}) as { provider?: unknown };
    if (!isVaultProviderId(body.provider)) {
      res.status(400).json({
        ok: false,
        error: 'Invalid provider. Expected one of: openai, anthropic, gemini, openrouter, nvidia, ollama.',
      });
      return;
    }
    const result = await testVaultProviderConnection(body.provider);
    res.json({
      ...result,
      providers: getAllVaultStatuses(),
    });
  });

  app.get('/api/forgex/models/llms-txt', async (req, res) => {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const payload = await fetchNemotronLlmsTxt({ forceRefresh });
    res.json(payload);
  });

  // Enterprise Knowledge RAG Ingestion & Semantic Retrieval
  app.get('/api/forgex/knowledge', (_req, res) => {
    res.json({
      ok: true,
      documents: listKnowledgeDocuments(),
    });
  });

  app.post('/api/forgex/knowledge', (req, res) => {
    const body = (req.body ?? {}) as {
      title?: unknown;
      filename?: unknown;
      content?: unknown;
      mimeType?: unknown;
    };
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (!content) {
      res.status(400).json({ ok: false, error: 'Document content is required.' });
      return;
    }
    const filename =
      typeof body.filename === 'string' && body.filename.trim()
        ? body.filename.trim().slice(0, 160)
        : 'document.txt';
    const title =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 140)
        : filename.replace(/\.[^.]+$/, '');
    const mimeType =
      typeof body.mimeType === 'string' && body.mimeType.trim()
        ? body.mimeType.trim().slice(0, 80)
        : 'text/plain';

    const doc = ingestKnowledgeDocument({ title, filename, content, mimeType });
    res.status(201).json({
      ok: true,
      document: doc,
      documents: listKnowledgeDocuments(),
    });
  });

  app.delete('/api/forgex/knowledge/:id', (req, res) => {
    const id = String(req.params.id ?? '').trim();
    if (!id) {
      res.status(400).json({ ok: false, error: 'Document ID is required.' });
      return;
    }
    const deleted = deleteKnowledgeDocument(id);
    res.json({
      ok: deleted,
      documents: listKnowledgeDocuments(),
    });
  });

  app.post('/api/forgex/knowledge/search', (req, res) => {
    const body = (req.body ?? {}) as { query?: unknown; limit?: unknown };
    const query = typeof body.query === 'string' ? body.query.trim() : '';
    const limit =
      typeof body.limit === 'number' && Number.isFinite(body.limit)
        ? Math.max(1, Math.min(10, Math.round(body.limit)))
        : 4;
    const hits = query ? searchKnowledgeBase(query, limit) : [];
    res.json({ ok: true, query, hits });
  });

  // Signed & SHA-256 Checksummed Desktop App Distribution Bundles
  app.get('/api/forgex/downloads/desktop', (_req, res) => {
    res.json({
      ok: true,
      version: '1.0.0',
      bundles: listDesktopReleaseBundles(),
    });
  });

  app.get('/api/forgex/downloads/desktop/:platform', (req, res) => {
    const platform = String(req.params.platform ?? '').toLowerCase();
    const resolved = getDesktopReleaseBundleDownload(platform);
    if (!resolved) {
      res.status(404).json({ ok: false, error: 'Unknown desktop bundle platform.' });
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-FORGEX-SHA256', resolved.bundle.sha256);
    res.setHeader('X-FORGEX-Signature-ID', resolved.bundle.signatureId);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${resolved.bundle.filename}"`
    );
    res.send(resolved.fileContent);
  });

  app.get('/api/forgex/index', async (_req, res) => {
    const geminiConfigured = Boolean(getAiClient());
    const ollamaCloudConfigured = Boolean(getOllamaApiKey());
    const openaiConfigured = Boolean(resolveProviderKey('openai').key);
    const anthropicConfigured = Boolean(resolveProviderKey('anthropic').key);
    const openrouterConfigured = Boolean(resolveProviderKey('openrouter').key);
    const nvidiaConfigured = Boolean(resolveProviderKey('nvidia').key);
    const [ollamaProbe, forgecoreReachable, mediaRuntimes] = await Promise.all([
      probeLocalOllama(),
      probeForgecoreServer(),
      probeMediaRuntimes(),
    ]);

    const liveEnginesAvailable =
      (geminiConfigured ? 1 : 0) +
      (openrouterConfigured ? 1 : 0) +
      (nvidiaConfigured ? 1 : 0) +
      (openaiConfigured ? 1 : 0) +
      (anthropicConfigured ? 1 : 0) +
      (forgecoreReachable ? 1 : 0) +
      (ollamaProbe.reachable ? 1 : 0) +
      (ollamaCloudConfigured ? 1 : 0);
    const liveMediaEngines = mediaRuntimes.filter((r) => r.reachable).length;

    res.json({
      ok: true,
      version: APP_VERSION,
      evergreenStack: 'ThreadForge Quartz 10.21.0 Core -> FORGEX v1.0',
      routingOrder: [
        'openrouter (OPENROUTER_API_KEY -> nvidia/nemotron-3.5-lightning:free & paid)',
        'nvidia_nim (NVIDIA_API_KEY -> integrate.api.nvidia.com/v1)',
        'openai (OPENAI_API_KEY -> GPT-5 / GPT-4.1 / o3)',
        'anthropic (ANTHROPIC_API_KEY -> Claude Sonnet/Opus/Haiku)',
        'forgecore_native (FORGECORE_SERVER_URL)',
        'ollama_local (OLLAMA_BASE_URL)',
        'ollama_cloud (OLLAMA_CLOUD_URL + OLLAMA_API_KEY)',
        `gemini_hosted (${CLOUD_SYNTH_MODELS.join(' -> ')} + googleSearch grounding)`,
      ],
      providers: {
        geminiConfigured,
        openaiConfigured,
        anthropicConfigured,
        openrouterConfigured,
        nvidiaConfigured,
        ollamaLocalUrl: resolveProviderBaseUrl('ollama'),
        ollamaLocalReachable: ollamaProbe.reachable,
        ollamaLocalModels: ollamaProbe.models,
        ollamaCloudUrl: OLLAMA_CLOUD_URL,
        ollamaCloudConfigured,
        forgecoreUrl: FORGECORE_SERVER_URL,
        forgecoreReachable,
        vaultProviders: getAllVaultStatuses(),
      },
      liveEnginesAvailable,
      liveMediaEngines,
      modelCatalogCount: BUILTIN_MODEL_CATALOG.length + ollamaProbe.models.length,
      capabilities: {
        liveStreaming: liveEnginesAvailable > 0,
        webGrounding: geminiConfigured,
        mediaSpec: geminiConfigured,
        mediaSynthesis: liveMediaEngines > 0,
        workspaceIndexGrounding: true,
        memoryPortability: true,
        zeroChargeOnFailure: true,
      },
      checkedAt: Date.now(),
    });
  });

  app.get('/api/forgex/media/status', async (_req, res) => {
    const runtimes = await probeMediaRuntimes();
    const liveMediaEngines = runtimes.filter((r) => r.reachable).length;
    res.json({
      ok: true,
      runtimes,
      profiles: MEDIA_MODEL_PROFILES,
      failoverOrder: [
        'sd_server (stable-diffusion.cpp on SD_SERVER_URL)',
        'tensorrt (TENSORRT_MEDIA_URL)',
        'onnx (ONNX_MEDIA_URL)',
        'cloud_mesh (CLOUD_MESH_MEDIA_URL / HF FLUX.1-schnell)',
        `scene_synth (Cloud Neural Synth: ${CLOUD_SYNTH_MODELS.join(' -> ')})`,
      ],
      liveMediaEngines,
      checkedAt: Date.now(),
    });
  });

  app.post('/api/forgex/media/generate', async (req, res) => {
    cleanupIdempotencyCache();
    const startedAt = Date.now();
    const body = (req.body ?? {}) as {
      requestId?: unknown;
      prompt?: unknown;
      normalizedPrompt?: unknown;
      outputKind?: unknown;
      aspectRatio?: unknown;
      profileId?: unknown;
      runtime?: unknown;
      steps?: unknown;
      cfgScale?: unknown;
      seed?: unknown;
      durationSec?: unknown;
      strictRuntime?: unknown;
      simulateFault?: unknown;
    };

    const requestId = sanitizeRequestId(body.requestId);
    const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const normalizedPrompt =
      typeof body.normalizedPrompt === 'string' && body.normalizedPrompt.trim()
        ? body.normalizedPrompt.trim()
        : rawPrompt;
    const outputKind: MediaOutputKind = body.outputKind === 'video' ? 'video' : 'image';
    const aspectRatio: MediaAspectRatio = sanitizeAspectRatio(body.aspectRatio);
    const profileId = sanitizeMediaProfileId(
      body.profileId ?? (outputKind === 'video' ? 'forgex-motion-v1' : 'qwen-image-2.1')
    );
    const profile = findMediaModelProfile(profileId);
    const requestedRuntime: MediaRuntimeId = sanitizeMediaRuntimeId(body.runtime);
    const strictRuntime = Boolean(body.strictRuntime);
    const simulateFault = typeof body.simulateFault === 'string' ? body.simulateFault : 'none';

    const rawSteps = Number(body.steps);
    const steps =
      Number.isFinite(rawSteps) && rawSteps >= 4 && rawSteps <= 50
        ? Math.round(rawSteps)
        : profile.defaultSteps;
    const rawCfg = Number(body.cfgScale);
    const cfgScale =
      Number.isFinite(rawCfg) && rawCfg >= 1 && rawCfg <= 20
        ? Math.round(rawCfg * 10) / 10
        : profile.defaultCfgScale;
    const rawSeed = Number(body.seed);
    const seed =
      Number.isFinite(rawSeed) && rawSeed > 0
        ? Math.round(rawSeed)
        : Math.floor(100_000 + Math.random() * 899_999);
    const rawDuration = Number(body.durationSec);
    const durationSec =
      Number.isFinite(rawDuration) && rawDuration >= 3 && rawDuration <= 10
        ? Math.round(rawDuration)
        : 5;

    if (!normalizedPrompt || normalizedPrompt.length > 2000) {
      res.status(400).json({
        requestId,
        category: 'validation',
        title: 'Invalid media generation prompt',
        cause: normalizedPrompt
          ? 'Media prompt exceeds 2,000 characters.'
          : 'Describe the image or video scene you want FORGEX to synthesize.',
        suggestion: 'Provide a clear visual prompt (e.g., "create an image of a lion 16:9") and try again.',
        costMicroUsd: 0,
        billed: false,
      });
      return;
    }

    if (simulateFault === 'rate_limit' || simulateFault === 'auth') {
      const status = simulateFault === 'rate_limit' ? 429 : 403;
      res.status(status).json({
        requestId,
        category: simulateFault,
        title: `Simulated media pipeline fault (${status})`,
        cause: 'Fault simulation blocked /api/forgex/media/generate before invoking synthesis.',
        suggestion: 'Tap Retry to run cleanly. Zero credits ($0.0000) were charged.',
        costMicroUsd: 0,
        billed: false,
      });
      return;
    }

    if (inFlightRequests.has(requestId)) {
      res.status(409).json({
        requestId,
        category: 'validation',
        title: 'Media synthesis already running',
        cause: 'Duplicate request blocked to prevent double billing.',
        suggestion: 'Wait for the current image/video render to finish.',
        costMicroUsd: 0,
        billed: false,
      });
      return;
    }

    const { width, height } = getDimensionsForAspectRatio(aspectRatio);
    const promptOptimization = buildDeterministicEnhancedPrompt(
      normalizedPrompt,
      outputKind,
      aspectRatio
    );
    const effectivePrompt = promptOptimization.enhancedPrompt;

    const runtimeEndpoints: Record<Exclude<MediaRuntimeId, 'auto' | 'scene_synth'>, string> = {
      cloud_mesh: CLOUD_MESH_MEDIA_URL,
      sd_server: SD_SERVER_URL,
      tensorrt: TENSORRT_MEDIA_URL,
      onnx: ONNX_MEDIA_URL,
    };
    const runtimeLabels: Record<Exclude<MediaRuntimeId, 'auto'>, string> = {
      cloud_mesh: 'Cloud Mesh Gateway',
      sd_server: 'sd-server (stable-diffusion.cpp)',
      tensorrt: 'TensorRT Engine',
      onnx: 'ONNX Runtime',
      scene_synth: 'Cloud Neural Synth',
    };

    // Failover cascade order:
    // 1. Primary selected / Local C++ Server (sd-server -> TensorRT -> ONNX)
    // 2. Cloud Mesh API / Hosted Diffusion Cluster (CLOUD_MESH_MEDIA_URL / HF FLUX.1)
    // 3. Seamless Cloud Neural Synth Backup (gemini-4-hydrogen -> gemini-3.1-flash-lite)
    // 4. Explicit HTTP 503 error state if ALL tiers fail (NEVER placeholder space art)
    const candidates: Exclude<MediaRuntimeId, 'auto'>[] = [];
    if (requestedRuntime === 'auto') {
      candidates.push('sd_server', 'tensorrt', 'onnx', 'cloud_mesh', 'scene_synth');
    } else if (strictRuntime) {
      candidates.push(requestedRuntime);
    } else {
      candidates.push(requestedRuntime);
      if (requestedRuntime !== 'sd_server') candidates.push('sd_server');
      if (requestedRuntime !== 'cloud_mesh') candidates.push('cloud_mesh');
      if (requestedRuntime !== 'tensorrt') candidates.push('tensorrt');
      if (requestedRuntime !== 'onnx') candidates.push('onnx');
      if (requestedRuntime !== 'scene_synth') candidates.push('scene_synth');
    }

    inFlightRequests.add(requestId);
    const failureReasons: string[] = [];
    let failoverFrom: string | undefined;
    let failoverReason: string | undefined;

    try {
      // Tier 1 & Tier 2: Local C++ / GPU servers & Cloud Mesh / FLUX.1 Cluster
      for (const candidate of candidates) {
        if (candidate === 'scene_synth') break;

        // Tier 2B: Hugging Face FLUX.1-schnell Cloud Mesh route when HF_API_TOKEN is set and image requested
        if (candidate === 'cloud_mesh' && !CLOUD_MESH_MEDIA_URL && outputKind === 'image' && getHuggingFaceToken()) {
          const hfAttempt = await tryHuggingFaceFluxRuntime({
            prompt: effectivePrompt,
            width,
            height,
            seed,
          });
          if (hfAttempt.ok) {
            const latencyMs = Date.now() - startedAt;
            const costMicroUsd = 90;
            sessionSpentMicroUsd += costMicroUsd;
            completedRequestCache.set(requestId, Date.now() + 60_000);

            const artifact: GeneratedMediaArtifact = {
              id: `media_${requestId}`,
              outputKind,
              title: normalizedPrompt.slice(0, 72),
              summary: `Synthesized ${outputKind} via ${profile.label} on ${hfAttempt.modelLabel} (${width}×${height}).`,
              prompt: rawPrompt || normalizedPrompt,
              normalizedPrompt,
              enhancedPrompt: promptOptimization.enhancedPrompt,
              styleTokens: promptOptimization.styleTokens,
              aspectRatio,
              width,
              height,
              mimeType: hfAttempt.mimeType,
              assetUrl: hfAttempt.assetUrl,
              paletteHexes: ['#0B0D12', '#00F0FF', '#0055FF', '#7B2CBF'],
              profileId: profile.id,
              profileLabel: profile.label,
              runtimeUsed: 'cloud_mesh',
              runtimeLabel: hfAttempt.modelLabel,
              requestedRuntime,
              failoverFrom,
              failoverReason,
              seed,
              steps,
              cfgScale,
              latencyMs,
              costMicroUsd,
              billed: true,
              createdAt: Date.now(),
            };
            res.json({ ok: true, requestId, artifact });
            return;
          }
          console.warn(`[FORGEX Media Failover] ${hfAttempt.reason} -> trying next tier`);
          failureReasons.push(hfAttempt.reason);
          if (!failoverFrom) {
            failoverFrom = runtimeLabels.cloud_mesh;
            failoverReason = hfAttempt.reason;
          }
          continue;
        }

        const endpoint = runtimeEndpoints[candidate];
        if (!endpoint) {
          const reason = `${runtimeLabels[candidate]} not configured`;
          failureReasons.push(reason);
          if (!failoverFrom && requestedRuntime !== 'auto') {
            failoverFrom = runtimeLabels[candidate];
            failoverReason = reason;
          }
          continue;
        }

        const attempt = await tryHttpMediaRuntime({
          runtimeId: candidate,
          baseUrl: endpoint,
          apiKey: candidate === 'cloud_mesh' ? getCloudMeshApiKey() : null,
          outputKind,
          prompt: effectivePrompt,
          profileId: profile.id,
          width,
          height,
          steps,
          cfgScale,
          seed,
          durationSec,
        });

        if (attempt.ok) {
          const latencyMs = Date.now() - startedAt;
          const isLocalRuntime = candidate !== 'cloud_mesh';
          const costMicroUsd = isLocalRuntime ? 0 : 120;
          if (!isLocalRuntime) {
            sessionSpentMicroUsd += costMicroUsd;
          }
          completedRequestCache.set(requestId, Date.now() + 60_000);

          const artifact: GeneratedMediaArtifact = {
            id: `media_${requestId}`,
            outputKind,
            title: normalizedPrompt.slice(0, 72),
            summary: `Synthesized ${outputKind} via ${profile.label} on ${runtimeLabels[candidate]} (${width}×${height}).`,
            prompt: rawPrompt || normalizedPrompt,
            normalizedPrompt,
            enhancedPrompt: promptOptimization.enhancedPrompt,
            styleTokens: promptOptimization.styleTokens,
            aspectRatio,
            width,
            height,
            mimeType: attempt.mimeType,
            assetUrl: attempt.assetUrl,
            posterUrl: attempt.posterUrl,
            paletteHexes: ['#0B0D12', '#00F0FF', '#0055FF', '#7B2CBF'],
            profileId: profile.id,
            profileLabel: profile.label,
            runtimeUsed: candidate,
            runtimeLabel: runtimeLabels[candidate],
            requestedRuntime,
            failoverFrom,
            failoverReason,
            seed,
            steps,
            cfgScale,
            durationSec: outputKind === 'video' ? durationSec : undefined,
            latencyMs,
            costMicroUsd,
            billed: !isLocalRuntime,
            createdAt: Date.now(),
          };

          res.json({ ok: true, requestId, artifact });
          return;
        }

        console.warn(`[FORGEX Media Failover] ${attempt.reason} -> advancing to next cloud tier`);
        failureReasons.push(attempt.reason);
        if (!failoverFrom && (requestedRuntime === candidate || requestedRuntime === 'auto')) {
          failoverFrom = runtimeLabels[candidate];
          failoverReason = attempt.reason;
        }
      }

      // Strict Runtime Mode: explicit 503 with zero charge and NO placeholder graphics
      if (!candidates.includes('scene_synth')) {
        res.status(503).json({
          ok: false,
          requestId,
          category: 'server',
          title: `${runtimeLabels[requestedRuntime as Exclude<MediaRuntimeId, 'auto'>]} unavailable`,
          cause: failureReasons.join('; ') || 'Requested media runtime is offline.',
          suggestion:
            'Start your local sd-server / TensorRT / ONNX runtime (or set CLOUD_MESH_MEDIA_URL), or disable Strict Runtime to enable automatic Cloud Neural Synth failover. Zero credits ($0.0000) charged.',
          costMicroUsd: 0,
          billed: false,
          canRetry: true,
        });
        return;
      }

      // Tier 3: Seamless Cloud Neural Synth Backup (gemini-4-hydrogen -> gemini-3.1-flash-lite)
      // Tier 4: If ALL live tiers fail, return explicit HTTP 503 (NEVER placeholder space art!)
      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          ok: false,
          requestId,
          category: 'auth',
          title: 'All media synthesis tiers unavailable',
          cause: [...failureReasons, 'Server-side GEMINI_API_KEY is not configured'].join('; '),
          suggestion:
            'Start local sd-server (SD_SERVER_URL), configure CLOUD_MESH_MEDIA_URL / HF_API_TOKEN, or set GEMINI_API_KEY in server secrets. Tap Retry once ready ($0.0000 charged).',
          costMicroUsd: 0,
          billed: false,
          canRetry: true,
        });
        return;
      }

      const synthResult = await synthesizeNeuralSceneWithGemini(ai, {
        prompt: normalizedPrompt,
        enhancedPrompt: effectivePrompt,
        outputKind,
        aspectRatio,
        width,
        height,
        profileLabel: profile.label,
        durationSec,
        seed,
      });

      const svgBase64 = Buffer.from(synthResult.svgMarkup, 'utf8').toString('base64');
      const assetUrl = `data:image/svg+xml;base64,${svgBase64}`;
      const latencyMs = Date.now() - startedAt;
      const costMicroUsd = estimateMicroUsd(effectivePrompt.length, synthResult.rawLength);
      sessionSpentMicroUsd += costMicroUsd;
      completedRequestCache.set(requestId, Date.now() + 60_000);

      const finalRuntimeLabel = `Cloud Neural Synth (${synthResult.modelUsed})`;
      const resolvedFailoverFrom =
        requestedRuntime !== 'scene_synth'
          ? failoverFrom ?? 'sd-server (stable-diffusion.cpp)'
          : undefined;
      const resolvedFailoverReason =
        requestedRuntime !== 'scene_synth'
          ? failoverReason ?? 'Local sd-server offline -> routed seamlessly via Cloud Neural Synth'
          : undefined;

      const artifact: GeneratedMediaArtifact = {
        id: `media_${requestId}`,
        outputKind,
        title: synthResult.title,
        summary: synthResult.summary,
        prompt: rawPrompt || normalizedPrompt,
        normalizedPrompt,
        enhancedPrompt: promptOptimization.enhancedPrompt,
        styleTokens: promptOptimization.styleTokens,
        aspectRatio,
        width,
        height,
        mimeType: 'image/svg+xml',
        assetUrl,
        posterUrl: outputKind === 'video' ? assetUrl : undefined,
        motionPlan: synthResult.motionPlan,
        paletteHexes: synthResult.paletteHexes,
        profileId: profile.id,
        profileLabel: profile.label,
        runtimeUsed: 'scene_synth',
        runtimeLabel: finalRuntimeLabel,
        requestedRuntime,
        failoverFrom: resolvedFailoverFrom,
        failoverReason: resolvedFailoverReason,
        seed,
        steps,
        cfgScale,
        durationSec: outputKind === 'video' ? durationSec : undefined,
        latencyMs,
        costMicroUsd,
        billed: true,
        createdAt: Date.now(),
      };

      res.json({ ok: true, requestId, artifact });
    } catch (err) {
      const classified = classifyGeminiError(err);
      const allReasons = [...failureReasons, classified.cause].filter(Boolean).join(' · ');
      res.status(classified.status === 502 ? 503 : classified.status).json({
        ok: false,
        requestId,
        ...classified,
        title: 'Media synthesis temporarily unavailable across all tiers',
        cause: allReasons.slice(0, 260),
        suggestion:
          'Local sd-server is offline and cloud synthesis endpoints are temporarily busy. Tap Retry to reconnect ($0.0000 charged).',
        costMicroUsd: 0,
        billed: false,
        canRetry: true,
      });
    } finally {
      inFlightRequests.delete(requestId);
    }
  });

  app.get('/api/quartz/models', async (_req, res) => {
    const geminiConfigured = Boolean(getAiClient());
    const ollamaCloudConfigured = Boolean(getOllamaApiKey());
    const openaiConfigured = Boolean(resolveProviderKey('openai').key);
    const anthropicConfigured = Boolean(resolveProviderKey('anthropic').key);
    const openrouterConfigured = Boolean(resolveProviderKey('openrouter').key);
    const nvidiaConfigured = Boolean(resolveProviderKey('nvidia').key);
    const ollamaLocalUrl = resolveProviderBaseUrl('ollama');
    const [ollamaProbe, forgecoreReachable] = await Promise.all([
      probeLocalOllama(),
      probeForgecoreServer(),
    ]);

    const discoveredEntries: ModelCatalogEntry[] = ollamaProbe.models
      .filter((name) => !BUILTIN_MODEL_CATALOG.some((m) => m.id === name && m.provider === 'ollama_local'))
      .map((name) => ({
        id: name,
        label: name,
        provider: 'ollama_local',
        pricingTier: 'local',
        contextWindow: 'Local',
        capabilities: ['chat', 'code', 'local'],
        costHint: '$0.00 · Installed locally',
        vaultProvider: 'ollama',
        summary: `Installed locally in Ollama (${ollamaLocalUrl})`,
        supportsCode: true,
        supportsReasoning: true,
        localOnly: true,
        discovered: true,
      }));

    res.json({
      models: [...BUILTIN_MODEL_CATALOG, ...discoveredEntries],
      providers: {
        geminiConfigured,
        openaiConfigured,
        anthropicConfigured,
        openrouterConfigured,
        nvidiaConfigured,
        ollamaLocalUrl,
        ollamaLocalReachable: ollamaProbe.reachable,
        ollamaLocalModels: ollamaProbe.models,
        ollamaCloudUrl: OLLAMA_CLOUD_URL,
        ollamaCloudConfigured,
        forgecoreUrl: FORGECORE_SERVER_URL,
        forgecoreReachable,
        vaultProviders: getAllVaultStatuses(),
      },
      checkedAt: Date.now(),
    });
  });

  app.get('/api/auth/me', (_req, res) => {
    const oidcIssuerConfigured = Boolean(process.env.QUARTZ_OIDC_ISSUER?.trim());
    res.json({
      authenticated: false,
      principal: 'Preview Operator (Unauthenticated Local Session)',
      surface: 'threadforgeofficial.com',
      entitlementMode: 'guest_preview',
      oidcIssuerConfigured,
      checkedAt: Date.now(),
    });
  });

  app.get('/api/quartz/license', (_req, res) => {
    res.json({
      version: APP_VERSION,
      policyKeyId: OWNER_POLICY_KEY_ID,
      verificationStatus: 'local_preview',
      tier: 'FORGEX v1.0 Studio Preview',
      sessionSpentMicroUsd,
      sessionBudgetMicroUsd: SESSION_BUDGET_MICRO_USD,
      zeroChargeOnFailure: true,
      maxAutoRetries: 0,
      billingProviderConfigured: false,
      checkedAt: Date.now(),
    });
  });

  app.get('/api/quartz/domains', (_req, res) => {
    res.json({
      release: QUARTZ_RELEASE_META,
      domains: QUARTZ_DOMAINS,
      checkedAt: Date.now(),
    });
  });

  // Safe static headers for Android installer distribution under /downloads/quartz/
  app.use('/downloads/quartz', (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.path.endsWith('.apk') || req.path.endsWith('.aab')) {
      res.setHeader('Content-Disposition', 'attachment');
      res.setHeader('Cache-Control', 'public, max-age=3600');
    }
    next();
  });
  app.use(
    '/downloads/quartz',
    express.static(path.resolve(__dirname, 'public/downloads/quartz'))
  );

  app.post('/api/quartz/stream', async (req, res) => {
    cleanupIdempotencyCache();
    const startedAt = Date.now();
    const body = (req.body ?? {}) as StreamRequestBody;
    const requestId = sanitizeRequestId(body.requestId);
    const modeId = body.modeId;
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const provider = sanitizeProvider(body.provider);
    const selectedModelId = sanitizeModelId(body.modelId, provider);
    const reasoningDepth = sanitizeReasoningDepth(body.reasoningDepth);
    const simulateFault = typeof body.simulateFault === 'string' ? body.simulateFault : 'none';

    if (!isValidModeId(modeId)) {
      res.status(400).json({
        requestId,
        category: 'validation',
        title: 'Unsupported mode selected',
        cause: 'Mode must be one of chat, code, media, apps, or games.',
        suggestion: 'Select a valid mode in the FORGEX switcher and retry.',
        costMicroUsd: 0,
        billed: false,
      });
      return;
    }

    if (!prompt || prompt.length > 8000) {
      res.status(400).json({
        requestId,
        category: 'validation',
        title: 'Invalid prompt input',
        cause: prompt
          ? 'Prompt exceeds the 8,000-character request limit.'
          : 'Prompt cannot be empty.',
        suggestion: 'Enter a concise prompt and try again.',
        costMicroUsd: 0,
        billed: false,
      });
      return;
    }

    if (inFlightRequests.has(requestId) || completedRequestCache.has(requestId)) {
      res.status(409).json({
        requestId,
        category: 'validation',
        title: 'Duplicate request blocked',
        cause: 'This request ID is already in flight or recently completed. Credit drain prevented.',
        suggestion: 'Wait for the active response or submit a fresh turn.',
        costMicroUsd: 0,
        billed: false,
      });
      return;
    }

    if (simulateFault === 'rate_limit') {
      res.status(429).json({
        requestId,
        category: 'rate_limit',
        title: 'Simulated rate limit (429)',
        cause: 'Fault simulation triggered a 429 Too Many Requests response to verify recovery UX.',
        suggestion: 'Tap Retry (auto-clears fault) or tap Use Local Fallback. Zero credits were charged.',
        costMicroUsd: 0,
        billed: false,
      });
      return;
    }

    if (simulateFault === 'auth') {
      res.status(403).json({
        requestId,
        category: 'auth',
        title: 'Simulated credential failure (403)',
        cause: 'Fault simulation triggered an authentication failure to verify recovery controls.',
        suggestion: 'Tap Retry or switch to Local Fallback. Zero credits were charged.',
        costMicroUsd: 0,
        billed: false,
      });
      return;
    }

    const ai = getAiClient();
    const ollamaCloudKey = getOllamaApiKey();
    const modeDef = QUARTZ_MODES[modeId];
    const history = sanitizeHistory(body.history);
    const workspaceContext = sanitizeWorkspaceContext(body.workspaceContext);
    const workspaceIndex = sanitizeWorkspaceIndex(body.workspaceIndex);
    const executionEnv =
      body.executionEnv === 'local' || body.executionEnv === 'offline'
        ? body.executionEnv
        : 'remote';
    const webSearchEnabled =
      Boolean(body.webSearchEnabled) || Boolean(workspaceIndex?.webSearchEnabled);
    const projectScope =
      (typeof body.projectScope === 'string' && body.projectScope.trim()
        ? body.projectScope.trim().slice(0, 80)
        : workspaceIndex?.activeProjectName) || '';
    const scopeHeader = projectScope ? `[Active Project: ${projectScope}]\n` : '';
    const contextBlock =
      workspaceContext.length > 0
        ? workspaceContext
            .map((file) => `[Attached Context: ${file.path}]\n\`\`\`\n${file.content}\n\`\`\``)
            .join('\n\n') + '\n\n'
        : '';
    const effectiveUserPrompt = `${scopeHeader}${contextBlock}${prompt}`;
    const inputChars =
      effectiveUserPrompt.length + history.reduce((acc, item) => acc + item.content.length, 0);

    inFlightRequests.add(requestId);
    const upstreamAbort = new AbortController();
    let clientDisconnected = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
        upstreamAbort.abort();
      }
    });

    const beginSse = () => {
      if (res.headersSent) return;
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
    };

    const writeEvent = (event: string, payload: Record<string, unknown>) => {
      if (res.writableEnded) return;
      beginSse();
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      if (simulateFault === 'stream_disconnect') {
        writeEvent('meta', {
          requestId,
          modeId,
          provider,
          requestedProvider: provider,
          requestedModel: selectedModelId,
          model: selectedModelId,
          route: 'cloud_api',
        });
        await new Promise((r) => setTimeout(r, 280));
        if (!clientDisconnected) {
          writeEvent('delta', {
            text: `Connecting to FORGEX ${modeDef.label} (${selectedModelId})…`,
          });
        }
        await new Promise((r) => setTimeout(r, 260));
        if (!clientDisconnected) {
          writeEvent('error', {
            requestId,
            category: 'stream_disconnect',
            title: 'Stream disconnected mid-response',
            cause:
              'Simulated mid-stream transport drop interrupted token delivery before completion.',
            suggestion:
              'Zero credits were charged for this incomplete turn. Tap Retry or inspect offline workspace tools.',
            costMicroUsd: 0,
            billed: false,
          });
        }
        return;
      }

      const [forgecoreReachable, ollamaProbe] = await Promise.all([
        provider === 'forgecore' || workspaceIndex ? probeForgecoreServer() : Promise.resolve(false),
        provider === 'ollama_local' || workspaceIndex
          ? probeLocalOllama()
          : Promise.resolve({ reachable: false, models: [] as string[] }),
      ]);

      let systemInstruction = buildDepthInstruction(
        modeDef.systemInstruction,
        reasoningDepth,
        selectedModelId
      );

      const { block: indexBlock, indexedItemCount } = buildWorkspaceIndexPromptBlock(
        workspaceIndex,
        executionEnv,
        {
          forgecoreReachable,
          ollamaLocalReachable: ollamaProbe.reachable,
          ollamaCloudConfigured: Boolean(ollamaCloudKey),
          geminiConfigured: Boolean(ai),
        }
      );
      if (indexBlock) {
        systemInstruction = `${systemInstruction}\n\n${indexBlock}`;
      }

      if (body.personalization && typeof body.personalization === 'object') {
        const p = body.personalization as Record<string, unknown>;
        const hints: string[] = [];
        if (typeof p.preferredName === 'string' && p.preferredName.trim()) {
          hints.push(`Address the user as ${p.preferredName.trim().slice(0, 60)} when natural.`);
        }
        if (typeof p.responseStyle === 'string' && p.responseStyle.trim()) {
          hints.push(`Preferred tone/style: ${p.responseStyle.trim().slice(0, 32)}.`);
        }
        if (typeof p.customInstructions === 'string' && p.customInstructions.trim()) {
          hints.push(`User custom instructions: ${p.customInstructions.trim().slice(0, 800)}`);
        }
        if (Array.isArray(p.memories) && p.memories.length > 0) {
          const cleanMems = p.memories
            .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
            .slice(0, 12)
            .map((m) => `- ${m.trim().slice(0, 240)}`);
          if (cleanMems.length > 0) {
            hints.push(`Relevant FORGEX workspace memories:\n${cleanMems.join('\n')}`);
          }
        }
        if (hints.length > 0) {
          systemInstruction = `${systemInstruction}\n\n${hints.join('\n')}`;
        }
      }

      const attachNemotronRef = body.attachNemotronLlmsTxt !== false;
      const nemotronRefBlock = await buildNemotronReferencePromptBlock(
        selectedModelId,
        attachNemotronRef
      );
      if (nemotronRefBlock) {
        systemInstruction = `${systemInstruction}\n\n${nemotronRefBlock}`;
      }

      if (body.groundKnowledge !== false) {
        const knowledgeCtx = buildKnowledgeGroundingBlock(prompt);
        if (knowledgeCtx.promptBlock) {
          systemInstruction = `${systemInstruction}${knowledgeCtx.promptBlock}`;
        }
      }

      const activeSkillIds = Array.isArray(body.activeSkillIds)
        ? body.activeSkillIds.filter((id): id is string => typeof id === 'string').slice(0, 24)
        : [];
      const skillBlock = buildActiveSkillsDirective(activeSkillIds);
      if (skillBlock) {
        systemInstruction = `${systemInstruction}${skillBlock}`;
      }

      const catalogEntry = findCatalogModel(selectedModelId, BUILTIN_MODEL_CATALOG, provider);
      const isPaidFrontier = catalogEntry.pricingTier === 'paid-frontier';
      let failoverFrom: string | undefined;
      let failoverReason: string | undefined;

      const sendExplicitProviderError = (params: {
        status: number;
        category: ErrorCategory;
        title: string;
        cause: string;
        suggestion: string;
      }) => {
        if (!res.headersSent) {
          res.status(params.status).json({
            requestId,
            category: params.category,
            title: params.title,
            cause: params.cause,
            suggestion: params.suggestion,
            costMicroUsd: 0,
            billed: false,
            canRetry: params.category !== 'auth',
          });
        } else {
          writeEvent('error', {
            requestId,
            category: params.category,
            title: params.title,
            cause: params.cause,
            suggestion: params.suggestion,
            costMicroUsd: 0,
            billed: false,
          });
        }
      };

      // A) OpenRouter (NVIDIA Nemotron 3.5 Lightning :free & paid, DeepSeek, Qwen3, Claude/GPT via OpenRouter)
      if (provider === 'openrouter') {
        const { key: orKey } = resolveProviderKey('openrouter');
        const orBase = resolveProviderBaseUrl('openrouter');

        if (!orKey) {
          if (isPaidFrontier) {
            sendExplicitProviderError({
              status: 402,
              category: 'auth',
              title: `${catalogEntry.label} requires OPENROUTER_API_KEY`,
              cause:
                'This Paid Frontier model requires an OpenRouter API key with credits. FORGEX will never silently substitute canned fallback text for a paid frontier model.',
              suggestion:
                'Open Settings → API Key Vault to save OPENROUTER_API_KEY, or select NVIDIA: Nemotron 3.5 Lightning (Free) / Gemini Free Tier ($0.0000 charged).',
            });
            return;
          }
          failoverFrom = `OpenRouter (${selectedModelId})`;
          failoverReason = 'OPENROUTER_API_KEY not configured in Vault or server env.';
        } else {
          let firstTokenMs: number | undefined;
          let sentMeta = false;
          const orResult = await streamOpenAiCompatibleChat({
            endpointUrl: `${orBase}/chat/completions`,
            apiKey: orKey,
            modelId: selectedModelId,
            systemInstruction,
            history,
            userPrompt: effectiveUserPrompt,
            extraHeaders: {
              'HTTP-Referer': 'https://threadforge.live',
              'X-Title': 'FORGEX v1.0',
            },
            signal: upstreamAbort.signal,
            onDelta: (chunk) => {
              if (clientDisconnected) return;
              if (!sentMeta) {
                sentMeta = true;
                writeEvent('meta', {
                  requestId,
                  modeId,
                  provider: 'openrouter',
                  requestedProvider: provider,
                  requestedModel: selectedModelId,
                  model: selectedModelId,
                  adapterLabel: selectedModelId.includes(':free')
                    ? 'OpenRouter Free Tier'
                    : 'OpenRouter API',
                  indexedItemCount,
                  webGrounded: false,
                  route: 'cloud_api',
                });
              }
              if (firstTokenMs === undefined) firstTokenMs = Date.now() - startedAt;
              writeEvent('delta', { text: chunk });
            },
          });

          if (orResult.ok && orResult.emittedChars > 0) {
            if (!clientDisconnected) {
              const latencyMs = Date.now() - startedAt;
              const isFreeModel = selectedModelId.endsWith(':free');
              const costMicroUsd = isFreeModel ? 0 : estimateMicroUsd(inputChars, orResult.emittedChars);
              if (!isFreeModel) sessionSpentMicroUsd += costMicroUsd;
              completedRequestCache.set(requestId, Date.now() + 60_000);
              writeEvent('done', {
                requestId,
                emittedChars: orResult.emittedChars,
                provider: 'openrouter',
                requestedProvider: provider,
                requestedModel: selectedModelId,
                model: selectedModelId,
                adapterLabel: isFreeModel ? 'OpenRouter Free Tier' : 'OpenRouter API',
                indexedItemCount,
                webGrounded: false,
                latencyMs,
                firstTokenMs: firstTokenMs ?? latencyMs,
                costMicroUsd,
                billed: !isFreeModel,
              });
            }
            return;
          }

          const errStatus = !orResult.ok ? orResult.status : 502;
          const errMsg = !orResult.ok ? orResult.message : 'OpenRouter returned empty output.';
          if (isPaidFrontier || (!orResult.ok && orResult.isAuth)) {
            sendExplicitProviderError({
              status: errStatus,
              category: errStatus === 429 ? 'rate_limit' : errStatus === 401 || errStatus === 402 || errStatus === 403 ? 'auth' : 'server',
              title: `OpenRouter error (HTTP ${errStatus})`,
              cause: errMsg,
              suggestion:
                errStatus === 402
                  ? 'Add OpenRouter credits or switch to nvidia/nemotron-3.5-lightning:free ($0.0000 charged).'
                  : 'Verify OPENROUTER_API_KEY in Settings → API Key Vault and tap Test Connection ($0.0000 charged).',
            });
            return;
          }
          failoverFrom = `OpenRouter (${selectedModelId})`;
          failoverReason = `OpenRouter HTTP ${errStatus}: ${errMsg}`;
        }
      }

      // B) NVIDIA NIM Direct API (Nemotron 3.5 Lightning, Super 49B, Ultra 253B)
      if (provider === 'nvidia') {
        const { key: nvKey } = resolveProviderKey('nvidia');
        const nvBase = resolveProviderBaseUrl('nvidia');

        if (!nvKey) {
          if (isPaidFrontier) {
            sendExplicitProviderError({
              status: 402,
              category: 'auth',
              title: `${catalogEntry.label} requires NVIDIA_API_KEY`,
              cause: 'NVIDIA NIM frontier models require a valid NVIDIA_API_KEY.',
              suggestion:
                'Save NVIDIA_API_KEY in Settings → API Key Vault or switch to a Free / Local model ($0.0000 charged).',
            });
            return;
          }
          failoverFrom = `NVIDIA NIM (${selectedModelId})`;
          failoverReason = 'NVIDIA_API_KEY not configured in Vault or server env.';
        } else {
          let firstTokenMs: number | undefined;
          let sentMeta = false;
          const nvResult = await streamOpenAiCompatibleChat({
            endpointUrl: `${nvBase}/chat/completions`,
            apiKey: nvKey,
            modelId: selectedModelId,
            systemInstruction,
            history,
            userPrompt: effectiveUserPrompt,
            signal: upstreamAbort.signal,
            onDelta: (chunk) => {
              if (clientDisconnected) return;
              if (!sentMeta) {
                sentMeta = true;
                writeEvent('meta', {
                  requestId,
                  modeId,
                  provider: 'nvidia',
                  requestedProvider: provider,
                  requestedModel: selectedModelId,
                  model: selectedModelId,
                  adapterLabel: 'NVIDIA NIM API',
                  indexedItemCount,
                  webGrounded: false,
                  route: 'cloud_api',
                });
              }
              if (firstTokenMs === undefined) firstTokenMs = Date.now() - startedAt;
              writeEvent('delta', { text: chunk });
            },
          });

          if (nvResult.ok && nvResult.emittedChars > 0) {
            if (!clientDisconnected) {
              const latencyMs = Date.now() - startedAt;
              const costMicroUsd = estimateMicroUsd(inputChars, nvResult.emittedChars);
              sessionSpentMicroUsd += costMicroUsd;
              completedRequestCache.set(requestId, Date.now() + 60_000);
              writeEvent('done', {
                requestId,
                emittedChars: nvResult.emittedChars,
                provider: 'nvidia',
                requestedProvider: provider,
                requestedModel: selectedModelId,
                model: selectedModelId,
                adapterLabel: 'NVIDIA NIM API',
                indexedItemCount,
                webGrounded: false,
                latencyMs,
                firstTokenMs: firstTokenMs ?? latencyMs,
                costMicroUsd,
                billed: true,
              });
            }
            return;
          }

          const errStatus = !nvResult.ok ? nvResult.status : 502;
          const errMsg = !nvResult.ok ? nvResult.message : 'NVIDIA NIM returned empty output.';
          if (isPaidFrontier || (!nvResult.ok && nvResult.isAuth)) {
            sendExplicitProviderError({
              status: errStatus,
              category: errStatus === 429 ? 'rate_limit' : errStatus === 401 || errStatus === 403 ? 'auth' : 'server',
              title: `NVIDIA NIM error (HTTP ${errStatus})`,
              cause: errMsg,
              suggestion:
                'Verify NVIDIA_API_KEY and NIM base URL in Settings → API Key Vault ($0.0000 charged).',
            });
            return;
          }
          failoverFrom = `NVIDIA NIM (${selectedModelId})`;
          failoverReason = `NVIDIA NIM HTTP ${errStatus}: ${errMsg}`;
        }
      }

      // C) OpenAI (Paid Frontier: GPT-5, GPT-4.1 Mini, o3) — strictly gated, zero fake fallback
      if (provider === 'openai') {
        const { key: openaiKey } = resolveProviderKey('openai');
        const openaiBase = resolveProviderBaseUrl('openai');
        if (!openaiKey) {
          sendExplicitProviderError({
            status: 402,
            category: 'auth',
            title: `${catalogEntry.label} requires OPENAI_API_KEY`,
            cause:
              'Paid Frontier OpenAI models require a valid OPENAI_API_KEY configured in the server environment or API Key Vault.',
            suggestion:
              'Open Settings → API Key Vault to add OPENAI_API_KEY (and optional custom base URL), or switch to a Free / Local model ($0.0000 charged).',
          });
          return;
        }

        let firstTokenMs: number | undefined;
        let sentMeta = false;
        const oaResult = await streamOpenAiCompatibleChat({
          endpointUrl: `${openaiBase}/chat/completions`,
          apiKey: openaiKey,
          modelId: selectedModelId,
          systemInstruction,
          history,
          userPrompt: effectiveUserPrompt,
          signal: upstreamAbort.signal,
          onDelta: (chunk) => {
            if (clientDisconnected) return;
            if (!sentMeta) {
              sentMeta = true;
              writeEvent('meta', {
                requestId,
                modeId,
                provider: 'openai',
                requestedProvider: provider,
                requestedModel: selectedModelId,
                model: selectedModelId,
                adapterLabel: 'OpenAI API',
                indexedItemCount,
                webGrounded: false,
                route: 'cloud_api',
              });
            }
            if (firstTokenMs === undefined) firstTokenMs = Date.now() - startedAt;
            writeEvent('delta', { text: chunk });
          },
        });

        if (oaResult.ok && oaResult.emittedChars > 0) {
          if (!clientDisconnected) {
            const latencyMs = Date.now() - startedAt;
            const costMicroUsd = estimateMicroUsd(inputChars, oaResult.emittedChars);
            sessionSpentMicroUsd += costMicroUsd;
            completedRequestCache.set(requestId, Date.now() + 60_000);
            writeEvent('done', {
              requestId,
              emittedChars: oaResult.emittedChars,
              provider: 'openai',
              requestedProvider: provider,
              requestedModel: selectedModelId,
              model: selectedModelId,
              adapterLabel: 'OpenAI API',
              indexedItemCount,
              webGrounded: false,
              latencyMs,
              firstTokenMs: firstTokenMs ?? latencyMs,
              costMicroUsd,
              billed: true,
            });
          }
          return;
        }

        const errStatus = !oaResult.ok ? oaResult.status : 502;
        const errMsg = !oaResult.ok ? oaResult.message : 'OpenAI returned empty output.';
        sendExplicitProviderError({
          status: errStatus,
          category: errStatus === 429 ? 'rate_limit' : errStatus === 401 || errStatus === 403 ? 'auth' : 'server',
          title: `OpenAI API error (HTTP ${errStatus})`,
          cause: errMsg,
          suggestion:
            'Check OPENAI_API_KEY and billing balance in Settings → API Key Vault ($0.0000 charged).',
        });
        return;
      }

      // D) Anthropic Claude (Paid Frontier: Sonnet 4.5, Opus 4.1, Haiku 4.5) — strictly gated, zero fake fallback
      if (provider === 'anthropic') {
        const { key: antKey } = resolveProviderKey('anthropic');
        const antBase = resolveProviderBaseUrl('anthropic');
        if (!antKey) {
          sendExplicitProviderError({
            status: 402,
            category: 'auth',
            title: `${catalogEntry.label} requires ANTHROPIC_API_KEY`,
            cause:
              'Paid Frontier Claude models require a valid ANTHROPIC_API_KEY configured in the server environment or API Key Vault.',
            suggestion:
              'Open Settings → API Key Vault to add ANTHROPIC_API_KEY, or switch to a Free / Local model ($0.0000 charged).',
          });
          return;
        }

        let firstTokenMs: number | undefined;
        let sentMeta = false;
        const antResult = await streamAnthropicChat({
          endpointUrl: `${antBase}/messages`,
          apiKey: antKey,
          modelId: selectedModelId,
          systemInstruction,
          history,
          userPrompt: effectiveUserPrompt,
          signal: upstreamAbort.signal,
          onDelta: (chunk) => {
            if (clientDisconnected) return;
            if (!sentMeta) {
              sentMeta = true;
              writeEvent('meta', {
                requestId,
                modeId,
                provider: 'anthropic',
                requestedProvider: provider,
                requestedModel: selectedModelId,
                model: selectedModelId,
                adapterLabel: 'Anthropic Messages API',
                indexedItemCount,
                webGrounded: false,
                route: 'cloud_api',
              });
            }
            if (firstTokenMs === undefined) firstTokenMs = Date.now() - startedAt;
            writeEvent('delta', { text: chunk });
          },
        });

        if (antResult.ok && antResult.emittedChars > 0) {
          if (!clientDisconnected) {
            const latencyMs = Date.now() - startedAt;
            const costMicroUsd = estimateMicroUsd(inputChars, antResult.emittedChars);
            sessionSpentMicroUsd += costMicroUsd;
            completedRequestCache.set(requestId, Date.now() + 60_000);
            writeEvent('done', {
              requestId,
              emittedChars: antResult.emittedChars,
              provider: 'anthropic',
              requestedProvider: provider,
              requestedModel: selectedModelId,
              model: selectedModelId,
              adapterLabel: 'Anthropic Messages API',
              indexedItemCount,
              webGrounded: false,
              latencyMs,
              firstTokenMs: firstTokenMs ?? latencyMs,
              costMicroUsd,
              billed: true,
            });
          }
          return;
        }

        const errStatus = !antResult.ok ? antResult.status : 502;
        const errMsg = !antResult.ok ? antResult.message : 'Anthropic returned empty output.';
        sendExplicitProviderError({
          status: errStatus,
          category: errStatus === 429 || errStatus === 529 ? 'rate_limit' : errStatus === 401 || errStatus === 403 ? 'auth' : 'server',
          title: `Anthropic API error (HTTP ${errStatus})`,
          cause: errMsg,
          suggestion:
            'Check ANTHROPIC_API_KEY and credits in Settings → API Key Vault ($0.0000 charged).',
        });
        return;
      }

      // E) Paid Frontier Gemini tier check (only allow paid-frontier Gemini when user explicitly saved a Gemini key in Vault)
      if (provider === 'gemini' && isPaidFrontier) {
        const gemResolved = resolveProviderKey('gemini');
        if (gemResolved.source !== 'vault' || !gemResolved.key) {
          sendExplicitProviderError({
            status: 402,
            category: 'auth',
            title: `${catalogEntry.label} requires a Paid Gemini API Key`,
            cause:
              'Paid Frontier Gemini models are gated until you configure a paid GEMINI_API_KEY / GOOGLE_API_KEY in Settings → API Key Vault.',
            suggestion:
              'Save your paid Gemini key in Settings → API Key Vault, or switch to Gemini 4 Hydrogen / Gemini 3.1 Flash Lite (Free Tier) ($0.0000 charged).',
          });
          return;
        }
      }

      // 1) Requested Ollama Local (http://localhost:11434 or Vault override)
      if (provider === 'ollama_local') {
        const localOllamaBase = resolveProviderBaseUrl('ollama');
        if (ollamaProbe.reachable) {
          let firstTokenMs: number | undefined;
          let sentMeta = false;
          const ollamaResult = await streamOllamaChat({
            endpointUrl: `${localOllamaBase}/api/chat`,
            modelId: selectedModelId,
            systemInstruction,
            history,
            userPrompt: effectiveUserPrompt,
            signal: upstreamAbort.signal,
            onDelta: (chunk) => {
              if (clientDisconnected) return;
              if (!sentMeta) {
                sentMeta = true;
                writeEvent('meta', {
                  requestId,
                  modeId,
                  provider: 'ollama_local',
                  requestedProvider: provider,
                  requestedModel: selectedModelId,
                  model: selectedModelId,
                  adapterLabel: 'Ollama Local',
                  indexedItemCount,
                  webGrounded: false,
                  route: 'cloud_api',
                });
              }
              if (firstTokenMs === undefined) {
                firstTokenMs = Date.now() - startedAt;
              }
              writeEvent('delta', { text: chunk });
            },
          });

          if (ollamaResult.ok && ollamaResult.emittedChars > 0) {
            if (!clientDisconnected) {
              const latencyMs = Date.now() - startedAt;
              completedRequestCache.set(requestId, Date.now() + 60_000);
              writeEvent('done', {
                requestId,
                emittedChars: ollamaResult.emittedChars,
                provider: 'ollama_local',
                requestedProvider: provider,
                requestedModel: selectedModelId,
                model: selectedModelId,
                adapterLabel: 'Ollama Local',
                indexedItemCount,
                webGrounded: false,
                latencyMs,
                firstTokenMs: firstTokenMs ?? latencyMs,
                costMicroUsd: 0,
                billed: false,
              });
            }
            return;
          }
          failoverFrom = `Ollama Local (${selectedModelId})`;
          failoverReason = !ollamaResult.ok
            ? `Ollama Local returned: ${ollamaResult.message}`
            : `Ollama Local returned empty output for ${selectedModelId}.`;
        } else {
          failoverFrom = `Ollama Local (${selectedModelId})`;
          failoverReason = `Local Ollama daemon unreachable at ${localOllamaBase}.`;
        }
      }

      // 2) Requested Ollama Cloud (https://ollama.com/api with OLLAMA_API_KEY)
      if (provider === 'ollama_cloud') {
        if (!ollamaCloudKey && isPaidFrontier) {
          sendExplicitProviderError({
            status: 402,
            category: 'auth',
            title: `${catalogEntry.label} requires OLLAMA_API_KEY`,
            cause: 'Paid Frontier Ollama Cloud models require OLLAMA_API_KEY configured in the API Key Vault or server env.',
            suggestion: 'Save OLLAMA_API_KEY in Settings → API Key Vault or switch to a Free / Local model ($0.0000 charged).',
          });
          return;
        }
        if (ollamaCloudKey) {
          let firstTokenMs: number | undefined;
          let sentMeta = false;
          const cloudResult = await streamOllamaChat({
            endpointUrl: `${OLLAMA_CLOUD_URL}/chat`,
            bearerToken: ollamaCloudKey,
            modelId: selectedModelId,
            systemInstruction,
            history,
            userPrompt: effectiveUserPrompt,
            signal: upstreamAbort.signal,
            onDelta: (chunk) => {
              if (clientDisconnected) return;
              if (!sentMeta) {
                sentMeta = true;
                writeEvent('meta', {
                  requestId,
                  modeId,
                  provider: 'ollama_cloud',
                  requestedProvider: provider,
                  requestedModel: selectedModelId,
                  model: selectedModelId,
                  adapterLabel: 'Ollama Cloud',
                  indexedItemCount,
                  webGrounded: false,
                  route: 'cloud_api',
                });
              }
              if (firstTokenMs === undefined) {
                firstTokenMs = Date.now() - startedAt;
              }
              writeEvent('delta', { text: chunk });
            },
          });

          if (cloudResult.ok && cloudResult.emittedChars > 0) {
            if (!clientDisconnected) {
              const latencyMs = Date.now() - startedAt;
              completedRequestCache.set(requestId, Date.now() + 60_000);
              writeEvent('done', {
                requestId,
                emittedChars: cloudResult.emittedChars,
                provider: 'ollama_cloud',
                requestedProvider: provider,
                requestedModel: selectedModelId,
                model: selectedModelId,
                adapterLabel: 'Ollama Cloud',
                indexedItemCount,
                webGrounded: false,
                latencyMs,
                firstTokenMs: firstTokenMs ?? latencyMs,
                costMicroUsd: 0,
                billed: false,
              });
            }
            return;
          }
          failoverFrom = `Ollama Cloud (${selectedModelId})`;
          failoverReason = !cloudResult.ok
            ? `Ollama Cloud (${OLLAMA_CLOUD_URL}) unavailable: ${cloudResult.message}`
            : `Ollama Cloud returned empty output for ${selectedModelId}.`;
        } else {
          failoverFrom = `Ollama Cloud (${selectedModelId})`;
          failoverReason = 'OLLAMA_API_KEY is not configured on the server.';
        }
      }

      // 3) Requested Forgecore Native -> tries FORGECORE_SERVER_URL first, then live Gemini Cloud Adapter
      if (provider === 'forgecore') {
        if (forgecoreReachable) {
          let firstTokenMs: number | undefined;
          let sentMeta = false;
          const fcResult = await streamOllamaChat({
            endpointUrl: `${FORGECORE_SERVER_URL}/api/chat`,
            modelId: selectedModelId,
            systemInstruction,
            history,
            userPrompt: effectiveUserPrompt,
            signal: upstreamAbort.signal,
            onDelta: (chunk) => {
              if (clientDisconnected) return;
              if (!sentMeta) {
                sentMeta = true;
                writeEvent('meta', {
                  requestId,
                  modeId,
                  provider: 'forgecore',
                  requestedProvider: provider,
                  requestedModel: selectedModelId,
                  model: selectedModelId,
                  adapterLabel: 'Forgecore Native',
                  indexedItemCount,
                  webGrounded: false,
                  route: 'cloud_api',
                });
              }
              if (firstTokenMs === undefined) {
                firstTokenMs = Date.now() - startedAt;
              }
              writeEvent('delta', { text: chunk });
            },
          });

          if (fcResult.ok && fcResult.emittedChars > 0) {
            if (!clientDisconnected) {
              const latencyMs = Date.now() - startedAt;
              completedRequestCache.set(requestId, Date.now() + 60_000);
              writeEvent('done', {
                requestId,
                emittedChars: fcResult.emittedChars,
                provider: 'forgecore',
                requestedProvider: provider,
                requestedModel: selectedModelId,
                model: selectedModelId,
                adapterLabel: 'Forgecore Native',
                indexedItemCount,
                webGrounded: false,
                latencyMs,
                firstTokenMs: firstTokenMs ?? latencyMs,
                costMicroUsd: 0,
                billed: false,
              });
            }
            return;
          }
          failoverFrom = `Forgecore Native (${selectedModelId})`;
          failoverReason = !fcResult.ok
            ? `Forgecore server error: ${fcResult.message}`
            : `Forgecore server returned empty output.`;
        }
      }

      // 4) Live Hosted Gemini Streaming Engine (direct Gemini, Forgecore Cloud Adapter, or free-tier live failover)
      if (!ai) {
        sendExplicitProviderError({
          status: 503,
          category: 'auth',
          title: 'No live AI provider reachable',
          cause:
            failoverReason ||
            `Requested ${provider}/${selectedModelId}, and no live API key is configured in the Vault or server env.`,
          suggestion:
            'Open Settings → API Key Vault to configure OpenRouter, NVIDIA, OpenAI, Anthropic, Gemini, or start local Ollama ($0.0000 charged).',
        });
        return;
      }

      const geminiModelOrder: string[] =
        provider === 'gemini' && selectedModelId !== MODEL_ID
          ? isPaidFrontier
            ? [selectedModelId]
            : [selectedModelId, ...CLOUD_SYNTH_MODELS.filter((m) => m !== selectedModelId)]
          : [...CLOUD_SYNTH_MODELS];

      const contents = [
        ...history.map((turn) => ({
          role: turn.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: turn.content }],
        })),
        {
          role: 'user',
          parts: [{ text: effectiveUserPrompt }],
        },
      ];

      let stream: Awaited<ReturnType<GoogleGenAI['models']['generateContentStream']>> | null = null;
      let activeGeminiModel = geminiModelOrder[0];
      let lastGeminiErr: unknown;

      for (let i = 0; i < geminiModelOrder.length; i++) {
        const candidateModel = geminiModelOrder[i];
        const streamConfig: {
          systemInstruction: string;
          thinkingConfig?: { thinkingLevel: ThinkingLevel };
          tools?: Array<{ googleSearch: Record<string, never> }>;
        } = {
          systemInstruction,
        };
        if (candidateModel === 'gemini-4-hydrogen' || candidateModel.startsWith('gemini-4-')) {
          streamConfig.thinkingConfig = {
            thinkingLevel: mapReasoningToThinkingLevel(reasoningDepth),
          };
        }
        if (webSearchEnabled) {
          streamConfig.tools = [{ googleSearch: {} }];
        }

        try {
          stream = await ai.models.generateContentStream({
            model: candidateModel,
            contents,
            config: streamConfig,
          });
          activeGeminiModel = candidateModel;
          break;
        } catch (err) {
          lastGeminiErr = err;
          if (isTransientCloudError(err) && i < geminiModelOrder.length - 1) {
            console.warn(
              `[FORGEX Stream Failover] ${candidateModel} transient failure -> trying ${geminiModelOrder[i + 1]}`
            );
            continue;
          }
          throw err;
        }
      }

      if (!stream) {
        throw lastGeminiErr ?? new Error('Unable to open Gemini stream.');
      }

      const resolvedProvider: ProviderId =
        provider === 'forgecore' && !failoverFrom ? 'forgecore' : 'gemini';
      const resolvedModelLabel =
        resolvedProvider === 'forgecore' ? selectedModelId : activeGeminiModel;
      const adapterLabel = failoverFrom
        ? `Cloud Failover · ${activeGeminiModel}`
        : provider === 'forgecore'
          ? `Forgecore Cloud Adapter · T${catalogEntry.tier ?? 3}`
          : `Gemini · ${activeGeminiModel}`;

      writeEvent('meta', {
        requestId,
        modeId,
        provider: resolvedProvider,
        requestedProvider: provider,
        requestedModel: selectedModelId,
        model: resolvedModelLabel,
        adapterLabel,
        failoverFrom,
        failoverReason,
        indexedItemCount,
        webGrounded: webSearchEnabled,
        route: 'cloud_api',
      });

      let emittedChars = 0;
      let firstTokenMs: number | undefined;
      const groundedSources: GroundedSource[] = [];
      const seenUris = new Set<string>();

      for await (const chunk of stream) {
        if (clientDisconnected) {
          break;
        }
        const rawChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        for (const gc of rawChunks) {
          const uri = gc.web?.uri?.trim();
          const title = gc.web?.title?.trim() || uri;
          if (uri && (uri.startsWith('https://') || uri.startsWith('http://')) && !seenUris.has(uri)) {
            seenUris.add(uri);
            groundedSources.push({ title: title ?? uri, uri });
          }
        }
        const text = chunk.text ?? '';
        if (text) {
          if (firstTokenMs === undefined) {
            firstTokenMs = Date.now() - startedAt;
          }
          emittedChars += text.length;
          writeEvent('delta', { text });
        }
      }

      if (!clientDisconnected) {
        if (emittedChars === 0) {
          writeEvent('error', {
            requestId,
            category: 'server',
            title: 'Empty model response',
            cause: 'The model completed without returning text tokens.',
            suggestion: 'Zero credits were charged. Tap Retry or rephrase your prompt.',
            costMicroUsd: 0,
            billed: false,
          });
        } else {
          const latencyMs = Date.now() - startedAt;
          const costMicroUsd = estimateMicroUsd(inputChars, emittedChars);
          sessionSpentMicroUsd += costMicroUsd;
          completedRequestCache.set(requestId, Date.now() + 60_000);
          writeEvent('done', {
            requestId,
            emittedChars,
            provider: resolvedProvider,
            requestedProvider: provider,
            requestedModel: selectedModelId,
            model: resolvedModelLabel,
            adapterLabel,
            failoverFrom,
            failoverReason,
            indexedItemCount,
            webGrounded: webSearchEnabled,
            sources: groundedSources.slice(0, 6),
            latencyMs,
            firstTokenMs: firstTokenMs ?? latencyMs,
            costMicroUsd,
            billed: true,
          });
        }
      }
    } catch (err) {
      if (!clientDisconnected) {
        const classified = classifyGeminiError(err);
        if (!res.headersSent) {
          res.status(classified.status).json({ requestId, ...classified });
        } else {
          writeEvent('error', { requestId, ...classified });
        }
      }
    } finally {
      inFlightRequests.delete(requestId);
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  app.post('/api/quartz/search', async (req, res) => {
    cleanupIdempotencyCache();
    const startedAt = Date.now();
    const body = (req.body ?? {}) as {
      requestId?: unknown;
      query?: unknown;
      simulateFault?: unknown;
    };
    const requestId = sanitizeRequestId(body.requestId);
    const query = typeof body.query === 'string' ? body.query.trim() : '';
    const simulateFault = typeof body.simulateFault === 'string' ? body.simulateFault : 'none';

    if (!query || query.length > 1000) {
      res.status(400).json({
        requestId,
        category: 'validation',
        title: 'Invalid search query',
        cause: query ? 'Search query exceeds 1,000 characters.' : 'Search query cannot be empty.',
        suggestion: 'Enter a concise search question and retry.',
        costMicroUsd: 0,
        billed: false,
      });
      return;
    }

    if (simulateFault === 'rate_limit' || simulateFault === 'auth') {
      const status = simulateFault === 'rate_limit' ? 429 : 403;
      res.status(status).json({
        requestId,
        category: simulateFault,
        title: `Simulated search error (${status})`,
        cause: 'Fault simulation blocked /api/quartz/search before invoking upstream grounding.',
        suggestion: 'Tap Retry or switch to Local Fallback. Zero credits were charged.',
        costMicroUsd: 0,
        billed: false,
      });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        requestId,
        category: 'auth',
        degradeToLocal: false,
        title: 'Grounded search unavailable',
        cause: 'Server-side GEMINI_API_KEY is not configured for /api/quartz/search.',
        suggestion: 'Configure GEMINI_API_KEY in server secrets to enable live web grounding ($0.0000 charged).',
        costMicroUsd: 0,
        billed: false,
      });
      return;
    }

    if (inFlightRequests.has(requestId)) {
      res.status(409).json({
        requestId,
        category: 'validation',
        title: 'Search already running',
        cause: 'Duplicate search request blocked to prevent double billing.',
        suggestion: 'Wait for the active grounded search to complete.',
        costMicroUsd: 0,
        billed: false,
      });
      return;
    }

    inFlightRequests.add(requestId);
    try {
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: query,
        config: {
          tools: [{ googleSearch: {} }],
          systemInstruction:
            'You are FORGEX v1.0 Grounded Search by Threadforge Inc. Answer accurately, concisely, and directly using verified web search results. Cite key facts cleanly without filler.',
        },
      });

      const summary = (response.text ?? '').trim();
      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sources: GroundedSource[] = [];
      const seenUris = new Set<string>();

      for (const chunk of rawChunks) {
        const uri = chunk.web?.uri?.trim();
        const title = chunk.web?.title?.trim() || uri;
        if (uri && (uri.startsWith('https://') || uri.startsWith('http://')) && !seenUris.has(uri)) {
          seenUris.add(uri);
          sources.push({ title: title ?? uri, uri });
        }
      }

      if (!summary) {
        res.status(502).json({
          requestId,
          category: 'server',
          title: 'Empty grounded search response',
          cause: 'Search completed without returning a summary.',
          suggestion: 'Zero credits charged. Tap Retry or rephrase your query.',
          costMicroUsd: 0,
          billed: false,
        });
        return;
      }

      const latencyMs = Date.now() - startedAt;
      const costMicroUsd = estimateMicroUsd(query.length, summary.length) + 25;
      sessionSpentMicroUsd += costMicroUsd;
      completedRequestCache.set(requestId, Date.now() + 60_000);

      res.json({
        ok: true,
        requestId,
        model: MODEL_ID,
        summary,
        sources: sources.slice(0, 6),
        latencyMs,
        costMicroUsd,
        billed: true,
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ requestId, ...classified });
    } finally {
      inFlightRequests.delete(requestId);
    }
  });

  app.post('/api/quartz/imagine', async (req, res) => {
    cleanupIdempotencyCache();
    const startedAt = Date.now();
    const body = (req.body ?? {}) as {
      requestId?: unknown;
      prompt?: unknown;
      aspectRatio?: unknown;
      simulateFault?: unknown;
    };
    const requestId = sanitizeRequestId(body.requestId);
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const requestedAspect = sanitizeAspectRatio(body.aspectRatio);
    const simulateFault = typeof body.simulateFault === 'string' ? body.simulateFault : 'none';

    if (!prompt || prompt.length > 2000) {
      res.status(400).json({
        requestId,
        category: 'validation',
        title: 'Invalid media brief',
        cause: prompt ? 'Media brief exceeds 2,000 characters.' : 'Enter a visual brief to generate an asset spec.',
        suggestion: 'Describe your visual asset or screen concept and retry.',
        costMicroUsd: 0,
        billed: false,
      });
      return;
    }

    if (simulateFault === 'rate_limit' || simulateFault === 'auth') {
      const status = simulateFault === 'rate_limit' ? 429 : 403;
      res.status(status).json({
        requestId,
        category: simulateFault,
        title: `Simulated media endpoint error (${status})`,
        cause: 'Fault simulation blocked /api/quartz/imagine before invoking upstream generation.',
        suggestion: 'Tap Retry or verify credentials. Zero credits were charged.',
        costMicroUsd: 0,
        billed: false,
      });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        requestId,
        category: 'auth',
        degradeToLocal: false,
        title: 'Media spec generator unavailable',
        cause: 'Server-side GEMINI_API_KEY is not configured for /api/quartz/imagine.',
        suggestion: 'Configure GEMINI_API_KEY in server secrets to generate structured media specs ($0.0000 charged).',
        costMicroUsd: 0,
        billed: false,
      });
      return;
    }

    inFlightRequests.add(requestId);
    const promptOptimization = buildDeterministicEnhancedPrompt(prompt, 'image', requestedAspect);
    try {
      const { response, modelUsed } = await generateContentWithCloudFailover(ai, {
        contents: `Design a production-ready FORGEX v1.0 visual asset specification for: "${promptOptimization.enhancedPrompt}" (original user request: "${prompt}"). Preferred aspect ratio: ${requestedAspect}.`,
        config: {
          systemInstruction:
            'You are FORGEX v1.0 AI Studio by Threadforge Inc. Produce a crisp, practical JSON visual production specification matching the user subject and lighting mood. Every hex color must be 6-digit #RRGGBB.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              aspectRatio: { type: Type.STRING },
              paletteHexes: { type: Type.ARRAY, items: { type: Type.STRING } },
              compositionNotes: { type: Type.STRING },
              productionPrompt: { type: Type.STRING },
              exportSpecs: { type: Type.ARRAY, items: { type: Type.STRING } },
              focalShape: { type: Type.STRING },
            },
            required: [
              'title',
              'aspectRatio',
              'paletteHexes',
              'compositionNotes',
              'productionPrompt',
              'exportSpecs',
              'focalShape',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText) as Partial<MediaAssetSpec>;

      const paletteHexes = Array.isArray(parsed.paletteHexes)
        ? parsed.paletteHexes
            .slice(0, 4)
            .map((hex, i) =>
              sanitizeHexColor(
                hex,
                ['#0B0D12', '#00F0FF', '#0055FF', '#7B2CBF'][i] ?? '#00D8FF'
              )
            )
        : ['#0B0D12', '#00F0FF', '#0055FF', '#7B2CBF'];

      const spec: MediaAssetSpec = {
        title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : 'FORGEX Asset Spec',
        aspectRatio: sanitizeAspectRatio(parsed.aspectRatio ?? requestedAspect),
        paletteHexes: paletteHexes.length >= 3 ? paletteHexes : ['#0B0D12', '#00F0FF', '#0055FF'],
        compositionNotes:
          typeof parsed.compositionNotes === 'string'
            ? parsed.compositionNotes.trim()
            : 'Centered focal composition with measured contrast and cinematic depth.',
        productionPrompt:
          typeof parsed.productionPrompt === 'string' && parsed.productionPrompt.trim()
            ? parsed.productionPrompt.trim()
            : promptOptimization.enhancedPrompt,
        exportSpecs: Array.isArray(parsed.exportSpecs)
          ? parsed.exportSpecs.filter((s): s is string => typeof s === 'string').slice(0, 4)
          : ['WebP / PNG 2x', 'WCAG AA 4.5:1 overlay contrast'],
        renderMode: 'structured_vector_spec',
        focalShape: sanitizeFocalShape(parsed.focalShape),
      };

      const latencyMs = Date.now() - startedAt;
      const costMicroUsd = estimateMicroUsd(promptOptimization.enhancedPrompt.length, rawText.length);
      sessionSpentMicroUsd += costMicroUsd;
      completedRequestCache.set(requestId, Date.now() + 60_000);

      res.json({
        ok: true,
        requestId,
        model: modelUsed,
        enhancedPrompt: promptOptimization.enhancedPrompt,
        styleTokens: promptOptimization.styleTokens,
        spec,
        latencyMs,
        costMicroUsd,
        billed: true,
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ ok: false, requestId, ...classified, canRetry: true });
    } finally {
      inFlightRequests.delete(requestId);
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (isProd && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FORGEX v1.0 (Threadforge Inc.) server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start FORGEX v1.0 server:', err);
  process.exit(1);
});
