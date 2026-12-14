import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Info,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type {
  AppSettings,
  CodeIssue,
  IssueCategory,
  IssueSeverity,
  NavigationView,
  RepositoryRecord,
} from '../../types/codemind';
import { filterIssues } from '../../utils/repository';
import { CodeBlock } from '../ui/CodeBlock';
import { EmptyState, SampleDataNotice } from '../ui/StateViews';

interface AnalysisReportsViewProps {
  activeRepo: RepositoryRecord;
  settings: AppSettings;
  onInspectIssueInExplorer: (filePath: string, line: number) => void;
  onNavigate: (view: NavigationView) => void;
}

const SEVERITY_META: Record<
  IssueSeverity,
  { label: string; textClass: string; icon: typeof ShieldAlert }
> = {
  critical: { label: 'Critical', textClass: 'text-red-400', icon: ShieldAlert },
  warning: { label: 'Warning', textClass: 'text-amber-400', icon: AlertTriangle },
  info: { label: 'Info', textClass: 'text-sky-400', icon: Info },
};

const DEPENDENCY_STATUS_CLASS = {
  current: 'text-emerald-400',
  outdated: 'text-amber-400',
  advisory: 'text-red-400',
} as const;

const DEPENDENCY_STATUS_LABEL = {
  current: 'Up to date',
  outdated: 'Update available',
  advisory: 'Advisory review',
} as const;

export function AnalysisReportsView({
  activeRepo,
  settings,
  onInspectIssueInExplorer,
  onNavigate,
}: AnalysisReportsViewProps) {
  const [severityFilter, setSeverityFilter] = useState<IssueSeverity | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<IssueCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIssueId, setExpandedIssueId] = useState<string | null>(
    activeRepo.report.issues[0]?.id ?? null
  );

  useEffect(() => {
    setSeverityFilter('all');
    setCategoryFilter('all');
    setSearchQuery('');
    setExpandedIssueId(activeRepo.report.issues[0]?.id ?? null);
  }, [activeRepo.id, activeRepo.report.issues]);

  const { report } = activeRepo;

  const filteredIssues = useMemo(
    () =>
      filterIssues(report.issues, {
        severity: severityFilter,
        category: categoryFilter,
        query: searchQuery,
      }),
    [report.issues, severityFilter, categoryFilter, searchQuery]
  );

  const severityCounts = useMemo(() => {
    const counts = { all: report.issues.length, critical: 0, warning: 0, info: 0 };
    for (const issue of report.issues) {
      counts[issue.severity] += 1;
    }
    return counts;
  }, [report.issues]);

  const toggleIssue = (issue: CodeIssue) => {
    setExpandedIssueId((prev) => (prev === issue.id ? null : issue.id));
  };

  return (
    <div className="space-y-8">
      <SampleDataNotice
        origin={report.origin}
        contextLabel="Code quality figures, issue reports, and dependency advisories below are static sample fixtures. Real static analysis runs once the FastAPI backend is connected."
        onConfigureBackend={() => onNavigate('settings')}
      />

      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-white">Analysis Reports</h1>
          <p className="text-xs text-[#a1a1aa] mt-0.5">
            Sample quality audit, findings, dependencies, and architecture notes for{' '}
            <span className="font-mono text-[#d4d4d8]">{activeRepo.fullName}</span>.
          </p>
        </div>
        <span className="text-xs text-[#71717a]">{report.generatedAt}</span>
      </div>

      {/* Code Quality Overview */}
      <section aria-label="Code quality overview" className="space-y-3">
        <h2 className="text-sm font-semibold text-white">Code quality overview (sample metrics)</h2>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-px bg-[#232329] border border-[#232329] rounded-lg overflow-hidden">
          <div className="bg-[#111114] p-4">
            <p className="text-xs text-[#71717a]">Maintainability index</p>
            <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums">
              {report.qualityMetrics.maintainabilityIndex} / 100
            </p>
          </div>
          <div className="bg-[#111114] p-4">
            <p className="text-xs text-[#71717a]">Avg complexity</p>
            <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums">
              {report.qualityMetrics.avgCyclomaticComplexity.toFixed(1)}
            </p>
          </div>
          <div className="bg-[#111114] p-4">
            <p className="text-xs text-[#71717a]">Est. test coverage</p>
            <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums">
              {report.qualityMetrics.estimatedTestCoverage}%
            </p>
          </div>
          <div className="bg-[#111114] p-4">
            <p className="text-xs text-[#71717a]">Duplicate blocks</p>
            <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums">
              {report.qualityMetrics.duplicateBlockPercent.toFixed(1)}%
            </p>
          </div>
          <div className="bg-[#111114] p-4 col-span-2 lg:col-span-1">
            <p className="text-xs text-[#71717a]">Est. remediation</p>
            <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums">
              {report.qualityMetrics.technicalDebtHours}h
            </p>
          </div>
        </div>
      </section>

      {/* Potential Issue Reports */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-white">Potential issue reports</h2>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Segmented severity filter */}
            <div
              role="group"
              aria-label="Filter issues by severity"
              className="inline-flex items-center p-0.5 bg-[#111114] border border-[#232329] rounded-md"
            >
              {(['all', 'critical', 'warning', 'info'] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(sev)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap capitalize ${
                    severityFilter === sev
                      ? 'bg-[#22222c] text-white'
                      : 'text-[#a1a1aa] hover:text-white'
                  }`}
                >
                  {sev} ({severityCounts[sev]})
                </button>
              ))}
            </div>

            <label htmlFor="report-category-filter" className="sr-only">
              Filter by category
            </label>
            <select
              id="report-category-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as IssueCategory | 'all')}
              className="bg-[#111114] border border-[#232329] rounded-md px-2.5 py-1.5 text-xs text-[#e4e4e7] focus:border-[#5e6ad2] focus:outline-none"
            >
              <option value="all">All categories</option>
              <option value="security">Security</option>
              <option value="performance">Performance</option>
              <option value="reliability">Reliability</option>
              <option value="maintainability">Maintainability</option>
            </select>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[#71717a] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search issue reports"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search rule or path..."
                className="bg-[#111114] border border-[#232329] focus:border-[#5e6ad2] rounded-md pl-8 pr-3 py-1.5 text-xs text-[#f4f4f5] placeholder:text-[#52525b] focus:outline-none w-48"
              />
            </div>
          </div>
        </div>

        {filteredIssues.length === 0 ? (
          <EmptyState
            title="No matching issue reports"
            description="No sample findings match the current severity, category, or search filter."
            actionLabel="Reset filters"
            onAction={() => {
              setSeverityFilter('all');
              setCategoryFilter('all');
              setSearchQuery('');
            }}
          />
        ) : (
          <div className="border border-[#232329] bg-[#111114] rounded-lg divide-y divide-[#1f1f25]">
            {filteredIssues.map((issue) => {
              const meta = SEVERITY_META[issue.severity];
              const SevIcon = meta.icon;
              const isExpanded = expandedIssueId === issue.id;

              return (
                <div key={issue.id} className="transition-colors">
                  <button
                    type="button"
                    onClick={() => toggleIssue(issue)}
                    aria-expanded={isExpanded}
                    className="w-full px-4 py-3.5 flex items-start justify-between gap-4 text-left hover:bg-[#15151b] transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-[#71717a] mt-0.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[#71717a] mt-0.5 shrink-0" aria-hidden="true" />
                      )}
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className={`inline-flex items-center gap-1 font-medium ${meta.textClass}`}>
                            <SevIcon className="w-3.5 h-3.5" aria-hidden="true" />
                            {meta.label}
                          </span>
                          <span aria-hidden="true" className="text-[#52525b]">·</span>
                          <span className="capitalize text-[#a1a1aa]">{issue.category}</span>
                          <span aria-hidden="true" className="text-[#52525b]">·</span>
                          <span className="font-mono text-[#71717a]">{issue.ruleId}</span>
                        </div>
                        <p className="text-sm font-medium text-white">{issue.title}</p>
                        <p className="font-mono text-xs text-[#71717a]">
                          {issue.filePath}:{issue.line}
                        </p>
                      </div>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-4 pl-11 space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
                        <div className="space-y-1">
                          <h3 className="font-medium text-[#e4e4e7]">Finding details</h3>
                          <p className="text-[#a1a1aa]">{issue.description}</p>
                        </div>
                        <div className="space-y-1">
                          <h3 className="font-medium text-[#e4e4e7]">Recommended remediation</h3>
                          <p className="text-[#a1a1aa]">{issue.recommendation}</p>
                        </div>
                      </div>

                      <CodeBlock
                        code={issue.snippet}
                        language={issue.language}
                        title={`Suggested pattern for ${issue.filePath}`}
                        showLineNumbers={false}
                        fontSize={settings.preferences.editorFontSize}
                        wordWrap={settings.preferences.wordWrap}
                      />

                      <div>
                        <button
                          type="button"
                          onClick={() => onInspectIssueInExplorer(issue.filePath, issue.line)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a5b4fc] hover:text-white transition-colors"
                        >
                          <span>Inspect in Code Explorer ({issue.filePath}:{issue.line})</span>
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Dependency Information */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-white">Dependency inventory</h2>
        <div className="border border-[#232329] bg-[#111114] rounded-lg overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#232329] text-xs font-medium text-[#71717a]">
                <th className="py-3 px-4">Package</th>
                <th className="py-3 px-4">Installed</th>
                <th className="py-3 px-4">Latest</th>
                <th className="py-3 px-4">Scope</th>
                <th className="py-3 px-4">License</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f1f25] text-xs">
              {report.dependencies.map((dep) => (
                <tr key={dep.name} className="hover:bg-[#15151b]">
                  <td className="py-3 px-4">
                    <div className="font-mono text-[#f4f4f5]">{dep.name}</div>
                    {dep.note && <div className="text-[#71717a] mt-0.5">{dep.note}</div>}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#d4d4d8]">
                    {dep.version}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#a1a1aa]">
                    {dep.latestVersion}
                  </td>
                  <td className="py-3 px-4 text-[#a1a1aa] capitalize">{dep.scope}</td>
                  <td className="py-3 px-4 font-mono text-[#a1a1aa]">{dep.license}</td>
                  <td className={`py-3 px-4 font-medium ${DEPENDENCY_STATUS_CLASS[dep.status]}`}>
                    {DEPENDENCY_STATUS_LABEL[dep.status]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Architecture Insights */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 space-y-3">
          <h2 className="text-sm font-semibold text-white">Module layer map</h2>
          <div className="border border-[#232329] bg-[#111114] rounded-lg divide-y divide-[#1f1f25]">
            {report.layers.map((layer) => (
              <div key={layer.name} className="p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-medium text-white">{layer.name}</h3>
                  <span className="font-mono text-xs text-[#71717a] tabular-nums">
                    {layer.directory} · {layer.fileCount} files
                  </span>
                </div>
                <p className="text-xs text-[#a1a1aa] leading-relaxed">{layer.responsibility}</p>
                <p className="text-[11px] font-mono text-[#71717a]">
                  Depends on:{' '}
                  {layer.outboundDependencies.length > 0
                    ? layer.outboundDependencies.join(', ')
                    : 'None (leaf module)'}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-3">
          <h2 className="text-sm font-semibold text-white">Architecture insights</h2>
          <div className="border border-[#232329] bg-[#111114] rounded-lg divide-y divide-[#1f1f25]">
            {report.insights.map((insight) => (
              <div key={insight.id} className="p-4 space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-medium text-white">{insight.title}</h3>
                  <span className="text-xs text-[#a1a1aa] capitalize shrink-0">
                    {insight.impact} impact
                  </span>
                </div>
                <p className="text-xs text-[#a1a1aa] leading-relaxed">{insight.summary}</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
                  {insight.relatedPaths.map((filePath) => (
                    <button
                      key={filePath}
                      type="button"
                      onClick={() => onInspectIssueInExplorer(filePath, 1)}
                      className="font-mono text-xs text-[#a5b4fc] hover:text-white transition-colors"
                    >
                      {filePath}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
