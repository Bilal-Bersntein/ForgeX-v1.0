import { BUILTIN_MODEL_CATALOG } from '../config/models';
import type {
  AuthSessionContract,
  AutonomyLevel,
  BackendHealth,
  ChatMessage,
  ErrorCategory,
  ForgeXIndexResponse,
  GeneratedMediaArtifact,
  GroundedSource,
  LicenseContract,
  LlmsTxtReferenceResponse,
  MediaAspectRatio,
  MediaAssetSpec,
  MediaModelProfileId,
  MediaOutputKind,
  MediaRuntimeId,
  MediaRuntimeStatusResponse,
  ProviderCatalogResponse,
  ProviderId,
  QuartzModeId,
  ReasoningDepth,
  SimulatedFaultMode,
  VaultProviderId,
  VaultProviderStatus,
  VaultStatusResponse,
  VaultTestResult,
  WorkspaceIndexSnapshot,
} from '../types/quartz';

export class QuartzClientError extends Error {
  readonly requestId?: string;
  readonly category: ErrorCategory;
  readonly title: string;
  readonly causeDetail: string;
  readonly suggestion: string;
  readonly httpStatus?: number;
  readonly canRetry: boolean;
  readonly canUseFallback: boolean;
  readonly costMicroUsd: number;
  readonly billed: boolean;
  readonly degradeToLocal: boolean;

  constructor(params: {
    requestId?: string;
    category: ErrorCategory;
    title: string;
    causeDetail: string;
    suggestion: string;
    httpStatus?: number;
    canRetry?: boolean;
    canUseFallback?: boolean;
    costMicroUsd?: number;
    billed?: boolean;
    degradeToLocal?: boolean;
  }) {
    super(params.causeDetail);
    this.name = 'QuartzClientError';
    this.requestId = params.requestId;
    this.category = params.category;
    this.title = params.title;
    this.causeDetail = params.causeDetail;
    this.suggestion = params.suggestion;
    this.httpStatus = params.httpStatus;
    this.canRetry = params.canRetry ?? true;
    this.canUseFallback = params.canUseFallback ?? true;
    this.costMicroUsd = params.costMicroUsd ?? 0;
    this.billed = params.billed ?? false;
    this.degradeToLocal = params.degradeToLocal ?? false;
  }
}

export interface StreamTurnParams {
  requestId: string;
  modeId: QuartzModeId;
  prompt: string;
  history: Pick<ChatMessage, 'role' | 'content'>[];
  workspaceContext?: Array<{ path: string; content: string }>;
  workspaceIndex?: WorkspaceIndexSnapshot;
  projectScope?: string;
  executionEnv?: 'remote' | 'local' | 'offline';
  webSearchEnabled?: boolean;
  autonomyLevel?: AutonomyLevel;
  provider: ProviderId;
  modelId: string;
  reasoningDepth: ReasoningDepth;
  attachNemotronLlmsTxt?: boolean;
  activeSkillIds?: string[];
  groundKnowledge?: boolean;
  personalization?: {
    customInstructions?: string;
    responseStyle?: string;
    preferredName?: string;
    memories?: string[];
  };
  simulateFault: SimulatedFaultMode;
  signal: AbortSignal;
  onMeta?: (meta: {
    model: string;
    provider?: ProviderId;
    requestedProvider?: ProviderId;
    requestedModel?: string;
    adapterLabel?: string;
    failoverFrom?: string;
    failoverReason?: string;
    webGrounded?: boolean;
    indexedItemCount?: number;
    requestId: string;
  }) => void;
  onDelta: (chunk: string) => void;
}

export interface StreamTurnResult {
  model: string;
  provider?: ProviderId;
  requestedProvider?: ProviderId;
  requestedModel?: string;
  adapterLabel?: string;
  failoverFrom?: string;
  failoverReason?: string;
  webGrounded?: boolean;
  indexedItemCount?: number;
  sources?: GroundedSource[];
  requestId: string;
  latencyMs: number;
  firstTokenMs?: number;
  costMicroUsd: number;
  billed: boolean;
}

export interface GroundedSearchResult {
  requestId: string;
  model: string;
  summary: string;
  sources: GroundedSource[];
  latencyMs: number;
  costMicroUsd: number;
  billed: boolean;
}

export interface MediaSpecResult {
  requestId: string;
  model: string;
  spec: MediaAssetSpec;
  latencyMs: number;
  costMicroUsd: number;
  billed: boolean;
}

export async function fetchBackendHealth(): Promise<BackendHealth> {
  try {
    const response = await fetch('/api/health', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`Health check returned HTTP ${response.status}`);
    }
    const data = (await response.json()) as Partial<BackendHealth>;
    return {
      ok: Boolean(data.ok),
      geminiConfigured: Boolean(data.geminiConfigured),
      model: typeof data.model === 'string' ? data.model : 'gemini-4-hydrogen',
      version: typeof data.version === 'string' ? data.version : '10.21.0',
      endpoints: Array.isArray(data.endpoints) ? data.endpoints : ['/api/health', '/api/quartz/stream'],
      providers: data.providers,
      checkedAt: Date.now(),
    };
  } catch {
    return {
      ok: false,
      geminiConfigured: false,
      model: 'gemini-4-hydrogen',
      version: '10.21.0',
      endpoints: [],
      checkedAt: Date.now(),
    };
  }
}

export async function fetchForgeXIndex(): Promise<ForgeXIndexResponse | null> {
  try {
    const response = await fetch('/api/forgex/index', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    return (await response.json()) as ForgeXIndexResponse;
  } catch {
    return null;
  }
}

export async function fetchProviderCatalog(): Promise<ProviderCatalogResponse> {
  try {
    const response = await fetch('/api/quartz/models', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`Models catalog returned HTTP ${response.status}`);
    }
    const data = (await response.json()) as ProviderCatalogResponse;
    if (Array.isArray(data.models) && data.models.length > 0 && data.providers) {
      return data;
    }
  } catch {
    // Fall back to built-in catalog when offline
  }

  return {
    models: BUILTIN_MODEL_CATALOG,
    providers: {
      geminiConfigured: false,
      openaiConfigured: false,
      anthropicConfigured: false,
      openrouterConfigured: false,
      nvidiaConfigured: false,
      ollamaLocalUrl: 'http://localhost:11434',
      ollamaLocalReachable: false,
      ollamaLocalModels: [],
      ollamaCloudUrl: 'https://ollama.com/api',
      ollamaCloudConfigured: false,
      forgecoreUrl: 'http://127.0.0.1:4173',
      forgecoreReachable: false,
    },
    checkedAt: Date.now(),
  };
}

export async function fetchVaultStatus(): Promise<VaultStatusResponse | null> {
  try {
    const response = await fetch('/api/forgex/vault/status', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    return (await response.json()) as VaultStatusResponse;
  } catch {
    return null;
  }
}

export async function saveVaultProviderKey(params: {
  provider: VaultProviderId;
  apiKey?: string;
  baseUrl?: string;
  clearKey?: boolean;
}): Promise<{
  ok: boolean;
  provider?: VaultProviderStatus;
  providers?: VaultProviderStatus[];
  error?: string;
}> {
  try {
    const response = await fetch('/api/forgex/vault/keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(params),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      provider?: VaultProviderStatus;
      providers?: VaultProviderStatus[];
      error?: string;
    };
    if (!response.ok || !payload.ok) {
      return { ok: false, error: payload.error || `HTTP ${response.status}` };
    }
    return {
      ok: true,
      provider: payload.provider,
      providers: payload.providers,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save provider settings.',
    };
  }
}

export async function testVaultProvider(
  provider: VaultProviderId
): Promise<VaultTestResult & { providers?: VaultProviderStatus[] }> {
  try {
    const response = await fetch('/api/forgex/vault/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ provider }),
    });
    const payload = (await response.json().catch(() => ({}))) as Partial<VaultTestResult> & {
      providers?: VaultProviderStatus[];
      error?: string;
    };
    return {
      ok: Boolean(payload.ok),
      provider,
      status: typeof payload.status === 'number' ? payload.status : response.status,
      latencyMs: typeof payload.latencyMs === 'number' ? payload.latencyMs : 0,
      message: payload.message || payload.error || `HTTP ${response.status}`,
      endpoint: payload.endpoint || '',
      checkedAt: payload.checkedAt || Date.now(),
      providers: payload.providers,
    };
  } catch (err) {
    return {
      ok: false,
      provider,
      status: 503,
      latencyMs: 0,
      message: err instanceof Error ? err.message : 'Network error testing provider connection.',
      endpoint: '',
      checkedAt: Date.now(),
    };
  }
}

export async function fetchNemotronLlmsTxtRef(
  forceRefresh = false
): Promise<LlmsTxtReferenceResponse | null> {
  try {
    const response = await fetch(
      `/api/forgex/models/llms-txt${forceRefresh ? '?refresh=1' : ''}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
      }
    );
    if (!response.ok) return null;
    return (await response.json()) as LlmsTxtReferenceResponse;
  } catch {
    return null;
  }
}

export async function fetchAuthSession(): Promise<AuthSessionContract | null> {
  try {
    const response = await fetch('/api/auth/me', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    return (await response.json()) as AuthSessionContract;
  } catch {
    return null;
  }
}

export async function fetchLicenseContract(): Promise<LicenseContract | null> {
  try {
    const response = await fetch('/api/quartz/license', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    return (await response.json()) as LicenseContract;
  } catch {
    return null;
  }
}

function parseServerErrorPayload(
  raw: unknown,
  httpStatus?: number,
  fallbackRequestId?: string
): QuartzClientError {
  const payload = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const category = (
    typeof payload.category === 'string' ? payload.category : 'server'
  ) as ErrorCategory;
  const title =
    typeof payload.title === 'string'
      ? payload.title
      : httpStatus
        ? `Request failed (HTTP ${httpStatus})`
        : 'Assistant request failed';
  const causeDetail =
    typeof payload.cause === 'string'
      ? payload.cause
      : 'The Quartz backend returned an unexpected error response.';
  const suggestion =
    typeof payload.suggestion === 'string'
      ? payload.suggestion
      : 'Zero credits were charged. Tap Retry or switch to Local Fallback.';

  return new QuartzClientError({
    requestId: typeof payload.requestId === 'string' ? payload.requestId : fallbackRequestId,
    category,
    title,
    causeDetail,
    suggestion,
    httpStatus,
    canRetry: category !== 'validation',
    canUseFallback: category !== 'validation',
    costMicroUsd: 0,
    billed: false,
    degradeToLocal: Boolean(payload.degradeToLocal),
  });
}

export async function streamCloudResponse(params: StreamTurnParams): Promise<StreamTurnResult> {
  const {
    requestId,
    modeId,
    prompt,
    history,
    workspaceContext,
    workspaceIndex,
    projectScope,
    executionEnv,
    webSearchEnabled,
    autonomyLevel,
    provider,
    modelId,
    reasoningDepth,
    attachNemotronLlmsTxt,
    activeSkillIds,
    groundKnowledge,
    personalization,
    simulateFault,
    signal,
    onMeta,
    onDelta,
  } = params;
  const startedAt = Date.now();

  if (simulateFault === 'network') {
    await new Promise((resolve) => setTimeout(resolve, 360));
    if (signal.aborted) {
      throw new QuartzClientError({
        requestId,
        category: 'aborted',
        title: 'Request cancelled',
        causeDetail: 'You stopped the request before a response arrived.',
        suggestion: 'Edit your prompt or tap Retry when ready.',
        canRetry: true,
        canUseFallback: false,
      });
    }
    throw new QuartzClientError({
      requestId,
      category: 'network',
      title: 'Network connection unavailable',
      causeDetail:
        'Simulated offline fault: unable to reach the FORGEX streaming gateway.',
      suggestion:
        'Zero credits were charged. Tap Retry (clears fault) or switch to Offline Workspace Inspector.',
      canRetry: true,
      canUseFallback: true,
      costMicroUsd: 0,
      billed: false,
    });
  }

  let response: Response;
  try {
    response = await fetch('/api/quartz/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        requestId,
        modeId,
        prompt,
        history,
        workspaceContext,
        workspaceIndex,
        projectScope,
        executionEnv,
        webSearchEnabled,
        autonomyLevel,
        provider,
        modelId,
        reasoningDepth,
        attachNemotronLlmsTxt,
        activeSkillIds,
        groundKnowledge,
        personalization,
        simulateFault,
      }),
      signal,
    });
  } catch (err) {
    if (signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new QuartzClientError({
        requestId,
        category: 'aborted',
        title: 'Generation stopped',
        causeDetail: 'Streaming was cancelled by the user.',
        suggestion: 'Zero credits charged for stopped turn. Send a follow-up or retry.',
        canRetry: true,
        canUseFallback: false,
      });
    }
    throw new QuartzClientError({
      requestId,
      category: 'network',
      title: 'Unable to reach FORGEX backend',
      causeDetail:
        err instanceof Error
          ? err.message
          : 'Network error while connecting to /api/quartz/stream.',
      suggestion:
        'Zero credits were charged. Check connectivity and tap Retry, or inspect offline tools.',
      canRetry: true,
      canUseFallback: true,
    });
  }

  if (!response.ok) {
    let parsed: unknown = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = { cause: `HTTP ${response.status} ${response.statusText}` };
    }
    throw parseServerErrorPayload(parsed, response.status, requestId);
  }

  if (!response.body) {
    throw new QuartzClientError({
      requestId,
      category: 'server',
      title: 'Streaming body unavailable',
      causeDetail: 'The server responded without a readable event stream.',
      suggestion: 'Zero credits charged. Tap Retry or inspect offline tools.',
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let resolvedModel = modelId;
  let resolvedProvider: ProviderId = provider;
  let resolvedAdapterLabel: string | undefined;
  let resolvedFailoverFrom: string | undefined;
  let resolvedFailoverReason: string | undefined;
  let resolvedWebGrounded = Boolean(webSearchEnabled);
  let resolvedIndexedItemCount: number | undefined;
  const streamState: {
    donePayload: Partial<StreamTurnResult> | null;
    sawDoneEvent: boolean;
  } = {
    donePayload: null,
    sawDoneEvent: false,
  };

  const processBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    const dataLines: string[] = [];
    let currentEvent = 'message';

    for (const line of lines) {
      if (line.startsWith('event:')) {
        currentEvent = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join('\n');

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawData) as Record<string, unknown>;
    } catch {
      return;
    }

    if (currentEvent === 'meta') {
      if (typeof parsed.model === 'string') {
        resolvedModel = parsed.model;
      }
      if (typeof parsed.provider === 'string') {
        resolvedProvider = parsed.provider as ProviderId;
      }
      if (typeof parsed.adapterLabel === 'string') {
        resolvedAdapterLabel = parsed.adapterLabel;
      }
      if (typeof parsed.failoverFrom === 'string') {
        resolvedFailoverFrom = parsed.failoverFrom;
      }
      if (typeof parsed.failoverReason === 'string') {
        resolvedFailoverReason = parsed.failoverReason;
      }
      if (typeof parsed.webGrounded === 'boolean') {
        resolvedWebGrounded = parsed.webGrounded;
      }
      if (typeof parsed.indexedItemCount === 'number') {
        resolvedIndexedItemCount = parsed.indexedItemCount;
      }
      onMeta?.({
        model: resolvedModel,
        provider: resolvedProvider,
        requestedProvider:
          typeof parsed.requestedProvider === 'string'
            ? (parsed.requestedProvider as ProviderId)
            : provider,
        requestedModel:
          typeof parsed.requestedModel === 'string' ? parsed.requestedModel : modelId,
        adapterLabel: resolvedAdapterLabel,
        failoverFrom: resolvedFailoverFrom,
        failoverReason: resolvedFailoverReason,
        webGrounded: resolvedWebGrounded,
        indexedItemCount: resolvedIndexedItemCount,
        requestId,
      });
    } else if (currentEvent === 'delta') {
      if (typeof parsed.text === 'string' && parsed.text.length > 0) {
        onDelta(parsed.text);
      }
    } else if (currentEvent === 'done') {
      streamState.sawDoneEvent = true;
      const parsedSources = Array.isArray(parsed.sources)
        ? (parsed.sources as GroundedSource[]).filter(
            (s) => s && typeof s.uri === 'string' && typeof s.title === 'string'
          )
        : undefined;
      streamState.donePayload = {
        model: typeof parsed.model === 'string' ? parsed.model : resolvedModel,
        provider:
          typeof parsed.provider === 'string'
            ? (parsed.provider as ProviderId)
            : resolvedProvider,
        requestedProvider:
          typeof parsed.requestedProvider === 'string'
            ? (parsed.requestedProvider as ProviderId)
            : provider,
        requestedModel:
          typeof parsed.requestedModel === 'string' ? parsed.requestedModel : modelId,
        adapterLabel:
          typeof parsed.adapterLabel === 'string'
            ? parsed.adapterLabel
            : resolvedAdapterLabel,
        failoverFrom:
          typeof parsed.failoverFrom === 'string' ? parsed.failoverFrom : resolvedFailoverFrom,
        failoverReason:
          typeof parsed.failoverReason === 'string'
            ? parsed.failoverReason
            : resolvedFailoverReason,
        webGrounded:
          typeof parsed.webGrounded === 'boolean' ? parsed.webGrounded : resolvedWebGrounded,
        indexedItemCount:
          typeof parsed.indexedItemCount === 'number'
            ? parsed.indexedItemCount
            : resolvedIndexedItemCount,
        sources: parsedSources && parsedSources.length > 0 ? parsedSources : undefined,
        requestId,
        latencyMs:
          typeof parsed.latencyMs === 'number' ? parsed.latencyMs : Date.now() - startedAt,
        firstTokenMs:
          typeof parsed.firstTokenMs === 'number' ? parsed.firstTokenMs : undefined,
        costMicroUsd: typeof parsed.costMicroUsd === 'number' ? parsed.costMicroUsd : 0,
        billed: Boolean(parsed.billed),
      };
    } else if (currentEvent === 'error') {
      throw parseServerErrorPayload(
        parsed,
        typeof parsed.status === 'number' ? parsed.status : undefined,
        requestId
      );
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        if (buffer.trim().length > 0) {
          processBlock(buffer.trim());
        }
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        const trimmed = block.trim();
        if (trimmed) {
          processBlock(trimmed);
        }
      }
    }
  } catch (err) {
    if (err instanceof QuartzClientError) {
      throw err;
    }
    if (signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new QuartzClientError({
        requestId,
        category: 'aborted',
        title: 'Generation stopped',
        causeDetail: 'Streaming was stopped before completion.',
        suggestion: 'Zero credits charged. Continue from the partial response or tap Retry.',
        canRetry: true,
        canUseFallback: false,
      });
    }
    throw new QuartzClientError({
      requestId,
      category: 'stream_disconnect',
      title: 'Stream disconnected mid-response',
      causeDetail:
        err instanceof Error ? err.message : 'The SSE connection closed unexpectedly.',
      suggestion: 'Zero credits charged. Tap Retry or inspect offline workspace tools.',
    });
  } finally {
    reader.releaseLock();
  }

  if (!streamState.sawDoneEvent) {
    throw new QuartzClientError({
      requestId,
      category: 'stream_disconnect',
      title: 'Stream ended prematurely',
      causeDetail: 'Connection closed before the completion handshake arrived.',
      suggestion: 'Zero credits charged. Tap Retry or inspect offline workspace tools.',
    });
  }

  const finalPayload = streamState.donePayload;
  return {
    model: finalPayload?.model ?? resolvedModel,
    provider: finalPayload?.provider ?? resolvedProvider,
    requestedProvider: finalPayload?.requestedProvider ?? provider,
    requestedModel: finalPayload?.requestedModel ?? modelId,
    adapterLabel: finalPayload?.adapterLabel ?? resolvedAdapterLabel,
    failoverFrom: finalPayload?.failoverFrom ?? resolvedFailoverFrom,
    failoverReason: finalPayload?.failoverReason ?? resolvedFailoverReason,
    webGrounded: finalPayload?.webGrounded ?? resolvedWebGrounded,
    indexedItemCount: finalPayload?.indexedItemCount ?? resolvedIndexedItemCount,
    sources: finalPayload?.sources,
    requestId,
    latencyMs: finalPayload?.latencyMs ?? Date.now() - startedAt,
    firstTokenMs: finalPayload?.firstTokenMs,
    costMicroUsd: finalPayload?.costMicroUsd ?? 0,
    billed: finalPayload?.billed ?? false,
  };
}

export async function runGroundedSearch(params: {
  requestId: string;
  query: string;
  simulateFault: SimulatedFaultMode;
  signal: AbortSignal;
}): Promise<GroundedSearchResult> {
  const { requestId, query, simulateFault, signal } = params;

  if (simulateFault === 'network') {
    await new Promise((r) => setTimeout(r, 300));
    throw new QuartzClientError({
      requestId,
      category: 'network',
      title: 'Grounded search unreachable',
      causeDetail: 'Simulated offline network error while calling /api/quartz/search.',
      suggestion: 'Zero credits charged. Tap Retry or switch to Local Fallback.',
    });
  }

  let response: Response;
  try {
    response = await fetch('/api/quartz/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ requestId, query, simulateFault }),
      signal,
    });
  } catch (err) {
    if (signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new QuartzClientError({
        requestId,
        category: 'aborted',
        title: 'Search cancelled',
        causeDetail: 'Grounded search was stopped by the user.',
        suggestion: 'Edit your query or retry when ready.',
        canUseFallback: false,
      });
    }
    throw new QuartzClientError({
      requestId,
      category: 'network',
      title: 'Unable to reach /api/quartz/search',
      causeDetail: err instanceof Error ? err.message : 'Network error during grounded search.',
      suggestion: 'Zero credits charged. Tap Retry or switch to Local Fallback.',
    });
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw parseServerErrorPayload(payload, response.status, requestId);
  }

  return {
    requestId,
    model: typeof payload.model === 'string' ? payload.model : 'gemini-4-hydrogen',
    summary: typeof payload.summary === 'string' ? payload.summary : '',
    sources: Array.isArray(payload.sources) ? (payload.sources as GroundedSource[]) : [],
    latencyMs: typeof payload.latencyMs === 'number' ? payload.latencyMs : 0,
    costMicroUsd: typeof payload.costMicroUsd === 'number' ? payload.costMicroUsd : 0,
    billed: Boolean(payload.billed),
  };
}

export async function runMediaImagineSpec(params: {
  requestId: string;
  prompt: string;
  aspectRatio?: MediaAssetSpec['aspectRatio'];
  simulateFault: SimulatedFaultMode;
  signal: AbortSignal;
}): Promise<MediaSpecResult> {
  const { requestId, prompt, aspectRatio = '16:9', simulateFault, signal } = params;

  if (simulateFault === 'network') {
    await new Promise((r) => setTimeout(r, 300));
    throw new QuartzClientError({
      requestId,
      category: 'network',
      title: 'Media studio endpoint unreachable',
      causeDetail: 'Simulated offline network error while calling /api/quartz/imagine.',
      suggestion: 'Zero credits charged. Tap Retry or switch to Local Fallback.',
    });
  }

  let response: Response;
  try {
    response = await fetch('/api/quartz/imagine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ requestId, prompt, aspectRatio, simulateFault }),
      signal,
    });
  } catch (err) {
    if (signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new QuartzClientError({
        requestId,
        category: 'aborted',
        title: 'Media spec cancelled',
        causeDetail: 'Media specification generation was cancelled.',
        suggestion: 'Edit your visual brief or retry when ready.',
        canUseFallback: false,
      });
    }
    throw new QuartzClientError({
      requestId,
      category: 'network',
      title: 'Unable to reach /api/quartz/imagine',
      causeDetail: err instanceof Error ? err.message : 'Network error during media spec generation.',
      suggestion: 'Zero credits charged. Tap Retry or switch to Local Fallback.',
    });
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw parseServerErrorPayload(payload, response.status, requestId);
  }

  return {
    requestId,
    model: typeof payload.model === 'string' ? payload.model : 'gemini-4-hydrogen',
    spec: payload.spec as MediaAssetSpec,
    latencyMs: typeof payload.latencyMs === 'number' ? payload.latencyMs : 0,
    costMicroUsd: typeof payload.costMicroUsd === 'number' ? payload.costMicroUsd : 0,
    billed: Boolean(payload.billed),
  };
}

export async function fetchMediaRuntimeStatus(): Promise<MediaRuntimeStatusResponse | null> {
  try {
    const response = await fetch('/api/forgex/media/status', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    return (await response.json()) as MediaRuntimeStatusResponse;
  } catch {
    return null;
  }
}

export interface GenerateMediaParams {
  requestId: string;
  prompt: string;
  normalizedPrompt?: string;
  outputKind: MediaOutputKind;
  aspectRatio: MediaAspectRatio;
  profileId: MediaModelProfileId;
  runtime: MediaRuntimeId;
  steps?: number;
  cfgScale?: number;
  seed?: number;
  durationSec?: number;
  strictRuntime?: boolean;
  simulateFault: SimulatedFaultMode;
  signal: AbortSignal;
}

export async function generateMediaAsset(
  params: GenerateMediaParams
): Promise<{ requestId: string; artifact: GeneratedMediaArtifact }> {
  const {
    requestId,
    prompt,
    normalizedPrompt,
    outputKind,
    aspectRatio,
    profileId,
    runtime,
    steps,
    cfgScale,
    seed,
    durationSec,
    strictRuntime,
    simulateFault,
    signal,
  } = params;

  if (simulateFault === 'network') {
    await new Promise((r) => setTimeout(r, 300));
    throw new QuartzClientError({
      requestId,
      category: 'network',
      title: 'Media synthesis gateway unreachable',
      causeDetail: 'Simulated offline network error while calling /api/forgex/media/generate.',
      suggestion: 'Zero credits charged ($0.0000). Tap Retry when ready.',
    });
  }

  let response: Response;
  try {
    response = await fetch('/api/forgex/media/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        requestId,
        prompt,
        normalizedPrompt,
        outputKind,
        aspectRatio,
        profileId,
        runtime,
        steps,
        cfgScale,
        seed,
        durationSec,
        strictRuntime,
        simulateFault,
      }),
      signal,
    });
  } catch (err) {
    if (signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new QuartzClientError({
        requestId,
        category: 'aborted',
        title: 'Media generation cancelled',
        causeDetail: 'You cancelled image/video synthesis before completion.',
        suggestion: 'Zero credits charged. Edit your prompt or retry.',
        canUseFallback: false,
      });
    }
    throw new QuartzClientError({
      requestId,
      category: 'network',
      title: 'Unable to reach /api/forgex/media/generate',
      causeDetail:
        err instanceof Error ? err.message : 'Network error during media synthesis.',
      suggestion: 'Zero credits charged ($0.0000). Check connectivity and tap Retry.',
    });
  }

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw parseServerErrorPayload(payload, response.status, requestId);
  }

  if (!payload.artifact || typeof payload.artifact !== 'object') {
    throw new QuartzClientError({
      requestId,
      category: 'server',
      title: 'Incomplete media response',
      causeDetail: 'The media synthesis route returned without an artifact payload.',
      suggestion: 'Zero credits charged ($0.0000). Tap Retry.',
    });
  }

  return {
    requestId: typeof payload.requestId === 'string' ? payload.requestId : requestId,
    artifact: payload.artifact as GeneratedMediaArtifact,
  };
}

