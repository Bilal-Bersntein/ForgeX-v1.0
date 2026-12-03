import {
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  Cloud,
  Cpu,
  Download,
  FolderSearch,
  Globe,
  HardDrive,
  Package,
  RefreshCw,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { QUARTZ_DOMAINS, QUARTZ_RELEASE_META } from '../config/domains';
import { REASONING_DEPTH_OPTIONS } from '../config/models';
import { formatMicroUsd } from '../core/deterministicTools';
import { getQuartzMode } from '../modes/modeDefinitions';
import type {
  AuthSessionContract,
  BackendHealth,
  ConnectorRoute,
  DeterministicReport,
  LicenseContract,
  ModelCatalogEntry,
  ProviderStatusSummary,
  QuartzModeId,
  ReasoningDepth,
  SimulatedFaultMode,
} from '../types/quartz';
import { DeterministicWorkbench } from './DeterministicWorkbench';
import { GoogleDriveDrawer } from './GoogleDriveDrawer';

type DrawerTab = 'tools' | 'drive' | 'advanced';

interface ModeContextPanelProps {
  activeMode: QuartzModeId;
  activeDraft: string;
  connectorRoute: ConnectorRoute;
  selectedModel: ModelCatalogEntry;
  reasoningDepth: ReasoningDepth;
  providerStatus: ProviderStatusSummary | null;
  simulateFault: SimulatedFaultMode;
  health: BackendHealth | null;
  authSession: AuthSessionContract | null;
  license: LicenseContract | null;
  open: boolean;
  onClose: () => void;
  onSelectConnector: (route: ConnectorRoute) => void;
  onChangeReasoningDepth: (depth: ReasoningDepth) => void;
  onRunQuickAction: (prompt: string) => void;
  onPostDeterministicReport: (report: DeterministicReport) => void;
  onAttachDriveContext: (filename: string, excerpt: string) => void;
  onTriggerSampleError: (fault: Exclude<SimulatedFaultMode, 'none'>) => void;
  onExportWorkspace: () => void;
  onRefreshHealth: () => void;
}

export function ModeContextPanel({
  activeMode,
  activeDraft,
  connectorRoute,
  selectedModel,
  reasoningDepth,
  providerStatus,
  simulateFault,
  health,
  authSession,
  license,
  open,
  onClose,
  onSelectConnector,
  onChangeReasoningDepth,
  onRunQuickAction,
  onPostDeterministicReport,
  onAttachDriveContext,
  onTriggerSampleError,
  onExportWorkspace,
  onRefreshHealth,
}: ModeContextPanelProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>('tools');
  const mode = getQuartzMode(activeMode);

  if (!open) return null;

  const handleQuickAction = (prompt: string) => {
    onClose();
    onRunQuickAction(prompt);
  };

  const handleReport = (report: DeterministicReport) => {
    onClose();
    onPostDeterministicReport(report);
  };

  const handleDriveAttach = (filename: string, excerpt: string) => {
    onAttachDriveContext(filename, excerpt);
    onClose();
  };

  const handleFault = (fault: Exclude<SimulatedFaultMode, 'none'>) => {
    onClose();
    onTriggerSampleError(fault);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-black/60 backdrop-blur-xs sm:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-label="Workspace settings, tools, and Google Drive"
    >
      <div
        className="absolute inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 flex max-h-[86dvh] w-full flex-col rounded-t-3xl border-t border-[var(--q-border)] bg-[var(--q-surface)] text-[var(--q-fg)] shadow-2xl sm:max-h-none sm:h-full sm:w-[400px] sm:rounded-none sm:border-l sm:border-t-0">
        {/* Drawer Header */}
        <div className="shrink-0 border-b border-[var(--q-border)] px-5 pt-3 pb-3 sm:pt-4">
          <div className="mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-[var(--q-border)] sm:hidden" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-[var(--q-fg)]">
                Workspace Tools &amp; Drive
              </h2>
              <p className="truncate font-mono text-xs text-[var(--q-fg-subtle)]">
                {selectedModel.label}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-[var(--q-fg-muted)] transition-colors hover:bg-[var(--q-muted)] hover:text-[var(--q-fg)]"
              aria-label="Close tools drawer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* 3-Tab Switcher */}
          <div
            role="tablist"
            aria-label="Settings drawer sections"
            className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-[var(--q-canvas)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'tools'}
              onClick={() => setActiveTab('tools')}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'tools'
                  ? 'bg-[var(--q-accent)] text-[var(--q-accent-fg)]'
                  : 'text-[var(--q-fg-muted)] hover:text-[var(--q-fg)]'
              }`}
            >
              <Wrench className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Tools</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'drive'}
              onClick={() => setActiveTab('drive')}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'drive'
                  ? 'bg-[#2563EB] text-[#FFFFFF]'
                  : 'text-[#CBD5E1] hover:text-[#F8FAFC]'
              }`}
            >
              <FolderSearch className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Drive</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'advanced'}
              onClick={() => setActiveTab('advanced')}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'advanced'
                  ? 'bg-[#2563EB] text-[#FFFFFF]'
                  : 'text-[#CBD5E1] hover:text-[#F8FAFC]'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Advanced</span>
            </button>
          </div>
        </div>

        {/* Drawer Content */}
        <div className="quartz-scroll flex-1 overflow-y-auto px-5 py-5">
          {activeTab === 'tools' && (
            <div className="space-y-5">
              {/* Route & Reasoning Controls */}
              <section>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#F8FAFC]">Execution Route</h3>
                  <button
                    type="button"
                    onClick={onRefreshHealth}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 text-xs font-medium text-[#94A3B8] transition-colors hover:bg-[#1E293B] hover:text-[#F8FAFC] whitespace-nowrap"
                    aria-label="Refresh provider endpoints"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Probe</span>
                  </button>
                </div>

                <div
                  role="group"
                  aria-label="Assistant connector mode"
                  className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-xl bg-[#0B1120] p-1"
                >
                  <button
                    type="button"
                    onClick={() => onSelectConnector('cloud_api')}
                    aria-pressed={connectorRoute === 'cloud_api'}
                    className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      connectorRoute === 'cloud_api'
                        ? 'bg-[#2563EB] text-[#FFFFFF]'
                        : 'text-[#CBD5E1] hover:text-[#F8FAFC]'
                    }`}
                  >
                    <Cloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Forgecore / Cloud</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectConnector('local_fallback')}
                    aria-pressed={connectorRoute === 'local_fallback'}
                    className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      connectorRoute === 'local_fallback'
                        ? 'bg-[#2563EB] text-[#FFFFFF]'
                        : 'text-[#CBD5E1] hover:text-[#F8FAFC]'
                    }`}
                  >
                    <HardDrive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Offline Fallback</span>
                  </button>
                </div>

                <div className="mt-3">
                  <p className="text-xs font-medium text-[#CBD5E1]">Reasoning Depth</p>
                  <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-xl bg-[#0B1120] p-1">
                    {REASONING_DEPTH_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeReasoningDepth(opt.id)}
                        aria-pressed={reasoningDepth === opt.id}
                        className={`min-h-[34px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          reasoningDepth === opt.id
                            ? 'bg-[#2563EB] text-[#FFFFFF]'
                            : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Export Project Action */}
              <section className="border-t border-[#334155]/80 pt-4">
                <button
                  type="button"
                  onClick={onExportWorkspace}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#334155] bg-[#111827] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] transition-colors hover:border-[#2563EB] hover:bg-[#1E293B]"
                >
                  <Package className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
                  <span>Export Workspace &amp; Session (.json)</span>
                </button>
              </section>

              {/* Collapsible Deterministic Workbench (TradeMath, Secret Gate, etc.) */}
              <details className="group rounded-xl border border-[#334155]/80 bg-[#111827]/70 px-3.5 py-2.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-[#F8FAFC]">
                  <span>Mode Utilities &amp; Calculators</span>
                  <ChevronDown
                    className="h-4 w-4 text-[#94A3B8] transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="mt-2">
                  <DeterministicWorkbench
                    activeMode={activeMode}
                    activeDraft={activeDraft}
                    onPostReport={handleReport}
                  />
                </div>
              </details>

              {/* Mode Quick Prompts */}
              <section className="border-t border-[#334155]/80 pt-4">
                <h3 className="text-sm font-semibold text-[#F8FAFC]">Quick Prompts</h3>
                <div className="mt-2.5 space-y-2">
                  {mode.quickActions.map((action) => (
                    <button
                      key={action.id}
                      type="button"
                      onClick={() => handleQuickAction(action.prompt)}
                      className="group flex min-h-[48px] w-full items-start justify-between gap-2 rounded-xl border border-[#334155]/80 bg-[#111827] px-3.5 py-2.5 text-left transition-colors hover:border-[#2563EB] hover:bg-[#1E293B]/80"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#F8FAFC]">
                          {action.label}
                        </p>
                        <p className="mt-0.5 text-xs text-[#94A3B8]">
                          {action.description}
                        </p>
                      </div>
                      <ArrowUpRight
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8] group-hover:text-[#3B82F6]"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {activeTab === 'drive' && (
            <GoogleDriveDrawer
              onAttachDriveContext={handleDriveAttach}
              showDomainsSection={false}
            />
          )}

          {activeTab === 'advanced' && (
            <div className="space-y-3">
              {/* Providers & Server Environment Credentials */}
              <details
                open
                className="group rounded-xl border border-[#334155]/80 bg-[#111827]/70 p-3.5"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-[#F8FAFC]">
                  <span className="inline-flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
                    <span>Providers &amp; Optional Server Env</span>
                  </span>
                  <ChevronDown
                    className="h-4 w-4 text-[#94A3B8] transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#94A3B8]">Forgecore Server</dt>
                    <dd className="font-mono text-[#CBD5E1]">
                      {providerStatus?.forgecoreReachable ? 'Online' : 'Hosted/Local Adapter'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#94A3B8]">Ollama Local</dt>
                    <dd className="font-mono text-[#CBD5E1]">
                      {providerStatus?.ollamaLocalReachable
                        ? `Live (${providerStatus.ollamaLocalModels.length} tags)`
                        : 'localhost:11434 offline'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#94A3B8]">Ollama Cloud Key</dt>
                    <dd className="font-mono text-[#CBD5E1]">
                      {providerStatus?.ollamaCloudConfigured ? 'Configured' : 'Optional (Fallback)'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#94A3B8]">Hosted Gemini Key</dt>
                    <dd className="font-mono text-[#CBD5E1]">
                      {health?.geminiConfigured ? 'Configured' : 'Optional (Fallback)'}
                    </dd>
                  </div>
                </dl>
                <p className="mt-3 text-[11px] leading-relaxed text-[#94A3B8]">
                  Optional API keys (<span className="font-mono">GEMINI_API_KEY</span>,{' '}
                  <span className="font-mono">OLLAMA_API_KEY</span>) stay strictly server-side in environment secrets. No key is required to start chatting or coding.
                </p>
              </details>

              {/* Entitlement & Metering Contract */}
              <details className="group rounded-xl border border-[#334155]/80 bg-[#111827]/70 p-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-[#F8FAFC]">
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
                    <span>Contract &amp; Metering</span>
                  </span>
                  <ChevronDown
                    className="h-4 w-4 text-[#94A3B8] transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#94A3B8]">Session</dt>
                    <dd className="truncate font-medium text-[#CBD5E1]">
                      {authSession ? authSession.entitlementMode.replace('_', ' ') : 'Checking…'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#94A3B8]">Policy Key ID</dt>
                    <dd className="font-mono text-[#CBD5E1]">
                      {license ? license.policyKeyId.slice(0, 12) : 'fecef81a7f13'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#94A3B8]">Session Spend</dt>
                    <dd className="font-mono tabular-nums text-[#F8FAFC]">
                      {license ? formatMicroUsd(license.sessionSpentMicroUsd) : '$0.0000'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#94A3B8]">Failure Charge</dt>
                    <dd className="font-mono tabular-nums text-emerald-300">$0.0000 (Protected)</dd>
                  </div>
                </dl>
              </details>

              {/* Multi-Domain & /downloads/quartz/ Distribution */}
              <details className="group rounded-xl border border-[#334155]/80 bg-[#111827]/70 p-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-[#F8FAFC]">
                  <span className="inline-flex items-center gap-2">
                    <Globe className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
                    <span>Domains &amp; Android Installer</span>
                  </span>
                  <ChevronDown
                    className="h-4 w-4 text-[#94A3B8] transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <p className="mt-2 text-xs text-[#94A3B8]">
                  Release {QUARTZ_RELEASE_META.versionName} · API {QUARTZ_RELEASE_META.targetSdk}
                </p>
                <ul className="mt-2.5 space-y-2">
                  {QUARTZ_DOMAINS.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-lg border border-[#334155]/70 bg-[#0B1120] px-3 py-2"
                    >
                      <p className="font-mono text-xs font-semibold text-[#F8FAFC]">
                        {item.domain}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#CBD5E1]">{item.role}</p>
                    </li>
                  ))}
                </ul>
                <a
                  href="/downloads/quartz/manifest.json"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-[#334155] bg-[#0B1120] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#2563EB] hover:text-[#F8FAFC]"
                >
                  <Download className="h-3.5 w-3.5 text-[#3B82F6]" aria-hidden="true" />
                  <span>Inspect /downloads/quartz/manifest.json</span>
                </a>
              </details>

              {/* Explicit Error & Recovery Testing */}
              <details className="group rounded-xl border border-[#334155]/80 bg-[#111827]/70 p-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-[#F8FAFC]">
                  <span className="inline-flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden="true" />
                    <span>Test Recovery States</span>
                  </span>
                  <ChevronDown
                    className="h-4 w-4 text-[#94A3B8] transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="mt-3 grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => handleFault('network')}
                    className="flex min-h-[40px] items-center justify-between rounded-lg border border-[#334155] bg-[#0B1120] px-3 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#DC2626]/70 hover:text-[#F8FAFC]"
                  >
                    <span>Simulate Network Drop</span>
                    <span className="font-mono text-[11px] text-[#94A3B8]">
                      {simulateFault === 'network' ? 'Active' : 'Test'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFault('stream_disconnect')}
                    className="flex min-h-[40px] items-center justify-between rounded-lg border border-[#334155] bg-[#0B1120] px-3 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#DC2626]/70 hover:text-[#F8FAFC]"
                  >
                    <span>Simulate Mid-Stream Drop</span>
                    <span className="font-mono text-[11px] text-[#94A3B8]">
                      {simulateFault === 'stream_disconnect' ? 'Active' : 'SSE'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFault('rate_limit')}
                    className="flex min-h-[40px] items-center justify-between rounded-lg border border-[#334155] bg-[#0B1120] px-3 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#DC2626]/70 hover:text-[#F8FAFC]"
                  >
                    <span>Simulate Rate Limit</span>
                    <span className="font-mono text-[11px] text-[#94A3B8]">
                      {simulateFault === 'rate_limit' ? 'Active' : '429'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFault('auth')}
                    className="flex min-h-[40px] items-center justify-between rounded-lg border border-[#334155] bg-[#0B1120] px-3 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#DC2626]/70 hover:text-[#F8FAFC]"
                  >
                    <span>Simulate Auth Error</span>
                    <span className="font-mono text-[11px] text-[#94A3B8]">
                      {simulateFault === 'auth' ? 'Active' : '403'}
                    </span>
                  </button>
                </div>
              </details>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
