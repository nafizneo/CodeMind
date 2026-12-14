import { useEffect, useState, type FormEvent } from 'react';
import { ChevronRight, FileCode2, Folder, GitBranch, Scale } from 'lucide-react';
import type {
  AppSettings,
  FileNode,
  NavigationView,
  RepositoryRecord,
} from '../../types/codemind';
import { codeMindApi, CodeMindApiError } from '../../services/apiClient';
import { formatCompactNumber, parseGitHubUrl } from '../../utils/repository';
import { ErrorNotice, LoadingRowsSkeleton, SampleDataNotice } from '../ui/StateViews';

interface RepositoryAnalysisViewProps {
  repositories: RepositoryRecord[];
  activeRepo: RepositoryRecord;
  pendingAnalyzeUrl: string | null;
  onClearPendingUrl: () => void;
  onSelectRepo: (repoId: string) => void;
  onAddLiveRepo: (repo: RepositoryRecord) => void;
  onOpenFileInExplorer: (filePath: string) => void;
  onNavigate: (view: NavigationView) => void;
  settings: AppSettings;
}

export function RepositoryAnalysisView({
  repositories,
  activeRepo,
  pendingAnalyzeUrl,
  onClearPendingUrl,
  onSelectRepo,
  onAddLiveRepo,
  onOpenFileInExplorer,
  onNavigate,
  settings,
}: RepositoryAnalysisViewProps) {
  const [urlInput, setUrlInput] = useState(activeRepo.url);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [apiError, setApiError] = useState<{
    title: string;
    message: string;
    endpoint?: string;
  } | null>(null);

  const runAnalysis = async (rawUrl: string) => {
    const parsed = parseGitHubUrl(rawUrl);
    if (!parsed.valid || !parsed.normalizedUrl) {
      setValidationError(parsed.error ?? 'Enter a valid GitHub repository URL.');
      return;
    }

    setValidationError(null);
    setApiError(null);
    setIsAnalyzing(true);

    try {
      const result = await codeMindApi.analyzeRepository(
        { repositoryUrl: parsed.normalizedUrl },
        settings
      );
      onAddLiveRepo(result);
    } catch (err) {
      if (err instanceof CodeMindApiError) {
        setApiError({
          title:
            err.code === 'BACKEND_NOT_CONNECTED'
              ? 'Live repository analysis requires FastAPI backend'
              : 'Repository analysis request failed',
          message: err.message,
          endpoint: err.endpoint,
        });
      } else {
        setApiError({
          title: 'Unexpected analysis error',
          message: 'Unable to complete the repository analysis request.',
        });
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  useEffect(() => {
    if (pendingAnalyzeUrl) {
      setUrlInput(pendingAnalyzeUrl);
      onClearPendingUrl();
      void runAnalysis(pendingAnalyzeUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAnalyzeUrl]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runAnalysis(urlInput);
  };

  const renderStructureNodes = (nodes: FileNode[], depth = 0) =>
    nodes.map((node) => (
      <div key={node.id}>
        {node.type === 'directory' ? (
          <>
            <div
              style={{ paddingLeft: `${depth * 18 + 14}px` }}
              className="flex items-center justify-between py-2 pr-4 text-xs text-[#d4d4d8]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Folder className="w-3.5 h-3.5 text-[#71717a] shrink-0" aria-hidden="true" />
                <span className="font-mono font-medium truncate">{node.name}/</span>
              </div>
              <span className="text-[#71717a] font-mono tabular-nums shrink-0">
                {node.children?.length ?? 0}{' '}
                {(node.children?.length ?? 0) === 1 ? 'item' : 'items'}
              </span>
            </div>
            {node.children && renderStructureNodes(node.children, depth + 1)}
          </>
        ) : (
          <button
            type="button"
            onClick={() => onOpenFileInExplorer(node.path)}
            style={{ paddingLeft: `${depth * 18 + 14}px` }}
            className="w-full flex items-center justify-between py-2 pr-4 text-xs text-[#a1a1aa] hover:text-white hover:bg-[#16161c] transition-colors text-left"
          >
            <span className="flex items-center gap-2 min-w-0">
              <FileCode2 className="w-3.5 h-3.5 text-[#71717a] shrink-0" aria-hidden="true" />
              <span className="font-mono truncate">{node.name}</span>
            </span>
            <span className="flex items-center gap-3 shrink-0 font-mono text-[11px] text-[#71717a] tabular-nums">
              <span>{node.language ?? 'text'}</span>
              <span>{node.lines ?? 0} lines</span>
              <ChevronRight className="w-3.5 h-3.5 text-[#52525b]" aria-hidden="true" />
            </span>
          </button>
        )}
      </div>
    ));

  return (
    <div className="space-y-7">
      <SampleDataNotice
        origin={activeRepo.origin}
        contextLabel="Viewing a sample repository snapshot. Submitting a GitHub URL calls POST /api/v1/repositories/analyze when the FastAPI backend is enabled."
        onConfigureBackend={() => onNavigate('settings')}
      />

      {/* GitHub Repository Analyzer Form */}
      <section className="border border-[#232329] bg-[#111114] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="text-lg font-semibold text-white">Analyze a GitHub repository</h1>
            <p className="text-xs text-[#a1a1aa] mt-0.5">
              Enter any public or authorized GitHub URL to submit an indexing request to your CodeMind FastAPI service.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#71717a]">
            <span>Sample fixtures:</span>
            {repositories.map((repo) => (
              <button
                key={repo.id}
                type="button"
                onClick={() => {
                  onSelectRepo(repo.id);
                  setUrlInput(repo.url);
                  setApiError(null);
                  setValidationError(null);
                }}
                className={`px-2 py-1 rounded text-xs font-mono transition-colors ${
                  repo.id === activeRepo.id
                    ? 'bg-[#1f1f28] text-white'
                    : 'text-[#a1a1aa] hover:text-white hover:bg-[#17171d]'
                }`}
              >
                {repo.name}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-2.5">
          <label htmlFor="analyze-repo-url" className="sr-only">
            GitHub repository URL
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="analyze-repo-url"
              type="url"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="https://github.com/owner/repository"
              aria-invalid={validationError ? 'true' : undefined}
              className="flex-1 bg-[#09090b] border border-[#27272f] focus:border-[#5e6ad2] rounded-md px-3.5 py-2.5 text-sm font-mono text-[#f4f4f5] placeholder:text-[#52525b] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isAnalyzing}
              className="px-5 py-2.5 text-xs font-medium text-white bg-[#5e6ad2] hover:bg-[#6e7bf2] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {isAnalyzing ? 'Connecting to backend...' : 'Analyze Repository'}
            </button>
          </div>
          {validationError && (
            <p role="alert" className="text-xs text-red-400">
              {validationError}
            </p>
          )}
        </form>

        {isAnalyzing && <LoadingRowsSkeleton rows={2} />}

        {apiError && !isAnalyzing && (
          <ErrorNotice
            title={apiError.title}
            message={apiError.message}
            endpoint={apiError.endpoint}
            onRetry={() => void runAnalysis(urlInput)}
            onConfigureBackend={() => onNavigate('settings')}
            onDismiss={() => setApiError(null)}
          />
        )}
      </section>

      {/* Repository Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 border border-[#232329] bg-[#111114] rounded-lg p-5 space-y-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#71717a]">
              <span>{activeRepo.origin === 'sample' ? 'Sample overview' : 'Analyzed repository'}</span>
              <span aria-hidden="true">·</span>
              <span>{activeRepo.analyzedAt}</span>
            </div>
            <h2 className="text-xl font-semibold font-mono text-white">
              {activeRepo.fullName}
            </h2>
            <p className="text-sm text-[#a1a1aa] leading-relaxed">
              {activeRepo.description}
            </p>
          </div>

          <div className="pt-3 border-t border-[#1f1f25] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#a1a1aa]">
            <span className="inline-flex items-center gap-1.5 font-mono">
              <GitBranch className="w-3.5 h-3.5 text-[#71717a]" aria-hidden="true" />
              {activeRepo.defaultBranch} ({activeRepo.commitSha})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5 text-[#71717a]" aria-hidden="true" />
              {activeRepo.license} License
            </span>
            <span className="font-mono text-[#71717a] truncate">{activeRepo.url}</span>
          </div>
        </div>

        {/* File & Directory Statistics */}
        <div className="lg:col-span-5 border border-[#232329] bg-[#111114] rounded-lg p-5 flex flex-col justify-between space-y-4">
          <h2 className="text-sm font-semibold text-white">File and directory statistics</h2>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs text-[#71717a]">Total files</dt>
              <dd className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                {activeRepo.stats.totalFiles}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#71717a]">Directories</dt>
              <dd className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                {activeRepo.stats.totalDirectories}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#71717a]">Lines of code</dt>
              <dd className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                {formatCompactNumber(activeRepo.stats.totalLines)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#71717a]">Avg lines / file</dt>
              <dd className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                {activeRepo.stats.avgFileLines}
              </dd>
            </div>
          </dl>
          <div className="pt-3 border-t border-[#1f1f25] flex items-center justify-between gap-2 text-xs">
            <span className="text-[#71717a]">Largest indexed file</span>
            <button
              type="button"
              onClick={() => onOpenFileInExplorer(activeRepo.stats.largestFile.path)}
              className="font-mono text-[#a5b4fc] hover:text-white truncate"
            >
              {activeRepo.stats.largestFile.path} ({activeRepo.stats.largestFile.lines} lines)
            </button>
          </div>
        </div>
      </section>

      {/* Detected Programming Languages */}
      <section className="border border-[#232329] bg-[#111114] rounded-lg p-5 space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-sm font-semibold text-white">Detected programming languages</h2>
          <span className="text-xs text-[#71717a]">
            {activeRepo.languages.length} languages in sample snapshot
          </span>
        </div>

        {/* Clean stacked proportion bar */}
        <div
          className="h-2 w-full rounded-full overflow-hidden bg-[#1a1a20] flex"
          role="img"
          aria-label="Language distribution bar"
        >
          {activeRepo.languages.map((lang) => (
            <div
              key={lang.name}
              style={{
                width: `${lang.percentage}%`,
                backgroundColor: lang.color,
              }}
              title={`${lang.name}: ${lang.percentage}%`}
            />
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
          {activeRepo.languages.map((lang) => (
            <div
              key={lang.name}
              className="flex items-center justify-between gap-3 py-2 border-t border-[#1f1f25]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: lang.color }}
                />
                <span className="text-sm text-[#e4e4e7] truncate">{lang.name}</span>
              </div>
              <div className="text-right font-mono text-xs tabular-nums shrink-0">
                <div className="text-white">{lang.percentage.toFixed(1)}%</div>
                <div className="text-[#71717a]">{lang.files} files</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Repository Structure Explorer */}
      <section className="border border-[#232329] bg-[#111114] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#232329] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-white">Repository structure explorer</h2>
            <p className="text-xs text-[#71717a] mt-0.5">
              Click any source file to inspect syntax-highlighted code and symbols in Code Explorer.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('explorer')}
            className="text-xs font-medium text-[#a5b4fc] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Full Code Explorer
          </button>
        </div>
        <div className="divide-y divide-[#1a1a20]">{renderStructureNodes(activeRepo.tree)}</div>
      </section>
    </div>
  );
}
