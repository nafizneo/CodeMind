import { useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import { AnalysisReportsView } from './components/views/AnalysisReportsView';
import { AssistantView } from './components/views/AssistantView';
import { CodeExplorerView } from './components/views/CodeExplorerView';
import { DashboardView } from './components/views/DashboardView';
import { RepositoryAnalysisView } from './components/views/RepositoryAnalysisView';
import { SettingsView } from './components/views/SettingsView';
import { SAMPLE_REPOSITORIES } from './data/sampleRepositories';
import {
  loadSettings,
  resetSettings,
  saveSettings,
} from './services/settingsStorage';
import type {
  AppSettings,
  CodeCitation,
  CodeSelectionTarget,
  NavigationView,
  RepositoryRecord,
} from './types/codemind';

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [activeView, setActiveView] = useState<NavigationView>(
    () => loadSettings().preferences.defaultView
  );
  const [repositories, setRepositories] = useState<RepositoryRecord[]>(SAMPLE_REPOSITORIES);
  const [activeRepoId, setActiveRepoId] = useState<string>(SAMPLE_REPOSITORIES[0].id);
  const [pendingAnalyzeUrl, setPendingAnalyzeUrl] = useState<string | null>(null);
  const [codeTarget, setCodeTarget] = useState<CodeSelectionTarget | null>(null);

  const activeRepo =
    repositories.find((repo) => repo.id === activeRepoId) ?? repositories[0];

  const handleSelectRepo = (repoId: string) => {
    setActiveRepoId(repoId);
    setCodeTarget(null);
  };

  const handleSelectRepoAndNavigate = (repoId: string, view: NavigationView) => {
    setActiveRepoId(repoId);
    setCodeTarget(null);
    setActiveView(view);
  };

  const handleQuickAnalyze = (githubUrl: string) => {
    setPendingAnalyzeUrl(githubUrl);
    setActiveView('analysis');
  };

  const handleAddLiveRepo = (liveRepo: RepositoryRecord) => {
    setRepositories((prev) => [
      liveRepo,
      ...prev.filter((r) => r.id !== liveRepo.id),
    ]);
    setActiveRepoId(liveRepo.id);
    setCodeTarget(null);
  };

  const handleOpenFileInExplorer = (filePath: string, startLine?: number, endLine?: number) => {
    setCodeTarget({
      filePath,
      startLine,
      endLine: endLine ?? startLine,
      requestedAt: Date.now(),
    });
    setActiveView('explorer');
  };

  const handleJumpToCitation = (citation: CodeCitation) => {
    handleOpenFileInExplorer(citation.filePath, citation.startLine, citation.endLine);
  };

  const handleSaveSettings = (next: AppSettings) => {
    const saved = saveSettings(next);
    setSettings(saved);
  };

  const handleResetSettings = () => {
    const defaults = resetSettings();
    setSettings(defaults);
  };

  return (
    <AppShell
      activeView={activeView}
      onSelectView={setActiveView}
      repositories={repositories}
      activeRepo={activeRepo}
      onSelectRepo={handleSelectRepo}
      settings={settings}
    >
      {activeView === 'dashboard' && (
        <DashboardView
          repositories={repositories}
          activeRepo={activeRepo}
          onSelectRepoAndNavigate={handleSelectRepoAndNavigate}
          onQuickAnalyze={handleQuickAnalyze}
          onNavigate={setActiveView}
        />
      )}

      {activeView === 'analysis' && (
        <RepositoryAnalysisView
          repositories={repositories}
          activeRepo={activeRepo}
          pendingAnalyzeUrl={pendingAnalyzeUrl}
          onClearPendingUrl={() => setPendingAnalyzeUrl(null)}
          onSelectRepo={handleSelectRepo}
          onAddLiveRepo={handleAddLiveRepo}
          onOpenFileInExplorer={(path) => handleOpenFileInExplorer(path)}
          onNavigate={setActiveView}
          settings={settings}
        />
      )}

      {activeView === 'assistant' && (
        <AssistantView
          activeRepo={activeRepo}
          settings={settings}
          onJumpToCitation={handleJumpToCitation}
          onNavigate={setActiveView}
        />
      )}

      {activeView === 'explorer' && (
        <CodeExplorerView
          activeRepo={activeRepo}
          selectionTarget={codeTarget}
          settings={settings}
          onNavigate={setActiveView}
        />
      )}

      {activeView === 'reports' && (
        <AnalysisReportsView
          activeRepo={activeRepo}
          settings={settings}
          onInspectIssueInExplorer={(filePath, line) =>
            handleOpenFileInExplorer(filePath, line, line)
          }
          onNavigate={setActiveView}
        />
      )}

      {activeView === 'settings' && (
        <SettingsView
          key={`${settings.api.baseUrl}-${settings.preferences.editorFontSize}-${settings.aiModel.model}`}
          settings={settings}
          onSaveSettings={handleSaveSettings}
          onResetSettings={handleResetSettings}
        />
      )}
    </AppShell>
  );
}
