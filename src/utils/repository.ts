import type {
  AppSettings,
  CodeIssue,
  FileNode,
  IssueCategory,
  IssueSeverity,
  ParsedGitHubRepo,
} from '../types/codemind';

const GITHUB_SEGMENT_RE = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,98}[A-Za-z0-9])?$/;

export function parseGitHubUrl(rawInput: string): ParsedGitHubRepo {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Enter a GitHub repository URL (for example, https://github.com/owner/repository).',
    };
  }

  let candidate = trimmed;

  // Support shorthand owner/repo format
  if (!candidate.includes('://') && !candidate.startsWith('github.com/')) {
    const parts = candidate.split('/').filter(Boolean);
    if (parts.length === 2 && !candidate.includes(' ')) {
      candidate = `https://github.com/${parts[0]}/${parts[1]}`;
    } else if (!candidate.startsWith('http://') && !candidate.startsWith('https://')) {
      return {
        valid: false,
        error: 'Provide a full GitHub URL such as https://github.com/owner/repo or owner/repo shorthand.',
      };
    }
  } else if (candidate.startsWith('github.com/')) {
    candidate = `https://${candidate}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return {
      valid: false,
      error: 'The URL format is invalid. Use https://github.com/owner/repository.',
    };
  }

  const host = url.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') {
    return {
      valid: false,
      error: 'Only github.com repositories are currently accepted by the analyzer.',
    };
  }

  const pathParts = url.pathname
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .filter(Boolean);

  if (pathParts.length < 2) {
    return {
      valid: false,
      error: 'Include both the GitHub owner and repository name in the URL.',
    };
  }

  const owner = pathParts[0];
  const repo = pathParts[1].replace(/\.git$/i, '');

  if (!GITHUB_SEGMENT_RE.test(owner) || !GITHUB_SEGMENT_RE.test(repo)) {
    return {
      valid: false,
      error: 'Repository owner or name contains unsupported characters.',
    };
  }

  return {
    valid: true,
    owner,
    repo,
    normalizedUrl: `https://github.com/${owner}/${repo}`,
  };
}

export function flattenFileTree(nodes: FileNode[]): FileNode[] {
  const result: FileNode[] = [];
  const visit = (items: FileNode[]) => {
    for (const item of items) {
      result.push(item);
      if (item.children && item.children.length > 0) {
        visit(item.children);
      }
    }
  };
  visit(nodes);
  return result;
}

export function findFileByPath(nodes: FileNode[], targetPath: string): FileNode | null {
  for (const node of nodes) {
    if (node.type === 'file' && node.path === targetPath) {
      return node;
    }
    if (node.children) {
      const found = findFileByPath(node.children, targetPath);
      if (found) return found;
    }
  }
  return null;
}

export function filterFileTree(nodes: FileNode[], query: string): FileNode[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return nodes;

  const filtered: FileNode[] = [];
  for (const node of nodes) {
    if (node.type === 'file') {
      if (
        node.name.toLowerCase().includes(normalized) ||
        node.path.toLowerCase().includes(normalized)
      ) {
        filtered.push(node);
      }
    } else if (node.children) {
      const matchingChildren = filterFileTree(node.children, normalized);
      if (
        matchingChildren.length > 0 ||
        node.name.toLowerCase().includes(normalized)
      ) {
        filtered.push({
          ...node,
          children: matchingChildren.length > 0 ? matchingChildren : node.children,
        });
      }
    }
  }
  return filtered;
}

export function countTreeNodes(nodes: FileNode[]): {
  files: number;
  directories: number;
  lines: number;
} {
  let files = 0;
  let directories = 0;
  let lines = 0;

  const visit = (items: FileNode[]) => {
    for (const item of items) {
      if (item.type === 'directory') {
        directories += 1;
        if (item.children) visit(item.children);
      } else {
        files += 1;
        lines += item.lines ?? (item.content ? item.content.split('\n').length : 0);
      }
    }
  };

  visit(nodes);
  return { files, directories, lines };
}

export function filterIssues(
  issues: CodeIssue[],
  options: {
    severity?: IssueSeverity | 'all';
    category?: IssueCategory | 'all';
    query?: string;
  }
): CodeIssue[] {
  const severity = options.severity ?? 'all';
  const category = options.category ?? 'all';
  const query = (options.query ?? '').trim().toLowerCase();

  return issues.filter((issue) => {
    if (severity !== 'all' && issue.severity !== severity) return false;
    if (category !== 'all' && issue.category !== category) return false;
    if (!query) return true;

    return (
      issue.title.toLowerCase().includes(query) ||
      issue.filePath.toLowerCase().includes(query) ||
      issue.ruleId.toLowerCase().includes(query) ||
      issue.description.toLowerCase().includes(query)
    );
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function formatCompactNumber(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 10_000) return `${(value / 1_000).toFixed(1)}k`;
  return value.toLocaleString('en-US');
}

export const DEFAULT_SETTINGS: AppSettings = {
  preferences: {
    editorFontSize: 13,
    tabSize: 2,
    wordWrap: false,
    compactDensity: false,
    defaultView: 'dashboard',
  },
  aiModel: {
    provider: 'anthropic',
    model: 'claude-3-7-sonnet',
    temperature: 0.2,
    maxContextTokens: 32000,
    requireCitations: true,
  },
  api: {
    baseUrl: 'http://localhost:8000',
    apiPrefix: '/api/v1',
    timeoutMs: 15000,
    connectionMode: 'sample',
  },
};

export function normalizeSettings(input: Partial<AppSettings> | null | undefined): AppSettings {
  if (!input || typeof input !== 'object') {
    return structuredClone(DEFAULT_SETTINGS);
  }

  const fontSize = input.preferences?.editorFontSize;
  const tabSize = input.preferences?.tabSize;
  const temperature = Number(input.aiModel?.temperature);
  const maxContextTokens = Number(input.aiModel?.maxContextTokens);
  const timeoutMs = Number(input.api?.timeoutMs);

  const validViews = new Set(['dashboard', 'analysis', 'assistant', 'explorer', 'reports']);
  const defaultView =
    input.preferences?.defaultView && validViews.has(input.preferences.defaultView)
      ? input.preferences.defaultView
      : DEFAULT_SETTINGS.preferences.defaultView;

  const validProviders = new Set(['anthropic', 'openai', 'gemini', 'ollama']);
  const provider =
    input.aiModel?.provider && validProviders.has(input.aiModel.provider)
      ? input.aiModel.provider
      : DEFAULT_SETTINGS.aiModel.provider;

  return {
    preferences: {
      editorFontSize: fontSize === 12 || fontSize === 13 || fontSize === 14 ? fontSize : 13,
      tabSize: tabSize === 2 || tabSize === 4 ? tabSize : 2,
      wordWrap: Boolean(input.preferences?.wordWrap),
      compactDensity: Boolean(input.preferences?.compactDensity),
      defaultView,
    },
    aiModel: {
      provider,
      model:
        typeof input.aiModel?.model === 'string' && input.aiModel.model.trim()
          ? input.aiModel.model.trim()
          : DEFAULT_SETTINGS.aiModel.model,
      temperature: Number.isFinite(temperature)
        ? Math.min(1, Math.max(0, Math.round(temperature * 10) / 10))
        : DEFAULT_SETTINGS.aiModel.temperature,
      maxContextTokens: Number.isFinite(maxContextTokens)
        ? Math.min(128000, Math.max(4000, Math.round(maxContextTokens)))
        : DEFAULT_SETTINGS.aiModel.maxContextTokens,
      requireCitations:
        typeof input.aiModel?.requireCitations === 'boolean'
          ? input.aiModel.requireCitations
          : DEFAULT_SETTINGS.aiModel.requireCitations,
    },
    api: {
      baseUrl:
        typeof input.api?.baseUrl === 'string' && input.api.baseUrl.trim()
          ? input.api.baseUrl.trim().replace(/\/+$/, '')
          : DEFAULT_SETTINGS.api.baseUrl,
      apiPrefix:
        typeof input.api?.apiPrefix === 'string' && input.api.apiPrefix.trim()
          ? `/${input.api.apiPrefix.trim().replace(/^\/+|\/+$/g, '')}`
          : DEFAULT_SETTINGS.api.apiPrefix,
      timeoutMs: Number.isFinite(timeoutMs)
        ? Math.min(120000, Math.max(1000, Math.round(timeoutMs)))
        : DEFAULT_SETTINGS.api.timeoutMs,
      connectionMode: input.api?.connectionMode === 'backend' ? 'backend' : 'sample',
    },
  };
}
