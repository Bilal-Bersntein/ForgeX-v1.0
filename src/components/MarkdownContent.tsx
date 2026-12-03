import { Check, Copy, FileCode2 } from 'lucide-react';
import { Fragment, useState, type ReactNode } from 'react';

export type ApplyCodeHandler = (
  code: string,
  suggestedPath?: string
) => { path: string; created: boolean } | void;

interface MarkdownContentProps {
  content: string;
  isStreaming?: boolean;
  onApplyCode?: ApplyCodeHandler;
}

interface ParsedCodeBlock {
  suggestedPath?: string;
  cleanCode: string;
}

function parseCodeHeader(rawCode: string): ParsedCodeBlock {
  const lines = rawCode.split('\n');
  if (lines.length === 0) {
    return { cleanCode: rawCode };
  }
  const firstLine = lines[0].trim();
  const match = firstLine.match(
    /^(?:\/\/|#|\/\*|<!--)\s*file:\s*([^\s*<>]+?)(?:\s*(?:\*\/|-->))?$/i
  );
  if (match && match[1]) {
    return {
      suggestedPath: match[1].trim(),
      cleanCode: lines.slice(1).join('\n').replace(/^\n/, ''),
    };
  }
  return { cleanCode: rawCode };
}

const NON_APPLICABLE_LANGUAGES = new Set([
  'diff',
  'patch',
  'bash',
  'sh',
  'shell',
  'zsh',
  'powershell',
  'ps1',
  'text',
  'txt',
  'output',
]);

interface CodeBlockProps {
  language: string;
  code: string;
  onApplyCode?: ApplyCodeHandler;
}

function CodeBlock({ language, code, onApplyCode }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const [appliedLabel, setAppliedLabel] = useState<string | null>(null);

  const normalizedLang = (language || 'text').toLowerCase();
  const isDiff = normalizedLang === 'diff' || normalizedLang === 'patch';
  const { suggestedPath, cleanCode } = isDiff
    ? { suggestedPath: undefined, cleanCode: code }
    : parseCodeHeader(code);

  const canApply =
    Boolean(onApplyCode) &&
    !isDiff &&
    (Boolean(suggestedPath) || !NON_APPLICABLE_LANGUAGES.has(normalizedLang));

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(cleanCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleApply = () => {
    if (!onApplyCode) return;
    const outcome = onApplyCode(cleanCode, suggestedPath);
    if (outcome && outcome.path) {
      setAppliedLabel(outcome.created ? 'Created' : 'Applied');
    } else {
      setAppliedLabel('Applied');
    }
    window.setTimeout(() => setAppliedLabel(null), 2000);
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--q-border)] bg-[var(--q-canvas)]">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--q-border-subtle)] bg-[var(--q-surface)] px-3.5 py-2">
        <div className="min-w-0 truncate font-mono text-xs text-[var(--q-fg-muted)]">
          {suggestedPath ? (
            <>
              <span className="text-[var(--q-fg)]">{suggestedPath}</span>
              <span className="mx-1.5 text-[var(--q-fg-subtle)]" aria-hidden="true">
                ·
              </span>
              <span className="text-[var(--q-fg-subtle)]">{language || 'code'}</span>
            </>
          ) : (
            <span>{language || 'code'}</span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {canApply && (
            <button
              type="button"
              onClick={handleApply}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-[var(--q-accent)]/50 bg-[var(--q-accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--q-accent)] transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
              aria-label={
                suggestedPath
                  ? `Apply code to ${suggestedPath}`
                  : 'Apply code to active workspace file'
              }
            >
              {appliedLabel ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  <span>{appliedLabel}</span>
                </>
              ) : (
                <>
                  <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{suggestedPath ? 'Apply to File' : 'Apply'}</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)] whitespace-nowrap shrink-0"
            aria-label="Copy code block"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {isDiff ? (
        <pre className="quartz-scroll overflow-x-auto py-2.5 font-mono text-[13px] leading-relaxed">
          <code>
            {code.split('\n').map((line, idx) => {
              let lineClass = 'block px-3.5 text-[var(--q-fg-muted)]';
              if (line.startsWith('+++') || line.startsWith('---')) {
                lineClass = 'block px-3.5 text-[var(--q-fg-subtle)] font-semibold';
              } else if (line.startsWith('@@')) {
                lineClass = 'block bg-[var(--q-accent-soft)] px-3.5 text-[var(--q-accent)]';
              } else if (line.startsWith('+')) {
                lineClass = 'block bg-emerald-500/15 px-3.5 text-emerald-600 dark:text-emerald-200';
              } else if (line.startsWith('-')) {
                lineClass = 'block bg-red-500/15 px-3.5 text-red-600 dark:text-red-200';
              }
              return (
                <span key={idx} className={lineClass}>
                  {line || ' '}
                </span>
              );
            })}
          </code>
        </pre>
      ) : (
        <pre className="quartz-scroll overflow-x-auto p-3.5 font-mono text-[13px] leading-relaxed text-[var(--q-fg)]">
          <code>{cleanCode}</code>
        </pre>
      )}
    </div>
  );
}

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={match.index}
          className="rounded bg-[var(--q-muted)] px-1.5 py-0.5 font-mono text-[0.88em] text-[var(--q-accent)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={match.index} className="font-semibold text-[var(--q-fg)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={match.index} className="italic text-[var(--q-fg-muted)]">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function renderProseSegment(segment: string, keyPrefix: string): ReactNode {
  const lines = segment.split('\n');
  const blocks: ReactNode[] = [];
  let listItems: { ordered: boolean; items: string[] } | null = null;

  const flushList = (idx: number) => {
    if (!listItems) return;
    if (listItems.ordered) {
      blocks.push(
        <ol
          key={`${keyPrefix}-ol-${idx}`}
          className="my-2 list-decimal space-y-1.5 pl-5 text-[15px] leading-relaxed text-[var(--q-fg-muted)]"
        >
          {listItems.items.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul
          key={`${keyPrefix}-ul-${idx}`}
          className="my-2 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-[var(--q-fg-muted)]"
        >
          {listItems.items.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ul>
      );
    }
    listItems = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      flushList(idx);
      return;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushList(idx);
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      const headingClass =
        level === 1
          ? 'mt-3 mb-1.5 text-lg font-semibold text-[var(--q-fg)]'
          : level === 2
            ? 'mt-3 mb-1.5 text-base font-semibold text-[var(--q-fg)]'
            : 'mt-2.5 mb-1 text-[15px] font-semibold text-[var(--q-fg)]';
      blocks.push(
        <p key={`${keyPrefix}-h-${idx}`} className={headingClass}>
          {renderInline(headingText)}
        </p>
      );
      return;
    }

    const bulletMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (bulletMatch) {
      if (!listItems || listItems.ordered) {
        flushList(idx);
        listItems = { ordered: false, items: [] };
      }
      listItems.items.push(bulletMatch[1]);
      return;
    }

    const orderedMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (orderedMatch) {
      if (!listItems || !listItems.ordered) {
        flushList(idx);
        listItems = { ordered: true, items: [] };
      }
      listItems.items.push(orderedMatch[1]);
      return;
    }

    flushList(idx);
    blocks.push(
      <p
        key={`${keyPrefix}-p-${idx}`}
        className="my-1.5 text-[15px] leading-relaxed text-[var(--q-fg-muted)]"
      >
        {renderInline(trimmed)}
      </p>
    );
  });

  flushList(lines.length);
  return <Fragment key={keyPrefix}>{blocks}</Fragment>;
}

export function MarkdownContent({
  content,
  isStreaming = false,
  onApplyCode,
}: MarkdownContentProps) {
  const segments: Array<
    | { type: 'prose'; value: string }
    | { type: 'code'; language: string; value: string }
  > = [];

  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)(?:```|$)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'prose', value: content.slice(lastIndex, match.index) });
    }
    segments.push({
      type: 'code',
      language: match[1] || 'text',
      value: match[2].replace(/\n$/, ''),
    });
    lastIndex = fenceRegex.lastIndex;
  }

  if (lastIndex < content.length) {
    segments.push({ type: 'prose', value: content.slice(lastIndex) });
  }

  return (
    <div className="break-words">
      {segments.map((seg, idx) =>
        seg.type === 'code' ? (
          <CodeBlock
            key={`code-${idx}`}
            language={seg.language}
            code={seg.value}
            onApplyCode={onApplyCode}
          />
        ) : (
          renderProseSegment(seg.value, `prose-${idx}`)
        )
      )}
      {isStreaming && (
        <span
          className="animate-quartz-caret ml-1 inline-block h-4 w-1.5 align-middle rounded-xs bg-[#3B82F6]"
          aria-hidden="true"
        />
      )}
    </div>
  );
}
