import { useState, type ReactNode } from 'react';
import {
  FileCode2,
  FolderGit2,
  GitBranch,
  LayoutDashboard,
  Menu,
  MessageSquareCode,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  NavigationView,
  RepositoryRecord,
} from '../../types/codemind';

interface AppShellProps {
  activeView: NavigationView;
  onSelectView: (view: NavigationView) => void;
  repositories: RepositoryRecord[];
  activeRepo: RepositoryRecord;
  onSelectRepo: (repoId: string) => void;
  settings: AppSettings;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavigationView;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'analysis', label: 'Repository Analysis', icon: FolderGit2 },
  { id: 'assistant', label: 'AI Codebase Assistant', icon: MessageSquareCode },
  { id: 'explorer', label: 'Code Explorer', icon: FileCode2 },
  { id: 'reports', label: 'Analysis Reports', icon: ShieldAlert },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const VIEW_TITLES: Record<NavigationView, string> = {
  dashboard: 'Dashboard',
  analysis: 'Repository Analysis',
  assistant: 'AI Codebase Assistant',
  explorer: 'Code Explorer',
  reports: 'Analysis Reports',
  settings: 'Settings',
};

export function AppShell({
  activeView,
  onSelectView,
  repositories,
  activeRepo,
  onSelectRepo,
  settings,
  children,
}: AppShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const handleNavClick = (view: NavigationView) => {
    onSelectView(view);
    setMobileNavOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand mark */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-[#1f1f25] shrink-0">
        <button
          type="button"
          onClick={() => handleNavClick('dashboard')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none group"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect
              x="2"
              y="2"
              width="20"
              height="20"
              rx="5"
              fill="#17171d"
              stroke="#343440"
              strokeWidth="1.5"
            />
            <path
              d="M9.5 8.5L6.5 12L9.5 15.5M14.5 8.5L17.5 12L14.5 15.5M13 7.5L11 16.5"
              stroke="#a5b4fc"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display text-[15px] font-semibold tracking-tight text-white whitespace-nowrap">
            CodeMind
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-[#a1a1aa] hover:text-white rounded-md hover:bg-[#1a1a20]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Active Repository Selector */}
      <div className="px-4 py-4 border-b border-[#1f1f25]">
        <label
          htmlFor="sidebar-repo-select"
          className="block text-xs font-medium text-[#71717a] mb-1.5"
        >
          Active repository
        </label>
        <div className="relative">
          <select
            id="sidebar-repo-select"
            value={activeRepo.id}
            onChange={(e) => onSelectRepo(e.target.value)}
            className="w-full bg-[#15151a] border border-[#27272f] hover:border-[#373743] rounded-md px-2.5 py-2 text-xs font-mono text-[#e4e4e7] focus:border-[#5e6ad2] focus:outline-none cursor-pointer truncate"
          >
            {repositories.map((repo) => (
              <option key={repo.id} value={repo.id} className="bg-[#111114] text-[#f4f4f5]">
                {repo.fullName}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[#71717a] font-mono">
          <GitBranch className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{activeRepo.defaultBranch}</span>
          <span aria-hidden="true">·</span>
          <span>{activeRepo.commitSha}</span>
        </div>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-[13px] font-medium rounded-md transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#1b1b22] text-white'
                  : 'text-[#a1a1aa] hover:text-[#f4f4f5] hover:bg-[#141419]'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#a5b4fc]' : 'text-[#71717a]'}`}
                aria-hidden="true"
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Quiet Workspace Mode Footer */}
      <div className="px-4 py-3.5 border-t border-[#1f1f25] text-xs text-[#71717a]">
        <div className="flex items-center justify-between gap-2">
          <span>Data source</span>
          <span className="text-[#d4d4d8] font-medium">
            {settings.api.connectionMode === 'backend' ? 'FastAPI Backend' : 'Sample Dataset'}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#09090b] text-[#f4f4f5] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-[248px] shrink-0 bg-[#0d0d10] border-r border-[#1f1f25] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[264px] max-w-[82vw] bg-[#0d0d10] border-r border-[#1f1f25] h-full z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb left, 1 primary action right */}
        <header className="h-14 sticky top-0 z-30 bg-[#09090b]/95 backdrop-blur-sm border-b border-[#1f1f25] px-4 lg:px-8 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1.5 text-[#a1a1aa] hover:text-white rounded-md hover:bg-[#17171b]"
            >
              <Menu className="w-4 h-4" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#71717a] whitespace-nowrap hidden sm:inline">CodeMind</span>
              <span aria-hidden="true" className="text-[#3f3f46] hidden sm:inline">/</span>
              <span className="font-display font-medium text-[#f4f4f5] whitespace-nowrap">
                {VIEW_TITLES[activeView]}
              </span>
              <span aria-hidden="true" className="text-[#3f3f46] hidden md:inline">/</span>
              <span className="font-mono text-xs text-[#a1a1aa] truncate hidden md:inline">
                {activeRepo.fullName}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onSelectView('analysis')}
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#5e6ad2] hover:bg-[#6e7bf2] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Analyze Repository
            </button>
          </div>
        </header>

        <main
          className={`flex-1 w-full max-w-[1280px] mx-auto px-4 lg:px-8 ${
            settings.preferences.compactDensity ? 'py-5' : 'py-7'
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
