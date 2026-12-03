import { getQuartzMode } from '../modes/modeDefinitions';
import type {
  ChatMessage,
  QuartzModeId,
  WorkspaceFile,
  WorkspaceIndexSnapshot,
} from '../types/quartz';
import { QuartzClientError } from './quartzApiClient';

export const INITIAL_WORKSPACE_FILES: WorkspaceFile[] = [
  {
    id: 'ws_app_tsx',
    path: 'src/App.tsx',
    language: 'tsx',
    content: [
      "import { useState } from 'react';",
      '',
      'export function App() {',
      '  const [count, setCount] = useState(0);',
      '  return (',
      '    <main style={{ padding: 24, fontFamily: "system-ui, sans-serif" }}>',
      '      <h1>FORGEX v1.0 Workspace</h1>',
      '      <p>Edit this file or ask FORGEX Code to generate diffs and apply changes.</p>',
      '      <button type="button" onClick={() => setCount((c) => c + 1)}>',
      '        Executed runs: {count}',
      '      </button>',
      '    </main>',
      '  );',
      '}',
    ].join('\n'),
    updatedAt: Date.now(),
  },
  {
    id: 'ws_client_ts',
    path: 'src/api/forgecoreClient.ts',
    language: 'ts',
    content: [
      'export interface ForgeRouteConfig {',
      "  provider: 'forgecore' | 'ollama_local' | 'ollama_cloud' | 'gemini';",
      '  modelId: string;',
      '  zeroChargeOnFailure: true;',
      '}',
      '',
      'export async function probeForgeXIndex() {',
      "  const res = await fetch('/api/forgex/index', { headers: { Accept: 'application/json' } });",
      '  if (!res.ok) throw new Error(`Index probe failed: HTTP ${res.status}`);',
      '  return res.json();',
      '}',
    ].join('\n'),
    updatedAt: Date.now(),
  },
  {
    id: 'ws_preview_html',
    path: 'preview/index.html',
    language: 'html',
    content: [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '  <meta charset="utf-8" />',
      '  <title>FORGEX v1.0 Live Preview</title>',
      '  <style>',
      '    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0B0D12; color: #F8FAFC; font-family: system-ui, sans-serif; }',
      '    .card { width: min(380px, 90vw); border-radius: 16px; border: 1px solid #263147; background: #141924; padding: 24px; }',
      '    h1 { margin: 0 0 8px; font-size: 18px; color: #00F0FF; }',
      '    p { margin: 0 0 16px; font-size: 13px; color: #CBD5E1; line-height: 1.5; }',
      '    button { border: 0; border-radius: 10px; padding: 10px 16px; font-weight: 600; background: #0055FF; color: #FFFFFF; cursor: pointer; }',
      '  </style>',
      '</head>',
      '<body>',
      '  <div class="card">',
      '    <h1>FORGEX v1.0 · Prompt to Proof</h1>',
      '    <p id="status">Interactive preview ready inside (OFFICIAL)/.</p>',
      '    <button id="run">Run Check</button>',
      '  </div>',
      '  <script>',
      '    let runs = 0;',
      '    document.getElementById("run").onclick = () => {',
      '      runs += 1;',
      '      document.getElementById("status").textContent = `Check #${runs} completed locally.`;',
      '    };',
      '  </script>',
      '</body>',
      '</html>',
    ].join('\n'),
    updatedAt: Date.now(),
  },
];

export interface LocalFallbackParams {
  requestId: string;
  modeId: QuartzModeId;
  prompt: string;
  history: Pick<ChatMessage, 'role' | 'content'>[];
  workspaceContext?: Array<{ path: string; content: string }>;
  workspaceIndex?: WorkspaceIndexSnapshot;
  degradedReason?: string;
  signal: AbortSignal;
  onDelta: (chunk: string) => void;
}

export interface LocalFallbackResult {
  model: string;
  requestId: string;
  latencyMs: number;
  firstTokenMs: number;
  costMicroUsd: 0;
  billed: false;
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function extractSymbols(content: string): string[] {
  const matches: string[] = [];
  const patterns = [
    /(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_]+)/g,
    /(?:export\s+)?(?:class|interface|type|enum)\s+([A-Za-z0-9_]+)/g,
    /export\s+const\s+([A-Za-z0-9_]+)\s*=/g,
    /def\s+([A-Za-z0-9_]+)\s*\(/g,
  ];
  for (const regex of patterns) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(content)) !== null) {
      if (m[1] && !matches.includes(m[1])) {
        matches.push(m[1]);
      }
      if (matches.length >= 10) return matches;
    }
  }
  return matches;
}

/**
 * Deterministic Offline Workspace Utility ($0.0000).
 *
 * ANTI-SLOP CONTRACT:
 * Never fabricates canned essays, generic 3-layer filler, or simulated live answers.
 * Only reports verifiable local workspace state (live index snapshot + attached file inspection)
 * and transparent instructions for reconnecting a live AI engine (Forgecore, Ollama, or Gemini).
 */
function buildHonestOfflineResponse(params: {
  modeId: QuartzModeId;
  prompt: string;
  workspaceContext?: Array<{ path: string; content: string }>;
  workspaceIndex?: WorkspaceIndexSnapshot;
  degradedReason?: string;
}): string {
  const { modeId, prompt, workspaceContext, workspaceIndex, degradedReason } = params;
  const mode = getQuartzMode(modeId);
  const lower = prompt.toLowerCase();
  const asksAboutWorkspace =
    /\b(index|workspace|project|file|connector|plugin|mcp|capabilit|tool|memory|memories|status|health)\b/.test(
      lower
    );

  const sections: string[] = [];

  sections.push(
    `### Offline Workspace Inspector · FORGEX ${mode.label} ($0.0000)`
  );

  if (degradedReason) {
    sections.push(`> **Status:** ${degradedReason}`);
  } else {
    sections.push(
      '> **Status:** Strict **Offline** mode is active — no cloud or local LLM daemon was invoked for this turn.'
    );
  }

  // Real local file inspection if files are attached
  if (workspaceContext && workspaceContext.length > 0) {
    const fileLines = workspaceContext.map((file) => {
      const lineCount = file.content.split(/\r?\n/).length;
      const symbols = extractSymbols(file.content);
      const symbolNote =
        symbols.length > 0 ? ` — symbols: \`${symbols.join('`, `')}\`` : '';
      return `- \`${file.path}\` (${lineCount} lines, ${file.content.length} chars${symbolNote})`;
    });
    sections.push(`**Attached Local Context (${workspaceContext.length}):**\n${fileLines.join('\n')}`);
  }

  // Real live workspace index snapshot (verifiable client state only)
  if (workspaceIndex && (asksAboutWorkspace || (workspaceContext && workspaceContext.length > 0))) {
    const fileList =
      workspaceIndex.activeProjectFiles.length > 0
        ? workspaceIndex.activeProjectFiles.map((f) => `\`${f.path}\``).join(', ')
        : 'None';
    const connectors =
      workspaceIndex.activeConnectors.length > 0
        ? workspaceIndex.activeConnectors.join(', ')
        : 'None enabled';
    const mcps =
      workspaceIndex.runningMcpServers.length > 0
        ? workspaceIndex.runningMcpServers.map((m) => `\`${m.name}\``).join(', ')
        : 'None running';

    sections.push(
      [
        `**Live Workspace Index Snapshot (${workspaceIndex.activeProjectName}):**`,
        `- **Projects (${workspaceIndex.projects.length}):** ${workspaceIndex.projects.map((p) => `${p.name} (${p.fileCount})`).join(', ')}`,
        `- **Active Project Files (${workspaceIndex.activeProjectFiles.length}):** ${fileList}`,
        `- **Active Connectors:** ${connectors}`,
        `- **Running Local MCP Servers:** ${mcps}`,
        `- **Autonomy / Layout / Saved Memories:** \`${workspaceIndex.autonomyLevel}\` · \`${workspaceIndex.interfaceLayout}\` · ${workspaceIndex.memoryCount} stored`,
      ].join('\n')
    );
  }

  // Transparent non-fabricated guidance for generative requests while offline
  sections.push(
    [
      '**Live Generation Required for Open-Ended Prompts:**',
      `FORGEX does not emit templated filler for "${prompt.slice(0, 120)}${prompt.length > 120 ? '…' : ''}". To run live generation, coding, web research, or media specs:`,
      '- Switch the composer environment from **Offline** to **Remote** (routes through Forgecore / Gemini Hosted) or **Local** (routes to Ollama / Forgecore server).',
      '- For local zero-cost inference on your machine, start Ollama (`ollama serve` on `http://localhost:11434`) or `forgecore-server` (`http://127.0.0.1:4173`).',
    ].join('\n')
  );

  return sections.join('\n\n');
}

export async function streamLocalFallback(
  params: LocalFallbackParams
): Promise<LocalFallbackResult> {
  const {
    requestId,
    modeId,
    prompt,
    workspaceContext,
    workspaceIndex,
    degradedReason,
    signal,
    onDelta,
  } = params;
  const startedAt = Date.now();
  const fullText = buildHonestOfflineResponse({
    modeId,
    prompt,
    workspaceContext,
    workspaceIndex,
    degradedReason,
  });

  const chunks = fullText.match(/[\s\S]{1,42}/g) ?? [fullText];
  let firstTokenMs = 0;

  try {
    await sleep(60, signal);
    for (let i = 0; i < chunks.length; i += 1) {
      if (signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      if (i === 0) {
        firstTokenMs = Date.now() - startedAt;
      }
      onDelta(chunks[i]);
      await sleep(10, signal);
    }
  } catch (err) {
    if (signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new QuartzClientError({
        requestId,
        category: 'aborted',
        title: 'Offline inspector stopped',
        causeDetail: 'Local inspection was cancelled by the user.',
        suggestion: 'Zero credits charged.',
        canRetry: true,
        canUseFallback: false,
      });
    }
    throw err;
  }

  return {
    model: 'forgex-offline-inspector',
    requestId,
    latencyMs: Date.now() - startedAt,
    firstTokenMs: firstTokenMs || 60,
    costMicroUsd: 0,
    billed: false,
  };
}
