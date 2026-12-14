export type NavigationView =
  | 'dashboard'
  | 'analysis'
  | 'assistant'
  | 'explorer'
  | 'reports'
  | 'settings';

export type DataOrigin = 'sample' | 'live';

export interface LanguageStat {
  name: string;
  percentage: number;
  files: number;
  lines: number;
  color: string;
}

export type SymbolKind =
  | 'function'
  | 'class'
  | 'interface'
  | 'method'
  | 'type'
  | 'const';

export interface CodeSymbol {
  name: string;
  kind: SymbolKind;
  line: number;
  signature: string;
}

export interface FileNode {
  id: string;
  name: string;
  path: string;
  type: 'file' | 'directory';
  language?: string;
  sizeBytes?: number;
  lines?: number;
  content?: string;
  symbols?: CodeSymbol[];
  children?: FileNode[];
}

export interface RepositoryStats {
  totalFiles: number;
  totalDirectories: number;
  totalLines: number;
  avgFileLines: number;
  testFiles: number;
  largestFile: {
    path: string;
    lines: number;
  };
}

export interface CodeCitation {
  filePath: string;
  startLine: number;
  endLine: number;
  symbol?: string;
  excerpt: string;
}

export interface AssistantCodeSnippet {
  language: string;
  title?: string;
  code: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  content: string;
  timestamp: string;
  origin: DataOrigin;
  citations?: CodeCitation[];
  snippets?: AssistantCodeSnippet[];
  errorDetail?: {
    code: string;
    endpoint: string;
    canRetry: boolean;
  };
}

export interface SamplePromptReference {
  id: string;
  question: string;
  answer: string;
  citations: CodeCitation[];
  snippets?: AssistantCodeSnippet[];
}

export type IssueSeverity = 'critical' | 'warning' | 'info';
export type IssueCategory =
  | 'security'
  | 'performance'
  | 'maintainability'
  | 'reliability';

export interface CodeIssue {
  id: string;
  title: string;
  severity: IssueSeverity;
  category: IssueCategory;
  filePath: string;
  line: number;
  ruleId: string;
  description: string;
  recommendation: string;
  snippet: string;
  language: string;
}

export interface DependencyRecord {
  name: string;
  version: string;
  latestVersion: string;
  ecosystem: string;
  license: string;
  scope: 'runtime' | 'dev';
  status: 'current' | 'outdated' | 'advisory';
  note?: string;
}

export interface ArchitectureLayer {
  name: string;
  directory: string;
  responsibility: string;
  fileCount: number;
  outboundDependencies: string[];
}

export interface ArchitectureInsight {
  id: string;
  title: string;
  summary: string;
  impact: 'high' | 'medium' | 'low';
  relatedPaths: string[];
}

export interface AnalysisReport {
  origin: DataOrigin;
  generatedAt: string;
  qualityMetrics: {
    maintainabilityIndex: number;
    avgCyclomaticComplexity: number;
    estimatedTestCoverage: number;
    duplicateBlockPercent: number;
    technicalDebtHours: number;
  };
  issues: CodeIssue[];
  dependencies: DependencyRecord[];
  layers: ArchitectureLayer[];
  insights: ArchitectureInsight[];
}

export interface RepositoryRecord {
  id: string;
  origin: DataOrigin;
  owner: string;
  name: string;
  fullName: string;
  url: string;
  description: string;
  defaultBranch: string;
  commitSha: string;
  license: string;
  analyzedAt: string;
  primaryLanguage: string;
  languages: LanguageStat[];
  stats: RepositoryStats;
  tree: FileNode[];
  defaultFilePath: string;
  sampleConversation: AssistantMessage[];
  sampleReferences: SamplePromptReference[];
  report: AnalysisReport;
}

export interface CodeSelectionTarget {
  filePath: string;
  startLine?: number;
  endLine?: number;
  requestedAt: number;
}

export type AIProvider = 'anthropic' | 'openai' | 'gemini' | 'ollama';

export interface AppSettings {
  preferences: {
    editorFontSize: 12 | 13 | 14;
    tabSize: 2 | 4;
    wordWrap: boolean;
    compactDensity: boolean;
    defaultView: Exclude<NavigationView, 'settings'>;
  };
  aiModel: {
    provider: AIProvider;
    model: string;
    temperature: number;
    maxContextTokens: number;
    requireCitations: boolean;
  };
  api: {
    baseUrl: string;
    apiPrefix: string;
    timeoutMs: number;
    connectionMode: 'sample' | 'backend';
  };
}

export interface BackendHealthResult {
  reachable: boolean;
  statusCode?: number;
  latencyMs?: number;
  version?: string;
  message: string;
  checkedAt: string;
}

export interface ParsedGitHubRepo {
  valid: boolean;
  owner?: string;
  repo?: string;
  normalizedUrl?: string;
  error?: string;
}
