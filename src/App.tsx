import { useCallback, useEffect, useState } from 'react';
import { ChatScreen } from './components/ChatScreen';
import { CodeWorkspacePane } from './components/CodeWorkspacePane';
import { DesktopDownloadModal } from './components/DesktopDownloadModal';
import { ModeContextPanel } from './components/ModeContextPanel';
import { DesktopModeRail, MobileBottomModeBar } from './components/ModeSwitcher';
import { PromptComposer } from './components/PromptComposer';
import { SettingsModal } from './components/SettingsModal';
import { TopAppBar } from './components/TopAppBar';
import { useQuartzStore } from './store/useQuartzStore';
import type { QuartzModeId, SettingsSectionId } from './types/quartz';

export default function App() {
  const store = useQuartzStore();
  const [toolsDrawerOpen, setToolsDrawerOpen] = useState(false);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('general');
  const [focusSettingsSearch, setFocusSettingsSearch] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [codePaneOpen, setCodePaneOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    return store.activeMode === 'code' && window.innerWidth >= 1024;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (store.activeMode === 'code' && window.innerWidth >= 1024) {
      setCodePaneOpen(true);
    } else if (store.activeMode !== 'code') {
      setCodePaneOpen(false);
    }
  }, [store.activeMode]);

  const openSettingsModal = useCallback(
    (section: SettingsSectionId = 'general', focusSearch = false) => {
      setSettingsSection(section);
      setFocusSettingsSearch(focusSearch);
      setSettingsOpen(true);
    },
    []
  );

  const runShortcutAction = useCallback(
    (shortcutId: string) => {
      switch (shortcutId) {
        case 'open_settings_search':
          openSettingsModal('general', true);
          break;
        case 'open_file_search':
          setSettingsOpen(false);
          setCodePaneOpen(true);
          break;
        case 'new_conversation':
          setSettingsOpen(false);
          store.clearCurrentThread();
          break;
        case 'switch_mode_chat':
          setSettingsOpen(false);
          store.selectMode('chat');
          break;
        case 'switch_mode_code':
          setSettingsOpen(false);
          store.selectMode('code');
          setCodePaneOpen(true);
          break;
        case 'toggle_sidebar':
          setSidebarCollapsed((prev) => !prev);
          break;
        case 'toggle_code_pane':
          setCodePaneOpen((prev) => !prev);
          break;
        case 'toggle_tools_drawer':
          setSettingsOpen(false);
          setToolsDrawerOpen((prev) => !prev);
          break;
        case 'zoom_in':
          store.updateSettings({
            uiZoom: Math.min(130, store.settings.uiZoom + 10),
          });
          break;
        case 'zoom_out':
          store.updateSettings({
            uiZoom: Math.max(80, store.settings.uiZoom - 10),
          });
          break;
        case 'reset_zoom':
          store.updateSettings({ uiZoom: 100 });
          break;
        default:
          break;
      }
    },
    [openSettingsModal, store]
  );

  // Global keyboard shortcuts honoring user's Shortcuts preferences
  useEffect(() => {
    const isEnabled = (id: string) => !store.settings.disabledShortcutIds.includes(id);

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === ',' && isEnabled('open_settings_search')) {
        e.preventDefault();
        openSettingsModal('general', false);
        return;
      }
      if (mod && !e.shiftKey && key === 'k' && isEnabled('open_settings_search')) {
        e.preventDefault();
        openSettingsModal('general', true);
        return;
      }
      if (mod && !e.shiftKey && key === 'p' && isEnabled('open_file_search')) {
        e.preventDefault();
        runShortcutAction('open_file_search');
        return;
      }
      if (mod && e.shiftKey && key === 'l' && isEnabled('new_conversation')) {
        e.preventDefault();
        runShortcutAction('new_conversation');
        return;
      }
      if (mod && !e.shiftKey && key === 'b' && isEnabled('toggle_sidebar')) {
        e.preventDefault();
        runShortcutAction('toggle_sidebar');
        return;
      }
      if (mod && e.shiftKey && key === 'b' && isEnabled('toggle_code_pane')) {
        e.preventDefault();
        runShortcutAction('toggle_code_pane');
        return;
      }
      if (mod && e.shiftKey && key === 't' && isEnabled('toggle_tools_drawer')) {
        e.preventDefault();
        runShortcutAction('toggle_tools_drawer');
        return;
      }
      if (e.altKey && key === '1' && isEnabled('switch_mode_chat')) {
        e.preventDefault();
        runShortcutAction('switch_mode_chat');
        return;
      }
      if (e.altKey && key === '2' && isEnabled('switch_mode_code')) {
        e.preventDefault();
        runShortcutAction('switch_mode_code');
        return;
      }
      if (mod && (key === '=' || key === '+') && isEnabled('zoom_in')) {
        e.preventDefault();
        runShortcutAction('zoom_in');
        return;
      }
      if (mod && key === '-' && isEnabled('zoom_out')) {
        e.preventDefault();
        runShortcutAction('zoom_out');
        return;
      }
      if (mod && key === '0' && isEnabled('reset_zoom')) {
        e.preventDefault();
        runShortcutAction('reset_zoom');
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [openSettingsModal, runShortcutAction, store.settings.disabledShortcutIds]);

  const handleSelectMode = (modeId: QuartzModeId) => {
    store.selectMode(modeId);
  };

  const handleApplyCode = (code: string, suggestedPath?: string) => {
    const result = store.applyCodeToWorkspace(code, suggestedPath);
    if (store.settings.artifactsEnabled) {
      setCodePaneOpen(true);
    }
    return result;
  };

  const activePermission =
    store.executionEnv === 'remote'
      ? store.settings.remotePermission
      : store.settings.localPermission;

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[var(--q-canvas)] text-[var(--q-fg)]">
      {/* Desktop Left Navigation Rail */}
      <DesktopModeRail
        activeMode={store.activeMode}
        threadCounts={store.threadCounts}
        interfaceLayout={store.settings.interfaceLayout}
        projects={store.projects}
        activeProject={store.activeProject}
        collapsed={sidebarCollapsed}
        onSelectMode={handleSelectMode}
        onSelectProject={store.selectProject}
        onOpenPlugins={() => openSettingsModal('plugins', false)}
        onOpenDownloadApp={() => setDownloadModalOpen(true)}
        onOpenSettings={() => openSettingsModal('general', false)}
      />

      {/* Primary Chat & Assistant Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--q-canvas)]">
        <TopAppBar
          activeMode={store.activeMode}
          selectedModelLabel={store.selectedModel.label}
          interfaceLayout={store.settings.interfaceLayout}
          executionEnv={store.executionEnv}
          projects={store.projects}
          activeProject={store.activeProject}
          lifecycle={store.lifecycle}
          hasMessages={store.messages.length > 0}
          codePaneOpen={codePaneOpen}
          workspaceFileCount={store.workspaceFiles.length}
          onSelectExecutionEnv={store.selectExecutionEnv}
          onSelectProject={store.selectProject}
          onCreateProject={store.createProject}
          onToggleCodePane={() => setCodePaneOpen((prev) => !prev)}
          onClearThread={store.clearCurrentThread}
          onOpenToolsDrawer={() => setToolsDrawerOpen(true)}
          onOpenSettings={() => openSettingsModal('general', false)}
        />

        <ChatScreen
          activeMode={store.activeMode}
          selectedModelLabel={store.selectedModel.label}
          preferredName={store.settings.preferredName}
          conversationSteps={store.settings.conversationSteps}
          openLinksIn={store.settings.openLinksIn}
          browserActuationRules={store.settings.browserActuationRules}
          messages={store.messages}
          lifecycle={store.lifecycle}
          activeError={store.activeError}
          connectorRoute={store.connectorRoute}
          degradedBanner={store.degradedBanner}
          onDismissDegradedBanner={store.dismissDegradedBanner}
          onRecordVisitedLink={store.recordVisitedLink}
          onApplyCode={handleApplyCode}
          onRegenerateMedia={(artifact, overrides) =>
            void store.regenerateMediaArtifact(artifact, overrides)
          }
          onSelectQuickPrompt={(prompt) => void store.sendPrompt(prompt)}
          onStopStreaming={store.stopStreaming}
          onRetry={() => void store.retryLastError()}
          onUseFallback={() => void store.recoverWithFallback()}
          onSwitchMode={store.switchModeFromError}
          onDismissError={store.dismissError}
        />

        <PromptComposer
          activeMode={store.activeMode}
          draft={store.draft}
          lifecycle={store.lifecycle}
          connectorRoute={store.connectorRoute}
          executionEnv={store.executionEnv}
          projects={store.projects}
          activeProject={store.activeProject}
          webSearchEnabled={store.webSearchEnabled}
          models={store.modelCatalog}
          selectedModel={store.selectedModel}
          providerStatus={store.providerStatus}
          reasoningDepth={store.reasoningDepth}
          sendKeyBehavior={store.settings.sendKeyBehavior}
          queuedMessageBehavior={store.settings.queuedMessageBehavior}
          queuedPrompts={store.queuedPrompts}
          activePermission={activePermission}
          spokenLanguage={store.settings.spokenLanguage}
          attachments={store.attachments}
          activeFile={store.activeFile}
          includeActiveFileContext={store.includeActiveFileContext}
          mediaSettings={store.settings.mediaSettings}
          onUpdateMediaSettings={(patch) =>
            store.updateSettings({
              mediaSettings: { ...store.settings.mediaSettings, ...patch },
            })
          }
          onSelectExecutionEnv={store.selectExecutionEnv}
          onSelectProject={store.selectProject}
          onCreateProject={store.createProject}
          onSelectModel={store.selectModel}
          onAddCustomModel={store.addCustomModel}
          onRefreshModels={() => void store.refreshHealth()}
          onChangeReasoningDepth={store.setReasoningDepth}
          onOpenGeneralSettings={() => openSettingsModal('general', false)}
          onOpenVaultSettings={() => openSettingsModal('vault', false)}
          onRemoveQueuedPrompt={store.removeQueuedPrompt}
          onToggleWebSearch={() => store.setWebSearchEnabled((prev) => !prev)}
          onAddAttachment={store.addAttachment}
          onRemoveAttachment={store.removeAttachment}
          onToggleActiveFileContext={() =>
            store.setIncludeActiveFileContext((prev) => !prev)
          }
          onChangeDraft={store.setDraft}
          onSubmit={() => void store.sendPrompt()}
          onRunMediaSpec={() => void store.runMediaSpecPrompt()}
          onStop={store.stopStreaming}
        />

        {/* Mobile / Tablet Android Bottom Mode Switcher */}
        <MobileBottomModeBar
          activeMode={store.activeMode}
          threadCounts={store.threadCounts}
          onSelectMode={handleSelectMode}
        />
      </div>

      {/* Responsive Code Explorer, Editor & Live Preview Split Pane */}
      <CodeWorkspacePane
        open={codePaneOpen}
        projectName={store.activeProject.name}
        files={store.workspaceFiles}
        activeFile={store.activeFile}
        includeActiveFileContext={store.includeActiveFileContext}
        lastUndoSnapshot={store.lastUndoSnapshot}
        onClose={() => setCodePaneOpen(false)}
        onSelectFile={store.setActiveFileId}
        onCreateFile={store.createWorkspaceFile}
        onUpdateContent={store.updateWorkspaceFileContent}
        onDeleteFile={store.deleteWorkspaceFile}
        onToggleIncludeContext={() =>
          store.setIncludeActiveFileContext((prev) => !prev)
        }
        onUndoApply={store.undoLastApply}
        onExportProject={store.exportWorkspaceBundle}
      />

      {/* Slide-Over Tools, TradeMath, Drive & Diagnostics Drawer */}
      <ModeContextPanel
        activeMode={store.activeMode}
        activeDraft={store.draft}
        connectorRoute={store.connectorRoute}
        selectedModel={store.selectedModel}
        reasoningDepth={store.reasoningDepth}
        providerStatus={store.providerStatus}
        simulateFault={store.simulateFault}
        health={store.health}
        authSession={store.authSession}
        license={store.license}
        open={toolsDrawerOpen}
        onClose={() => setToolsDrawerOpen(false)}
        onSelectConnector={store.setConnectorRoute}
        onChangeReasoningDepth={store.setReasoningDepth}
        onRunQuickAction={(prompt) => void store.sendPrompt(prompt)}
        onPostDeterministicReport={store.insertDeterministicReport}
        onAttachDriveContext={(filename, excerpt) => {
          store.addAttachment(filename, excerpt, 'google_drive');
        }}
        onTriggerSampleError={(fault) => void store.triggerSampleError(fault)}
        onExportWorkspace={store.exportWorkspaceBundle}
        onRefreshHealth={() => void store.refreshHealth()}
      />

      {/* Comprehensive Searchable 8-Section Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        initialSection={settingsSection}
        focusSearch={focusSettingsSearch}
        settings={store.settings}
        projects={store.projects}
        activeProject={store.activeProject}
        models={store.modelCatalog}
        selectedModel={store.selectedModel}
        providerStatus={store.providerStatus}
        mediaRuntimeStatus={store.mediaRuntimeStatus}
        health={store.health}
        authSession={store.authSession}
        license={store.license}
        browsingHistory={store.browsingHistory}
        wakeLockActive={store.wakeLockActive}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={store.updateSettings}
        onResetSettings={store.resetSettings}
        onSelectProject={store.selectProject}
        onSelectModel={store.selectModel}
        onRefreshModels={() => void store.refreshHealth()}
        onRunShortcut={runShortcutAction}
        onClearBrowsingHistory={store.clearBrowsingHistory}
        onExportWorkspace={store.exportWorkspaceBundle}
        onClearAllLocalData={store.clearAllLocalData}
        onResetProjects={store.resetProjectsToDefaults}
      />

      <DesktopDownloadModal
        open={downloadModalOpen}
        onClose={() => setDownloadModalOpen(false)}
      />
    </div>
  );
}
