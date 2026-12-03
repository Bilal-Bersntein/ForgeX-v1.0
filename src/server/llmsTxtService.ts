import type { LlmsTxtReferenceResponse } from '../types/quartz.ts';

// Strictly allowlisted official OpenRouter llms.txt reference for NVIDIA: Nemotron 3.5 Lightning
export const NEMOTRON_LLMS_TXT_SOURCE_URL =
  'https://openrouter.ai/nvidia/nemotron-3.5-lightning/llms.txt';

const CACHE_TTL_MS = 15 * 60 * 1000;

interface CachedLlmsTxt {
  payload: LlmsTxtReferenceResponse;
  expiresAt: number;
}

let nemotronCache: CachedLlmsTxt | null = null;

const OFFLINE_SNAPSHOT_CONTENT = `# NVIDIA: Nemotron 3.5 Lightning (OpenRouter Reference)

Source: https://openrouter.ai/nvidia/nemotron-3.5-lightning/llms.txt

## Model Identifiers
- Free Tier: \`nvidia/nemotron-3.5-lightning:free\`
- Standard / Production Tier: \`nvidia/nemotron-3.5-lightning\`
- Direct NVIDIA NIM Endpoint: \`https://integrate.api.nvidia.com/v1/chat/completions\`
- OpenRouter Unified Endpoint: \`https://openrouter.ai/api/v1/chat/completions\`

## Key Capabilities & Guidance
- High-throughput reasoning, multi-step coding, structured JSON output, and tool-calling workloads.
- Supports OpenAI-compatible \`messages\` array with streaming SSE (\`stream: true\`).
- Use \`nvidia/nemotron-3.5-lightning:free\` for zero-cost experimentation under OpenRouter free-tier rate limits, or \`nvidia/nemotron-3.5-lightning\` with OpenRouter credits for production SLA and higher throughput.
- Recommended headers on OpenRouter: \`Authorization: Bearer <OPENROUTER_API_KEY>\`, \`HTTP-Referer\`, and \`X-Title\`.
`;

function extractTitleAndSummary(text: string): {
  title: string;
  summary: string;
  endpoints: string[];
} {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const heading = lines.find((line) => line.startsWith('#'));
  const title = heading
    ? heading.replace(/^#+\s*/, '').slice(0, 120)
    : 'NVIDIA: Nemotron 3.5 Lightning (llms.txt)';

  const bodyLines = lines
    .filter((line) => !line.startsWith('#') && !line.startsWith('```'))
    .slice(0, 3);
  const summary =
    bodyLines.join(' ').slice(0, 260) ||
    'OpenRouter model & API integration reference for NVIDIA: Nemotron 3.5 Lightning.';

  const urlMatches = text.match(/https:\/\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=-]+/g) ?? [];
  const uniqueUrls = Array.from(new Set(urlMatches)).slice(0, 6);

  return { title, summary, endpoints: uniqueUrls };
}

export async function fetchNemotronLlmsTxt(options?: {
  forceRefresh?: boolean;
}): Promise<LlmsTxtReferenceResponse> {
  const now = Date.now();
  if (!options?.forceRefresh && nemotronCache && nemotronCache.expiresAt > now) {
    return {
      ...nemotronCache.payload,
      sourceMode: nemotronCache.payload.sourceMode === 'live' ? 'cached' : nemotronCache.payload.sourceMode,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const resp = await fetch(NEMOTRON_LLMS_TXT_SOURCE_URL, {
      method: 'GET',
      headers: {
        Accept: 'text/plain, text/markdown;q=0.9, */*;q=0.5',
        'User-Agent': 'FORGEX-v1.0-ModelRegistry/1.0',
      },
      signal: controller.signal,
    });

    if (!resp.ok) {
      throw new Error(`OpenRouter llms.txt returned HTTP ${resp.status}`);
    }

    const rawText = (await resp.text()).trim();
    if (!rawText || rawText.length < 24 || /^<!doctype html|^<html/i.test(rawText)) {
      throw new Error('OpenRouter returned HTML or empty response instead of llms.txt markdown');
    }

    const clipped = rawText.slice(0, 14_000);
    const meta = extractTitleAndSummary(clipped);
    const payload: LlmsTxtReferenceResponse = {
      ok: true,
      modelId: 'nvidia/nemotron-3.5-lightning',
      sourceUrl: NEMOTRON_LLMS_TXT_SOURCE_URL,
      sourceMode: 'live',
      fetchedAt: now,
      title: meta.title,
      summary: meta.summary,
      content: clipped,
      endpoints: meta.endpoints,
    };

    nemotronCache = {
      payload,
      expiresAt: now + CACHE_TTL_MS,
    };

    return payload;
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Unable to reach openrouter.ai';
    const meta = extractTitleAndSummary(OFFLINE_SNAPSHOT_CONTENT);
    const fallbackPayload: LlmsTxtReferenceResponse = {
      ok: true,
      modelId: 'nvidia/nemotron-3.5-lightning',
      sourceUrl: NEMOTRON_LLMS_TXT_SOURCE_URL,
      sourceMode: 'offline_snapshot',
      fetchedAt: now,
      title: meta.title,
      summary: meta.summary,
      content: OFFLINE_SNAPSHOT_CONTENT,
      endpoints: meta.endpoints,
      warning: `Live llms.txt fetch unavailable (${reason.slice(0, 120)}); serving built-in Nemotron 3.5 Lightning reference snapshot.`,
    };

    nemotronCache = {
      payload: fallbackPayload,
      expiresAt: now + 3 * 60 * 1000,
    };

    return fallbackPayload;
  } finally {
    clearTimeout(timer);
  }
}

export async function buildNemotronReferencePromptBlock(
  modelId: string,
  attachEnabled: boolean
): Promise<string> {
  if (!attachEnabled || !modelId.toLowerCase().includes('nemotron-3.5-lightning')) {
    return '';
  }
  const ref = await fetchNemotronLlmsTxt();
  const excerpt = ref.content.slice(0, 2600);
  return [
    `[MODEL REFERENCE CONTEXT · ${ref.sourceUrl} (${ref.sourceMode})]`,
    excerpt,
  ].join('\n');
}
