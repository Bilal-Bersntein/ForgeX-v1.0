export interface AdapterHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export type AdapterStreamResult =
  | { ok: true; emittedChars: number }
  | { ok: false; status: number; message: string; isRateLimit?: boolean; isAuth?: boolean };

function extractErrorDetail(rawBody: string, status: number): string {
  if (!rawBody) return `Upstream returned HTTP ${status}`;
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: { message?: string } | string;
      message?: string;
    };
    if (typeof parsed.error === 'string' && parsed.error.trim()) {
      return parsed.error.trim().slice(0, 220);
    }
    if (parsed.error && typeof parsed.error === 'object' && typeof parsed.error.message === 'string') {
      return parsed.error.message.trim().slice(0, 220);
    }
    if (typeof parsed.message === 'string' && parsed.message.trim()) {
      return parsed.message.trim().slice(0, 220);
    }
  } catch {
    // Plain text error body
  }
  return rawBody.slice(0, 220);
}

/**
 * Streams OpenAI-compatible Chat Completions SSE (OpenAI, OpenRouter, NVIDIA NIM).
 */
export async function streamOpenAiCompatibleChat(params: {
  endpointUrl: string;
  apiKey: string;
  modelId: string;
  systemInstruction: string;
  history: AdapterHistoryTurn[];
  userPrompt: string;
  extraHeaders?: Record<string, string>;
  signal: AbortSignal;
  onDelta: (text: string) => void;
}): Promise<AdapterStreamResult> {
  const {
    endpointUrl,
    apiKey,
    modelId,
    systemInstruction,
    history,
    userPrompt,
    extraHeaders,
    signal,
    onDelta,
  } = params;

  let response: Response;
  try {
    response = await fetch(endpointUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
        Authorization: `Bearer ${apiKey}`,
        ...(extraHeaders ?? {}),
      },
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
      message: err instanceof Error ? err.message : 'Upstream endpoint unreachable',
    };
  }

  if (!response.ok || !response.body) {
    const rawErr = await response.text().catch(() => '');
    const status = response.status || 503;
    return {
      ok: false,
      status,
      message: extractErrorDetail(rawErr, status),
      isAuth: status === 401 || status === 402 || status === 403,
      isRateLimit: status === 429,
    };
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json') && !contentType.includes('text/event-stream')) {
    const data = (await response.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content ?? '';
    if (text) {
      onDelta(text);
      return { ok: true, emittedChars: text.length };
    }
    return { ok: false, status: 502, message: 'Upstream returned empty completion payload.' };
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
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith(':') || !line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{
              delta?: { content?: string | null };
              message?: { content?: string | null };
            }>;
          };
          const chunk =
            parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content ?? '';
          if (typeof chunk === 'string' && chunk.length > 0) {
            emittedChars += chunk.length;
            onDelta(chunk);
          }
        } catch {
          // Skip keepalive or partial JSON frame
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  return { ok: true, emittedChars };
}

/**
 * Streams Anthropic Messages API SSE (Claude Sonnet 4.5, Opus 4.1, Haiku 4.5).
 */
export async function streamAnthropicChat(params: {
  endpointUrl: string;
  apiKey: string;
  modelId: string;
  systemInstruction: string;
  history: AdapterHistoryTurn[];
  userPrompt: string;
  signal: AbortSignal;
  onDelta: (text: string) => void;
}): Promise<AdapterStreamResult> {
  const { endpointUrl, apiKey, modelId, systemInstruction, history, userPrompt, signal, onDelta } =
    params;

  let response: Response;
  try {
    response = await fetch(endpointUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: modelId,
        max_tokens: 4096,
        stream: true,
        system: systemInstruction,
        messages: [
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
      message: err instanceof Error ? err.message : 'Anthropic API unreachable',
    };
  }

  if (!response.ok || !response.body) {
    const rawErr = await response.text().catch(() => '');
    const status = response.status || 503;
    return {
      ok: false,
      status,
      message: extractErrorDetail(rawErr, status),
      isAuth: status === 401 || status === 402 || status === 403,
      isRateLimit: status === 429 || status === 529,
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
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload) as {
            type?: string;
            delta?: { type?: string; text?: string };
          };
          if (
            parsed.type === 'content_block_delta' &&
            parsed.delta?.type === 'text_delta' &&
            typeof parsed.delta.text === 'string' &&
            parsed.delta.text.length > 0
          ) {
            emittedChars += parsed.delta.text.length;
            onDelta(parsed.delta.text);
          }
        } catch {
          // Ignore non-delta SSE events
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  return { ok: true, emittedChars };
}
