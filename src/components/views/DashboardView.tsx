import { useState, type FormEvent } from 'react';
import { ArrowRight, Code2, FolderGit2, MessageSquareCode, ShieldAlert } from 'lucide-react';
import type { NavigationView, RepositoryRecord } from '../../types/codemind';
import { formatCompactNumber, parseGitHubUrl } from '../../utils/repository';
import { SampleDataNotice } from '../ui/StateViews';

interface DashboardViewProps {
  repositories: RepositoryRecord[];
  activeRepo: RepositoryRecord;
  onSelectRepoAndNavigate: (repoId: string, view: NavigationView) => void;
  onQuickAnalyze: (githubUrl: string) => void;
  onNavigate: (view: NavigationView) => void;
}

export function DashboardView({
  repositories,
  activeRepo,
  onSelectRepoAndNavigate,
  onQuickAnalyze,
  onNavigate,
}: DashboardViewProps) {
  const [repoUrl, setRepoUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);

  const totalFiles = repositories.reduce((acc, r) => acc + r.stats.totalFiles, 0);
  const totalLines = repositories.reduce((acc, r) => acc + r.stats.totalLines, 0);
  const totalIssues = repositories.reduce((acc, r) => acc + r.report.issues.length, 0);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseGitHubUrl(repoUrl);
    if (!parsed.valid || !parsed.normalizedUrl) {
      setUrlError(parsed.error ?? 'Enter a valid GitHub repository URL.');
      return;
    }
    setUrlError(null);
    onQuickAnalyze(parsed.normalizedUrl);
  };

  return (
    <div className="space-y-8">
      <SampleDataNotice
        origin={activeRepo.origin}
        contextLabel="Displayed repositories, metrics, and issue counts are sample fixtures. Live repository ingestion activates once connected to the Python FastAPI backend."
        onConfigureBackend={() => onNavigate('settings')}
      />

      {/* Welcome & Quick Action */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-2.5">
          <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-white">
            Codebase intelligence workspace
          </h1>
          <p className="text-[15px] text-[#a1a1aa] leading-relaxed max-w-2xl">
            Inspect repository architecture, trace symbols across modules, review static analysis findings, and prepare grounded Q&A workflows for complex software systems.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-5 bg-[#111114] border border-[#232329] rounded-lg p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="dashboard-quick-analyze"
              className="text-xs font-medium text-[#e4e4e7]"
            >
              Quick analyze GitHub repository
            </label>
            <span className="text-[11px] text-[#71717a]">Requires FastAPI backend</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="dashboard-quick-analyze"
              type="url"
              value={repoUrl}
              onChange={(e) => {
                setRepoUrl(e.target.value);
                if (urlError) setUrlError(null);
              }}
              placeholder="https://github.com/owner/repository"
              aria-invalid={urlError ? 'true' : undefined}
              aria-describedby={urlError ? 'dashboard-url-error' : undefined}
              className="flex-1 min-w-0 bg-[#09090b] border border-[#27272f] focus:border-[#5e6ad2] rounded-md px-3 py-2 text-sm font-mono text-[#f4f4f5] placeholder:text-[#52525b] focus:outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-[#5e6ad2] hover:bg-[#6e7bf2] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Analyze
            </button>
          </div>
          {urlError && (
            <p id="dashboard-url-error" role="alert" className="text-xs text-red-400">
              {urlError}
            </p>
          )}
        </form>
      </section>

      {/* Repository Statistics Strip (4-column full width, single elevation, tabular figures) */}
      <section aria-label="Workspace sample statistics">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#232329] border border-[#232329] rounded-lg overflow-hidden">
          <div className="bg-[#111114] p-4 sm:p-5">
            <p className="text-xs text-[#71717a]">Sample repositories</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
              {repositories.length}
            </p>
            <p className="mt-1 text-xs text-[#71717a]">3 language stacks loaded</p>
          </div>
          <div className="bg-[#111114] p-4 sm:p-5">
            <p className="text-xs text-[#71717a]">Indexed source files</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
              {formatCompactNumber(totalFiles)}
            </p>
            <p className="mt-1 text-xs text-[#71717a]">Sample fixture inventory</p>
          </div>
          <div className="bg-[#111114] p-4 sm:p-5">
            <p className="text-xs text-[#71717a]">Lines of code</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
              {formatCompactNumber(totalLines)}
            </p>
            <p className="mt-1 text-xs text-[#71717a]">Across sample trees</p>
          </div>
          <div className="bg-[#111114] p-4 sm:p-5">
            <p className="text-xs text-[#71717a]">Sample report findings</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
              {totalIssues}
            </p>
            <p className="mt-1 text-xs text-[#71717a]">Static preview entries</p>
          </div>
        </div>
      </section>

      {/* Recently Analyzed Repositories (Sample Dataset) */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">
              Recently analyzed repositories
            </h2>
            <p className="text-xs text-[#71717a] mt-0.5">
              Select a sample repository to explore its structure, code outline, and architectural report.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('analysis')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a5b4fc] hover:text-white transition-colors whitespace-nowrap"
          >
            <span>Open analyzer</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="border border-[#232329] bg-[#111114] rounded-lg overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#232329] text-xs font-medium text-[#71717a]">
                <th className="py-3 px-4">Repository</th>
                <th className="py-3 px-4">Primary language</th>
                <th className="py-3 px-4 text-right">Files</th>
                <th className="py-3 px-4 text-right">Lines</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f1f25] text-sm">
              {repositories.map((repo) => {
                const isSelected = repo.id === activeRepo.id;
                return (
                  <tr
                    key={repo.id}
                    className={`transition-colors ${
                      isSelected ? 'bg-[#17171e]' : 'hover:bg-[#141419]'
                    }`}
                  >
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => onSelectRepoAndNavigate(repo.id, 'analysis')}
                        className="text-left group"
                      >
                        <div className="font-mono text-[13px] font-medium text-white group-hover:text-[#a5b4fc] transition-colors">
                          {repo.fullName}
                        </div>
                        <div className="text-xs text-[#71717a] mt-0.5 line-clamp-1 max-w-md">
                          {repo.description}
                        </div>
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#d4d4d8] whitespace-nowrap">
                      {repo.primaryLanguage}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-[#d4d4d8] tabular-nums whitespace-nowrap">
                      {repo.stats.totalFiles}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-[#d4d4d8] tabular-nums whitespace-nowrap">
                      {formatCompactNumber(repo.stats.totalLines)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#a1a1aa] whitespace-nowrap">
                      {repo.origin === 'sample' ? 'Sample dataset' : 'Live analysis'}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3 text-xs">
                        <button
                          type="button"
                          onClick={() => onSelectRepoAndNavigate(repo.id, 'explorer')}
                          className="text-[#a1a1aa] hover:text-white transition-colors"
                        >
                          Explore
                        </button>
                        <span aria-hidden="true" className="text-[#3f3f46]">·</span>
                        <button
                          type="button"
                          onClick={() => onSelectRepoAndNavigate(repo.id, 'reports')}
                          className="text-[#a5b4fc] hover:text-white transition-colors"
                        >
                          Report
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Active Workspace Workflows */}
      <section className="space-y-3.5">
        <h2 className="text-base font-semibold text-white">
          Continue inspecting {activeRepo.fullName}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('explorer')}
            className="text-left p-5 border border-[#232329] hover:border-[#343440] bg-[#111114] hover:bg-[#141419] rounded-lg transition-colors space-y-2"
          >
            <div className="flex items-center justify-between text-[#a1a1aa]">
              <Code2 className="w-4 h-4 text-[#a5b4fc]" aria-hidden="true" />
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-white">Code Explorer</h3>
            <p className="text-xs text-[#a1a1aa] leading-relaxed">
              Browse directory trees, inspect syntax-highlighted files, and jump to classes or functions.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="text-left p-5 border border-[#232329] hover:border-[#343440] bg-[#111114] hover:bg-[#141419] rounded-lg transition-colors space-y-2"
          >
            <div className="flex items-center justify-between text-[#a1a1aa]">
              <MessageSquareCode className="w-4 h-4 text-[#a5b4fc]" aria-hidden="true" />
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-white">AI Codebase Assistant</h3>
            <p className="text-xs text-[#a1a1aa] leading-relaxed">
              Review sample cited architecture answers and connect the FastAPI backend for live repository Q&A.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-left p-5 border border-[#232329] hover:border-[#343440] bg-[#111114] hover:bg-[#141419] rounded-lg transition-colors space-y-2"
          >
            <div className="flex items-center justify-between text-[#a1a1aa]">
              <ShieldAlert className="w-4 h-4 text-[#a5b4fc]" aria-hidden="true" />
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-white">Analysis Reports</h3>
            <p className="text-xs text-[#a1a1aa] leading-relaxed">
              Review {activeRepo.report.issues.length} sample findings, dependency inventory, and module coupling insights.
            </p>
          </button>
        </div>
      </section>
    </div>
  );
}
