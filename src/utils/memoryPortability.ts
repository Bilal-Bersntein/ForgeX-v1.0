import JSZip from 'jszip';
import type { MemoryItem } from '../types/quartz';

export const MEMORY_SUPPORTED_EXTENSIONS = ['.zip', '.md', '.txt', '.json'] as const;
export const MEMORY_MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB per dropped/selected file
export const MEMORY_MAX_ZIP_ENTRIES = 80;
export const MEMORY_MAX_EXTRACTED_CHARS = 5 * 1024 * 1024; // 5 MB total decompressed text cap
export const MEMORY_MAX_PREVIEW_ITEMS = 120;

export interface MemoryImportCandidate {
  id: string;
  content: string;
  category: MemoryItem['category'];
  sensitive: boolean;
  sourceFile: string;
  selected: boolean;
}

export interface MemoryParseResult {
  candidates: MemoryImportCandidate[];
  filesProcessed: string[];
  duplicateCount: number;
  warnings: string[];
  errors: string[];
}

const SENSITIVE_PATTERN =
  /\b(password|passcode|secret\s*key|ssn|social\s*security|credit\s*card|bank\s*account|routing\s*number|medical|diagnosis|medication|therapy|therapist|mental\s*health|salary|income|tax\s*id|passport)\b/i;

const PROJECT_PATTERN =
  /\b(repo|repository|project|android|kotlin|typescript|react|vite|forgecore|forgex|quartz|threadforge|docker|postgres|cloudflare|wrangler|deploy|build|api|endpoint|server)\b/i;

const WORKFLOW_PATTERN =
  /\b(always|never|prefer|workflow|commit|branch|test|lint|review|deploy|format|concise|brief|step-by-step|diff|checklist)\b/i;

function getLowerExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot).toLowerCase() : '';
}

function normalizeForDedup(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').replace(/[^\w\s]/g, '').trim();
}

function inferCategory(text: string): MemoryItem['category'] {
  if (PROJECT_PATTERN.test(text)) return 'project';
  if (WORKFLOW_PATTERN.test(text)) return 'workflow';
  return 'imported';
}

function detectSensitive(text: string): boolean {
  return SENSITIVE_PATTERN.test(text);
}

function isUnsafeZipPath(entryPath: string): boolean {
  const normalized = entryPath.replace(/\\/g, '/');
  if (normalized.startsWith('/') || normalized.includes('..')) return true;
  const parts = normalized.split('/');
  return parts.some((part) => part === '__MACOSX' || part === '.DS_Store' || part.startsWith('._'));
}

function cleanMemoryLine(raw: string): string {
  return raw
    .replace(/^[-*•\u2022]+\s*/, '')
    .replace(/^\d+[.)]\s*/, '')
    .replace(/^#{1,6}\s*/, '')
    .replace(/^\*\*([^*]+)\*\*:\s*/, '$1: ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractMemoriesFromPlainText(
  text: string,
  sourceFile: string
): Array<{ content: string; category?: MemoryItem['category']; sensitive?: boolean; sourceFile: string }> {
  const results: Array<{
    content: string;
    category?: MemoryItem['category'];
    sensitive?: boolean;
    sourceFile: string;
  }> = [];

  const rawLines = text.split(/\r?\n/);
  let currentHeading = '';

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Skip markdown horizontal rules, code fences, or table dividers
    if (/^[-*_]{3,}$/.test(trimmed) || /^```/.test(trimmed) || /^\|[-:\s|]+\|$/.test(trimmed)) {
      continue;
    }

    // Track markdown heading context without importing empty headers like "# Memories"
    const headingMatch = /^#{1,6}\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const heading = headingMatch[1].trim();
      currentHeading = heading.length <= 60 ? heading : '';
      continue;
    }

    const cleaned = cleanMemoryLine(trimmed);
    if (cleaned.length < 8) continue;

    // Skip obvious prompt boilerplate or export titles
    if (
      /^(exported\s+from|forgex\s+memory\s+export|generated\s+at|table\s+of\s+contents)$/i.test(
        cleaned
      )
    ) {
      continue;
    }

    const withContext =
      currentHeading &&
      !/^(memories|memory|notes|preferences|imported|export|summary|user profile)$/i.test(
        currentHeading
      ) &&
      !cleaned.toLowerCase().startsWith(currentHeading.toLowerCase()) &&
      cleaned.length < 180
        ? `[${currentHeading}] ${cleaned}`
        : cleaned;

    results.push({
      content: withContext.slice(0, 360),
      sourceFile,
    });
  }

  return results;
}

export function extractMemoriesFromJsonText(
  rawJson: string,
  sourceFile: string
): Array<{ content: string; category?: MemoryItem['category']; sensitive?: boolean; sourceFile: string }> {
  const parsed: unknown = JSON.parse(rawJson);
  const items: Array<{
    content: string;
    category?: MemoryItem['category'];
    sensitive?: boolean;
    sourceFile: string;
  }> = [];

  const pushText = (
    text: string,
    category?: MemoryItem['category'],
    sensitive?: boolean
  ) => {
    const cleaned = cleanMemoryLine(text);
    if (cleaned.length >= 8) {
      items.push({
        content: cleaned.slice(0, 360),
        category,
        sensitive,
        sourceFile,
      });
    }
  };

  const validCategory = (val: unknown): MemoryItem['category'] | undefined =>
    val === 'preference' || val === 'project' || val === 'workflow' || val === 'imported'
      ? val
      : undefined;

  const visit = (node: unknown, depth = 0) => {
    if (depth > 6 || items.length >= MEMORY_MAX_PREVIEW_ITEMS * 2 || node == null) return;

    if (typeof node === 'string') {
      pushText(node);
      return;
    }

    if (Array.isArray(node)) {
      for (const el of node) {
        visit(el, depth + 1);
      }
      return;
    }

    if (typeof node === 'object') {
      const obj = node as Record<string, unknown>;

      // 1) Standard FORGEX / generic memory object shape
      const directText =
        typeof obj.content === 'string'
          ? obj.content
          : typeof obj.memory === 'string'
            ? obj.memory
            : typeof obj.fact === 'string'
              ? obj.fact
              : typeof obj.text === 'string'
                ? obj.text
                : typeof obj.note === 'string'
                  ? obj.note
                  : null;

      if (directText && directText.trim().length >= 8) {
        // Avoid dumping entire multi-kilobyte assistant transcripts from conversation exports
        const role = typeof obj.role === 'string' ? obj.role.toLowerCase() : '';
        if (role !== 'assistant' && role !== 'system') {
          pushText(
            directText,
            validCategory(obj.category),
            typeof obj.sensitive === 'boolean' ? obj.sensitive : undefined
          );
        }
        return;
      }

      // 2) Known container arrays (FORGEX, ChatGPT, Claude exports)
      for (const key of ['memories', 'memoryItems', 'items', 'facts', 'preferences', 'notes']) {
        if (Array.isArray(obj[key])) {
          visit(obj[key], depth + 1);
          return;
        }
      }

      // 3) ChatGPT conversations.json title + user summary extraction
      if (typeof obj.title === 'string' && (obj.mapping || obj.chat_messages)) {
        const title = obj.title.trim();
        if (title.length >= 8 && title.toLowerCase() !== 'new chat') {
          pushText(`Past topic: ${title}`, 'imported');
        }
        return;
      }

      // 4) Flat key-value preference object (e.g. { "preferred_language": "TypeScript" })
      const entries = Object.entries(obj);
      const allPrimitives =
        entries.length > 0 &&
        entries.every(
          ([, v]) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'
        );
      if (allPrimitives) {
        for (const [k, v] of entries) {
          if (k === 'format' || k === 'version' || k === 'exportedAt' || k === 'id') continue;
          const strVal = String(v).trim();
          if (strVal.length >= 2) {
            pushText(`${k.replace(/[_-]+/g, ' ')}: ${strVal}`);
          }
        }
        return;
      }

      for (const [, v] of entries) {
        if (typeof v === 'object' && v !== null) {
          visit(v, depth + 1);
        }
      }
    }
  };

  visit(parsed);
  return items;
}

export function buildCandidatesFromRawItems(
  rawItems: Array<{
    content: string;
    category?: MemoryItem['category'];
    sensitive?: boolean;
    sourceFile: string;
  }>,
  existingMemories: MemoryItem[]
): { candidates: MemoryImportCandidate[]; duplicateCount: number } {
  const seen = new Set<string>(existingMemories.map((m) => normalizeForDedup(m.content)));
  const candidates: MemoryImportCandidate[] = [];
  let duplicateCount = 0;

  for (let idx = 0; idx < rawItems.length; idx += 1) {
    if (candidates.length >= MEMORY_MAX_PREVIEW_ITEMS) break;
    const item = rawItems[idx];
    const normalized = normalizeForDedup(item.content);
    const strippedHeading = normalizeForDedup(item.content.replace(/^\[[^\]]+\]\s*/, ''));
    if (!normalized || normalized.length < 6) continue;
    if (seen.has(normalized) || (strippedHeading.length >= 6 && seen.has(strippedHeading))) {
      duplicateCount += 1;
      continue;
    }
    seen.add(normalized);
    if (strippedHeading.length >= 6) {
      seen.add(strippedHeading);
    }

    candidates.push({
      id: `cand_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      content: item.content,
      category: item.category ?? inferCategory(item.content),
      sensitive: item.sensitive ?? detectSensitive(item.content),
      sourceFile: item.sourceFile,
      selected: true,
    });
  }

  return { candidates, duplicateCount };
}

export function parsePastedMemoryText(
  text: string,
  existingMemories: MemoryItem[],
  sourceLabel = 'Pasted text'
): MemoryParseResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      candidates: [],
      filesProcessed: [],
      duplicateCount: 0,
      warnings: [],
      errors: ['Paste memory text or drop a .zip, .md, .txt, or .json file to preview.'],
    };
  }

  let rawItems: Array<{
    content: string;
    category?: MemoryItem['category'];
    sensitive?: boolean;
    sourceFile: string;
  }> = [];

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      rawItems = extractMemoriesFromJsonText(trimmed, sourceLabel);
    } catch {
      rawItems = extractMemoriesFromPlainText(trimmed, sourceLabel);
    }
  } else {
    rawItems = extractMemoriesFromPlainText(trimmed, sourceLabel);
  }

  const { candidates, duplicateCount } = buildCandidatesFromRawItems(rawItems, existingMemories);
  const warnings: string[] = [];
  if (candidates.length === 0 && duplicateCount > 0) {
    warnings.push(`All ${duplicateCount} parsed items already exist in FORGEX memory.`);
  }

  return {
    candidates,
    filesProcessed: [sourceLabel],
    duplicateCount,
    warnings,
    errors:
      candidates.length === 0 && duplicateCount === 0
        ? ['No importable memory entries were detected in the pasted text.']
        : [],
  };
}

export interface MemoryFileInput {
  name: string;
  size: number;
  arrayBuffer: () => Promise<ArrayBuffer>;
  text: () => Promise<string>;
}

export async function parseMemoryFiles(
  files: MemoryFileInput[],
  existingMemories: MemoryItem[]
): Promise<MemoryParseResult> {
  const rawItems: Array<{
    content: string;
    category?: MemoryItem['category'];
    sensitive?: boolean;
    sourceFile: string;
  }> = [];
  const filesProcessed: string[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];
  let totalExtractedChars = 0;

  for (const file of files) {
    const ext = getLowerExtension(file.name);
    if (
      !MEMORY_SUPPORTED_EXTENSIONS.includes(
        ext as (typeof MEMORY_SUPPORTED_EXTENSIONS)[number]
      )
    ) {
      errors.push(
        `Unsupported file "${file.name}". Allowed formats: ${MEMORY_SUPPORTED_EXTENSIONS.join(', ')}.`
      );
      continue;
    }

    if (file.size > MEMORY_MAX_FILE_BYTES) {
      errors.push(
        `File "${file.name}" exceeds the ${Math.round(MEMORY_MAX_FILE_BYTES / (1024 * 1024))} MB size limit.`
      );
      continue;
    }

    if (ext === '.zip') {
      try {
        const buffer = await file.arrayBuffer();
        const zip = await JSZip.loadAsync(buffer);
        const entryKeys = Object.keys(zip.files);

        if (entryKeys.length === 0) {
          warnings.push(`Archive "${file.name}" is empty.`);
          continue;
        }

        let inspected = 0;
        let parsedFromZip = 0;

        for (const entryPath of entryKeys) {
          const entry = zip.files[entryPath];
          if (!entry || entry.dir) continue;
          if (isUnsafeZipPath(entryPath)) continue;

          const entryExt = getLowerExtension(entryPath);
          if (entryExt !== '.md' && entryExt !== '.txt' && entryExt !== '.json') {
            continue;
          }

          inspected += 1;
          if (inspected > MEMORY_MAX_ZIP_ENTRIES) {
            warnings.push(
              `Archive "${file.name}" reached the ${MEMORY_MAX_ZIP_ENTRIES}-file inspection limit; remaining entries were skipped.`
            );
            break;
          }

          const content = await entry.async('string');
          totalExtractedChars += content.length;
          if (totalExtractedChars > MEMORY_MAX_EXTRACTED_CHARS) {
            warnings.push(
              `Reached the ${Math.round(MEMORY_MAX_EXTRACTED_CHARS / (1024 * 1024))} MB extracted text safety limit while unpacking "${file.name}".`
            );
            break;
          }

          const sourceLabel = `${file.name}/${entryPath.split('/').pop() ?? entryPath}`;
          if (entryExt === '.json') {
            try {
              const extracted = extractMemoriesFromJsonText(content, sourceLabel);
              rawItems.push(...extracted);
              if (extracted.length > 0) parsedFromZip += 1;
            } catch {
              warnings.push(`Skipped malformed JSON inside archive: ${entryPath}`);
            }
          } else {
            const extracted = extractMemoriesFromPlainText(content, sourceLabel);
            rawItems.push(...extracted);
            if (extracted.length > 0) parsedFromZip += 1;
          }
        }

        filesProcessed.push(file.name);
        if (parsedFromZip === 0) {
          warnings.push(
            `No .md, .txt, or .json memory entries found inside "${file.name}".`
          );
        }
      } catch (err) {
        errors.push(
          `Could not unpack "${file.name}": ${err instanceof Error ? err.message : 'Invalid or encrypted ZIP archive.'}`
        );
      }
      continue;
    }

    // Direct .md, .txt, or .json file
    try {
      const content = await file.text();
      totalExtractedChars += content.length;
      if (totalExtractedChars > MEMORY_MAX_EXTRACTED_CHARS) {
        warnings.push(`Skipped "${file.name}" after exceeding total extracted text safety limit.`);
        continue;
      }

      if (ext === '.json') {
        try {
          rawItems.push(...extractMemoriesFromJsonText(content, file.name));
          filesProcessed.push(file.name);
        } catch {
          errors.push(`"${file.name}" is not valid JSON.`);
        }
      } else {
        rawItems.push(...extractMemoriesFromPlainText(content, file.name));
        filesProcessed.push(file.name);
      }
    } catch {
      errors.push(`Could not read "${file.name}".`);
    }
  }

  const { candidates, duplicateCount } = buildCandidatesFromRawItems(rawItems, existingMemories);
  if (candidates.length === 0 && duplicateCount > 0 && errors.length === 0) {
    warnings.push(`All ${duplicateCount} parsed memories already exist in FORGEX memory.`);
  }

  return {
    candidates,
    filesProcessed,
    duplicateCount,
    warnings,
    errors,
  };
}

export function buildMemoriesJsonExport(items: MemoryItem[]): string {
  return JSON.stringify(
    {
      format: 'forgex-memory-v1',
      application: 'FORGEX v1.0 (Threadforge Inc.)',
      exportedAt: new Date().toISOString(),
      count: items.length,
      memories: items.map((item) => ({
        id: item.id,
        content: item.content,
        category: item.category,
        sensitive: Boolean(item.sensitive),
        updatedAt: item.updatedAt,
      })),
    },
    null,
    2
  );
}

export function buildMemoriesMarkdownExport(items: MemoryItem[]): string {
  const header = [
    '# FORGEX v1.0 Memory Export',
    `Exported: ${new Date().toISOString()} · Total items: ${items.length}`,
    '',
  ];
  const grouped: Record<string, MemoryItem[]> = {};
  for (const item of items) {
    const key = item.category || 'imported';
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(item);
  }
  const sections = Object.entries(grouped).map(([category, group]) => {
    const title = `## ${category.charAt(0).toUpperCase()}${category.slice(1)}`;
    const lines = group.map(
      (item) => `- ${item.content}${item.sensitive ? ' _(sensitive)_' : ''}`
    );
    return [title, ...lines, ''].join('\n');
  });

  return [...header, ...sections].join('\n').trim() + '\n';
}

export function downloadMemoryExport(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
