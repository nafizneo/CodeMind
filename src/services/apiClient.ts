import type {
  AppSettings,
  AssistantMessage,
  BackendHealthResult,
  RepositoryRecord,
} from '../types/codemind';

/**
 * Typed FastAPI client contract for CodeMind.
 *
 * Security model:
 * - No LLM provider API keys or GitHub personal access tokens are ever stored or sent from the browser.
 * - Credentials reside strictly on the Python FastAPI server via environment variables.
 * - When connectionMode is "sample", live analysis/query endpoints explicitly report that the backend
 *   is not connected instead of fabricating fake analysis results.
 */

export class CodeMindApiError extends Error {
  readonly code: string;
  readonly endpoint: string;
  readonly status?: number;

  constructor(message: string, code: string, endpoint: string, status?: number) {
    super(message);
    this.name = 'CodeMindApiError';
    this.code = code;
    this.endpoint = endpoint;
    this.status = status;
  }
}

function buildUrl(settings: AppSettings, path: string): string {
  const base = settings.api.baseUrl.replace(/\/+$/, '');
  const prefix = settings.api.apiPrefix.replace(/\/+$/, '');
  if (path === '/health') {
    return `${base}/health`;
  }
  return `${base}${prefix}${path.startsWith('/') ? path : `/${path}`}`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export interface AnalyzeRepositoryRequest {
  repositoryUrl: string;
  branch?: string;
}

export interface AssistantQueryRequest {
  repositoryId: string;
  question: string;
  activeFilePath?: string;
  modelConfig: AppSettings['aiModel'];
}

export const codeMindApi = {
  async checkHealth(settings: AppSettings): Promise<BackendHealthResult> {
    const endpoint = buildUrl(settings, '/health');
    const started = performance.now();
    const checkedAt = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    try {
      const response = await fetchWithTimeout(
        endpoint,
        { method: 'GET', headers: { Accept: 'application/json' } },
        Math.min(settings.api.timeoutMs, 5000)
      );
      const latencyMs = Math.round(performance.now() - started);

      if (!response.ok) {
        return {
          reachable: false,
          statusCode: response.status,
          latencyMs,
          checkedAt,
          message: `Backend responded with HTTP ${response.status} at ${endpoint}.`,
        };
      }

      let version: string | undefined;
      try {
        const data = (await response.json()) as { version?: string };
        version = data.version;
      } catch {
        // Plain-text health endpoint is also acceptable
      }

      return {
        reachable: true,
        statusCode: response.status,
        latencyMs,
        version,
        checkedAt,
        message: `Connected to FastAPI backend at ${endpoint} (${latencyMs} ms).`,
      };
    } catch (err) {
      const reason =
        err instanceof DOMException && err.name === 'AbortError'
          ? 'Request timed out'
          : 'Connection refused or CORS blocked';

      return {
        reachable: false,
        checkedAt,
        message: `${reason} while contacting ${endpoint}. Start the Python FastAPI server or switch to Sample Dataset mode.`,
      };
    }
  },

  async analyzeRepository(
    request: AnalyzeRepositoryRequest,
    settings: AppSettings
  ): Promise<RepositoryRecord> {
    const endpoint = buildUrl(settings, '/repositories/analyze');

    if (settings.api.connectionMode === 'sample') {
      // Short deterministic pause so loading UI renders smoothly before presenting the honest notice
      await new Promise((resolve) => setTimeout(resolve, 350));
      throw new CodeMindApiError(
        'Live GitHub repository cloning, AST indexing, and language detection are not active in Sample Dataset mode. Connect the Python FastAPI backend in Settings to run real analysis.',
        'BACKEND_NOT_CONNECTED',
        endpoint
      );
    }

    try {
      const response = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            repository_url: request.repositoryUrl,
            branch: request.branch,
          }),
        },
        settings.api.timeoutMs
      );

      if (!response.ok) {
        throw new CodeMindApiError(
          `FastAPI backend returned HTTP ${response.status} while analyzing ${request.repositoryUrl}.`,
          'BACKEND_HTTP_ERROR',
          endpoint,
          response.status
        );
      }

      return (await response.json()) as RepositoryRecord;
    } catch (err) {
      if (err instanceof CodeMindApiError) throw err;
      throw new CodeMindApiError(
        `Unable to reach the CodeMind FastAPI backend at ${endpoint}. Verify the server is running and CORS is enabled.`,
        'BACKEND_UNREACHABLE',
        endpoint
      );
    }
  },

  async queryAssistant(
    request: AssistantQueryRequest,
    settings: AppSettings
  ): Promise<AssistantMessage> {
    const endpoint = buildUrl(settings, '/assistant/query');

    if (settings.api.connectionMode === 'sample') {
      await new Promise((resolve) => setTimeout(resolve, 350));
      throw new CodeMindApiError(
        'Live AI codebase Q&A requires the CodeMind FastAPI backend with vector indexing and server-side model credentials. Switch to Live Backend mode once the server is running, or inspect a pre-recorded Sample Reference below.',
        'BACKEND_NOT_CONNECTED',
        endpoint
      );
    }

    try {
      const response = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            repository_id: request.repositoryId,
            question: request.question,
            active_file_path: request.activeFilePath,
            model_config: request.modelConfig,
          }),
        },
        settings.api.timeoutMs
      );

      if (!response.ok) {
        throw new CodeMindApiError(
          `FastAPI assistant endpoint returned HTTP ${response.status}.`,
          'BACKEND_HTTP_ERROR',
          endpoint,
          response.status
        );
      }

      return (await response.json()) as AssistantMessage;
    } catch (err) {
      if (err instanceof CodeMindApiError) throw err;
      throw new CodeMindApiError(
        `Could not connect to ${endpoint}. Ensure the Python FastAPI service is running and reachable from this browser.`,
        'BACKEND_UNREACHABLE',
        endpoint
      );
    }
  },
};
