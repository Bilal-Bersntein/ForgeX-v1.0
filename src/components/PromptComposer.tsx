import {
  ArrowUp,
  Clock,
  FileCode2,
  Film,
  Gauge,
  Globe,
  Image as ImageIcon,
  Layers,
  Mic,
  MicOff,
  Paperclip,
  Plus,
  Shield,
  Square,
  X,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { MEDIA_MODEL_PROFILES } from '../config/mediaModels';
import { REASONING_DEPTH_OPTIONS } from '../config/models';
import { getQuartzMode } from '../modes/modeDefinitions';
import type {
  AutonomyLevel,
  ConnectorRoute,
  ExecutionEnvironment,
  MediaAspectRatio,
  MediaGenerationSettings,
  MediaModelProfileId,
  ModelCatalogEntry,
  PromptAttachment,
  ProviderStatusSummary,
  QuartzModeId,
  QueuedMessageBehavior,
  ReasoningDepth,
  RequestLifecycle,
  SendKeyBehavior,
  WorkspaceFile,
  WorkspaceProject,
} from '../types/quartz';
import { ModelSelectorPopover } from './ModelSelectorPopover';
import { ExecutionEnvSelector, ProjectScopeSelector } from './WorkspaceSelectors';

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

interface PromptComposerProps {
  activeMode: QuartzModeId;
  draft: string;
  lifecycle: RequestLifecycle;
  connectorRoute: ConnectorRoute;
  executionEnv: ExecutionEnvironment;
  projects: WorkspaceProject[];
  activeProject: WorkspaceProject;
  webSearchEnabled: boolean;
  models: ModelCatalogEntry[];
  selectedModel: ModelCatalogEntry;
  providerStatus: ProviderStatusSummary | null;
  reasoningDepth: ReasoningDepth;
  sendKeyBehavior: SendKeyBehavior;
  queuedMessageBehavior: QueuedMessageBehavior;
  queuedPrompts: string[];
  activePermission: AutonomyLevel;
  spokenLanguage: string;
  attachments: PromptAttachment[];
  activeFile: WorkspaceFile | null;
  includeActiveFileContext: boolean;
  mediaSettings: MediaGenerationSettings;
  onUpdateMediaSettings: (patch: Partial<MediaGenerationSettings>) => void;
  onSelectExecutionEnv: (env: ExecutionEnvironment) => void;
  onSelectProject: (projectId: string) => void;
  onCreateProject: (name: string) => WorkspaceProject | null;
  onSelectModel: (entry: ModelCatalogEntry) => void;
  onAddCustomModel?: (entry: ModelCatalogEntry) => void;
  onRefreshModels: () => void;
  onChangeReasoningDepth: (depth: ReasoningDepth) => void;
  onOpenGeneralSettings: () => void;
  onOpenVaultSettings?: () => void;
  onRemoveQueuedPrompt: (index: number) => void;
  onToggleWebSearch: () => void;
  onAddAttachment: (
    name: string,
    content: string,
    source: PromptAttachment['source']
  ) => void;
  onRemoveAttachment: (id: string) => void;
  onToggleActiveFileContext: () => void;
  onChangeDraft: (value: string) => void;
  onSubmit: () => void;
  onRunMediaSpec: () => void;
  onStop: () => void;
}

const ACCEPTED_FILE_TYPES =
  '.ts,.tsx,.js,.jsx,.mjs,.cjs,.kt,.kts,.rs,.py,.go,.java,.md,.txt,.json,.sql,.css,.html,.xml,.yaml,.yml,.sh,.ps1,.toml';

export function PromptComposer({
  activeMode,
  draft,
  lifecycle,
  connectorRoute,
  executionEnv,
  projects,
  activeProject,
  webSearchEnabled,
  models,
  selectedModel,
  providerStatus,
  reasoningDepth,
  sendKeyBehavior,
  queuedMessageBehavior,
  queuedPrompts,
  activePermission,
  spokenLanguage,
  attachments,
  activeFile,
  includeActiveFileContext,
  mediaSettings,
  onUpdateMediaSettings,
  onSelectExecutionEnv,
  onSelectProject,
  onCreateProject,
  onSelectModel,
  onAddCustomModel,
  onRefreshModels,
  onChangeReasoningDepth,
  onOpenGeneralSettings,
  onOpenVaultSettings,
  onRemoveQueuedPrompt,
  onToggleWebSearch,
  onAddAttachment,
  onRemoveAttachment,
  onToggleActiveFileContext,
  onChangeDraft,
  onSubmit,
  onRunMediaSpec,
  onStop,
}: PromptComposerProps) {
  const mode = getQuartzMode(activeMode);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const baseDraftBeforeVoiceRef = useRef('');
  const [isListening, setIsListening] = useState(false);

  const speechSupported = Boolean(getSpeechRecognitionCtor());
  const isBusy = lifecycle === 'loading' || lifecycle === 'streaming';
  const canQueueWhileBusy = isBusy && queuedMessageBehavior === 'queue';
  const canSend = draft.trim().length > 0 && (!isBusy || canQueueWhileBusy);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 148)}px`;
  }, [draft]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
    };
  }, []);

  const stopVoiceInput = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      stopVoiceInput();
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang =
      spokenLanguage || (typeof navigator !== 'undefined' ? navigator.language || 'en-US' : 'en-US');
    baseDraftBeforeVoiceRef.current = draft.trim() ? `${draft.trim()} ` : '';

    recognition.onresult = (event) => {
      let combined = '';
      for (let i = 0; i < event.results.length; i += 1) {
        combined += event.results[i]?.[0]?.transcript ?? '';
      }
      onChangeDraft(`${baseDraftBeforeVoiceRef.current}${combined.trimStart()}`);
    };
    recognition.onerror = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };
    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };

    try {
      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      recognitionRef.current = null;
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isListening) stopVoiceInput();
    if (isBusy && !canQueueWhileBusy) {
      onStop();
      return;
    }
    if (canSend) {
      onSubmit();
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const shouldSubmit =
      sendKeyBehavior === 'ctrl_enter'
        ? e.key === 'Enter' && (e.ctrlKey || e.metaKey)
        : e.key === 'Enter' && !e.shiftKey;

    if (shouldSubmit) {
      e.preventDefault();
      if (isListening) stopVoiceInput();
      if (canSend) {
        onSubmit();
      }
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    for (const file of Array.from(files).slice(0, 3)) {
      try {
        const text = await file.text();
        if (text.trim()) {
          onAddAttachment(file.name, text.slice(0, 8000), 'local_file');
        }
      } catch {
        // Ignore unreadable binary files
      }
    }
    e.target.value = '';
  };

  const cycleReasoningDepth = () => {
    const idx = REASONING_DEPTH_OPTIONS.findIndex((o) => o.id === reasoningDepth);
    const next = REASONING_DEPTH_OPTIONS[(idx + 1) % REASONING_DEPTH_OPTIONS.length];
    onChangeReasoningDepth(next.id);
  };

  const activeDepthOption =
    REASONING_DEPTH_OPTIONS.find((o) => o.id === reasoningDepth) ?? REASONING_DEPTH_OPTIONS[1];

  const permissionLabel =
    activePermission === 'turbo'
      ? 'Turbo'
      : activePermission === 'balanced'
        ? 'Balanced'
        : 'Ask';

  const showActiveCodeChip =
    activeMode === 'code' && Boolean(activeFile) && includeActiveFileContext;
  const hasContextStrip = attachments.length > 0 || showActiveCodeChip;

  return (
    <div className="shrink-0 border-t border-[var(--q-border)] bg-[var(--q-surface)]/95 px-3 py-2.5 backdrop-blur-md sm:px-6 sm:py-3">
      <div className="mx-auto w-full max-w-3xl">
        {/* Queued Follow-Up Strip */}
        {queuedPrompts.length > 0 && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5 px-1">
            {queuedPrompts.map((item, idx) => (
              <span
                key={`${idx}-${item.slice(0, 16)}`}
                className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-2.5 py-1 text-xs text-[var(--q-fg-muted)]"
              >
                <Clock className="h-3 w-3 shrink-0 text-[var(--q-accent)]" aria-hidden="true" />
                <span className="max-w-[220px] truncate">Queued: {item}</span>
                <button
                  type="button"
                  onClick={() => onRemoveQueuedPrompt(idx)}
                  className="rounded p-0.5 text-[var(--q-fg-subtle)] hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
                  aria-label="Remove queued prompt"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        )}

        <form
          onSubmit={handleFormSubmit}
          className="rounded-2xl border border-[var(--q-border)] bg-[var(--q-card)] transition-colors focus-within:border-[var(--q-accent)]"
        >
          {/* Top Execution Environment & Project Scope Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--q-border-subtle)] px-2.5 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <ExecutionEnvSelector
                executionEnv={executionEnv}
                onSelectEnv={onSelectExecutionEnv}
                placement="up"
              />
              <ProjectScopeSelector
                projects={projects}
                activeProject={activeProject}
                onSelectProject={onSelectProject}
                onCreateProject={onCreateProject}
                placement="up"
              />
            </div>

            {hasContextStrip && (
              <div className="flex flex-wrap items-center gap-1.5">
                {showActiveCodeChip && activeFile && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[var(--q-accent)]/40 bg-[var(--q-accent-soft)] px-2 py-0.5 text-[11px] text-[var(--q-fg)]">
                    <FileCode2 className="h-3 w-3 shrink-0 text-[var(--q-accent)]" aria-hidden="true" />
                    <span className="max-w-[140px] truncate font-mono">
                      {activeFile.path.split('/').pop()}
                    </span>
                    <button
                      type="button"
                      onClick={onToggleActiveFileContext}
                      className="rounded p-0.5 text-[var(--q-fg-muted)] hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
                      aria-label={`Exclude ${activeFile.path} from prompt context`}
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                )}

                {attachments.map((att) => (
                  <span
                    key={att.id}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--q-border)] bg-[var(--q-canvas)] px-2 py-0.5 text-[11px] text-[var(--q-fg-muted)]"
                  >
                    <Paperclip className="h-3 w-3 shrink-0 text-[var(--q-fg-subtle)]" aria-hidden="true" />
                    <span className="max-w-[140px] truncate font-mono">{att.name}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveAttachment(att.id)}
                      className="rounded p-0.5 text-[var(--q-fg-subtle)] hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
                      aria-label={`Remove attachment ${att.name}`}
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Compact Media Studio Controls (shown cleanly only in Media mode) */}
          {activeMode === 'media' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--q-border-subtle)] bg-[var(--q-canvas)]/45 px-2.5 py-1.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] p-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateMediaSettings({
                        outputKind: 'image',
                        profileId:
                          mediaSettings.profileId === 'forgex-motion-v1'
                            ? 'qwen-image-2.1'
                            : mediaSettings.profileId,
                      })
                    }
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      mediaSettings.outputKind === 'image'
                        ? 'bg-[var(--q-accent-soft)] text-[var(--q-accent)]'
                        : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                    }`}
                  >
                    <ImageIcon className="h-3 w-3" aria-hidden="true" />
                    <span>Image</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateMediaSettings({
                        outputKind: 'video',
                        profileId: 'forgex-motion-v1',
                      })
                    }
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      mediaSettings.outputKind === 'video'
                        ? 'bg-[var(--q-accent-soft)] text-[var(--q-accent)]'
                        : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                    }`}
                  >
                    <Film className="h-3 w-3" aria-hidden="true" />
                    <span>Video</span>
                  </button>
                </div>

                <div className="inline-flex rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] p-0.5">
                  {(['16:9', '1:1', '9:16', '4:3'] as MediaAspectRatio[]).map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => onUpdateMediaSettings({ aspectRatio: ratio })}
                      className={`rounded-md px-2 py-0.5 font-mono text-[11px] transition-colors ${
                        mediaSettings.aspectRatio === ratio
                          ? 'bg-[var(--q-muted)] font-semibold text-[var(--q-fg)]'
                          : 'text-[var(--q-fg-subtle)] hover:text-[var(--q-fg)]'
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
              </div>

              <select
                aria-label="Media synthesis profile"
                value={mediaSettings.profileId}
                onChange={(e) =>
                  onUpdateMediaSettings({
                    profileId: e.target.value as MediaModelProfileId,
                  })
                }
                className="min-h-[26px] max-w-[220px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-2 font-mono text-[11px] text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
              >
                {MEDIA_MODEL_PROFILES.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Center Prompt Input */}
          <div className="px-3 pt-2 pb-1">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPTED_FILE_TYPES}
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
              aria-hidden="true"
            />
            <label htmlFor="quartz-prompt-input" className="sr-only">
              Message FORGEX {mode.label}
            </label>
            <textarea
              id="quartz-prompt-input"
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={(e) => onChangeDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isListening
                  ? 'Listening… speak your prompt clearly'
                  : canQueueWhileBusy
                    ? 'Type a follow-up to queue next…'
                    : webSearchEnabled && connectorRoute === 'cloud_api'
                      ? `Ask FORGEX ${mode.label} with live web grounding enabled…`
                      : mode.placeholder
              }
              disabled={isBusy && !canQueueWhileBusy}
              className="quartz-scroll max-h-36 min-h-[42px] w-full resize-none bg-transparent py-1.5 text-[15px] leading-snug text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:outline-none disabled:opacity-65"
            />
          </div>

          {/* Bottom Controls Row inside Composer Card */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 pb-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isBusy && !canQueueWhileBusy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--q-fg-subtle)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)] disabled:opacity-50"
                aria-label="Attach local code or text file"
                title="Attach file (.ts, .kt, .py, .html, .md, .json…)"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>

              <ModelSelectorPopover
                models={models}
                selectedModel={selectedModel}
                providerStatus={providerStatus}
                onSelectModel={onSelectModel}
                onAddCustomModel={onAddCustomModel}
                onRefreshModels={onRefreshModels}
                onOpenVault={onOpenVaultSettings}
              />

              {connectorRoute === 'cloud_api' && (
                <button
                  type="button"
                  onClick={onToggleWebSearch}
                  aria-pressed={webSearchEnabled}
                  className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    webSearchEnabled
                      ? 'bg-[var(--q-accent-soft)] text-[var(--q-accent)]'
                      : 'text-[var(--q-fg-subtle)] hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]'
                  }`}
                  title="Toggle live Google Search web grounding for this turn"
                >
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {webSearchEnabled ? 'Web On' : 'Web'}
                  </span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={cycleReasoningDepth}
                className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)] whitespace-nowrap shrink-0"
                title={`Reasoning depth: ${activeDepthOption.label} — ${activeDepthOption.hint}. Click to cycle.`}
                aria-label={`Reasoning depth ${activeDepthOption.label}, click to change`}
              >
                <Gauge className="h-3.5 w-3.5 text-[var(--q-accent)]" aria-hidden="true" />
                <span>{activeDepthOption.label}</span>
              </button>

              <button
                type="button"
                onClick={onOpenGeneralSettings}
                className="hidden min-h-[30px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)] whitespace-nowrap shrink-0 sm:inline-flex"
                title={`Permission mode: ${permissionLabel}. Click to configure in General Settings.`}
              >
                <Shield className="h-3.5 w-3.5 text-[var(--q-fg-subtle)]" aria-hidden="true" />
                <span>{permissionLabel}</span>
              </button>

              {speechSupported && !isBusy && (
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  aria-pressed={isListening}
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    isListening
                      ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30'
                      : 'text-[var(--q-fg-subtle)] hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]'
                  }`}
                  aria-label={isListening ? 'Stop voice dictation' : 'Start voice input'}
                  title={isListening ? 'Stop voice dictation' : 'Voice input'}
                >
                  {isListening ? (
                    <MicOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Mic className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              )}

              {activeMode === 'media' && connectorRoute === 'cloud_api' && !isBusy && (
                <button
                  type="button"
                  disabled={!canSend}
                  onClick={onRunMediaSpec}
                  className="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-[var(--q-accent)] bg-[var(--q-accent-soft)] px-2.5 text-xs font-semibold text-[var(--q-fg)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:border-[var(--q-border)] disabled:bg-transparent disabled:text-[var(--q-fg-subtle)] whitespace-nowrap"
                  title="Generate structured Media Asset Spec via /api/quartz/imagine"
                >
                  <Layers className="h-3.5 w-3.5 text-[var(--q-accent)]" aria-hidden="true" />
                  <span className="hidden sm:inline">Spec</span>
                </button>
              )}

              {isBusy && (!canQueueWhileBusy || !draft.trim()) ? (
                <button
                  type="button"
                  onClick={onStop}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-600 text-white transition-opacity hover:opacity-90"
                  aria-label="Stop response generation"
                  title="Stop generating"
                >
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!canSend}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--q-cta)] text-[var(--q-cta-fg)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-[var(--q-muted)] disabled:text-[var(--q-fg-subtle)]"
                  aria-label={
                    canQueueWhileBusy
                      ? 'Queue follow-up prompt'
                      : `Send prompt to FORGEX ${mode.label}`
                  }
                  title={
                    canQueueWhileBusy
                      ? 'Queue follow-up prompt'
                      : sendKeyBehavior === 'ctrl_enter'
                        ? 'Send prompt (Ctrl+Enter)'
                        : 'Send prompt (Enter)'
                  }
                >
                  <ArrowUp className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
