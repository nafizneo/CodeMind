import { useState, type FormEvent } from 'react';
import { Check, Lock, RefreshCw, RotateCcw, Server } from 'lucide-react';
import type {
  AIProvider,
  AppSettings,
  BackendHealthResult,
  NavigationView,
} from '../../types/codemind';
import { codeMindApi } from '../../services/apiClient';

interface SettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
  onResetSettings: () => void;
}

const PROVIDER_MODELS: Record<AIProvider, string[]> = {
  anthropic: ['claude-3-7-sonnet', 'claude-3-5-haiku'],
  openai: ['gpt-4.1', 'o3-mini'],
  gemini: ['gemini-2.5-pro', 'gemini-2.5-flash'],
  ollama: ['qwen2.5-coder:32b', 'deepseek-coder-v2'],
};

export function SettingsView({
  settings,
  onSaveSettings,
  onResetSettings,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [testingHealth, setTestingHealth] = useState(false);
  const [healthResult, setHealthResult] = useState<BackendHealthResult | null>(null);

  const handleProviderChange = (provider: AIProvider) => {
    const models = PROVIDER_MODELS[provider];
    setDraft((prev) => ({
      ...prev,
      aiModel: {
        ...prev.aiModel,
        provider,
        model: models[0],
      },
    }));
    setSavedNotice(false);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSaveSettings(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const handleReset = () => {
    onResetSettings();
    setHealthResult(null);
    setSavedNotice(false);
  };

  const handleTestHealth = async () => {
    setTestingHealth(true);
    setHealthResult(null);
    const result = await codeMindApi.checkHealth(draft);
    setHealthResult(result);
    setTestingHealth(false);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-white">Settings</h1>
          <p className="text-xs text-[#a1a1aa] mt-0.5">
            Configure editor preferences, FastAPI model parameters, and backend API connectivity.
          </p>
        </div>
        {savedNotice && (
          <span
            role="status"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            Settings saved locally
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: User Preferences */}
        <section className="border border-[#232329] bg-[#111114] rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-white">User preferences</h2>
            <p className="text-xs text-[#71717a] mt-0.5">
              Applied immediately to the Code Explorer and workspace layout, stored in local browser preferences.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="pref-font-size" className="block text-xs font-medium text-[#d4d4d8]">
                Code editor font size
              </label>
              <select
                id="pref-font-size"
                value={draft.preferences.editorFontSize}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    preferences: {
                      ...prev.preferences,
                      editorFontSize: Number(e.target.value) as 12 | 13 | 14,
                    },
                  }))
                }
                className="w-full bg-[#09090b] border border-[#27272f] focus:border-[#5e6ad2] rounded-md px-3 py-2 text-xs font-mono text-[#f4f4f5] focus:outline-none"
              >
                <option value={12}>12 px (Compact)</option>
                <option value={13}>13 px (Default)</option>
                <option value={14}>14 px (Comfortable)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pref-tab-size" className="block text-xs font-medium text-[#d4d4d8]">
                Tab width
              </label>
              <select
                id="pref-tab-size"
                value={draft.preferences.tabSize}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    preferences: {
                      ...prev.preferences,
                      tabSize: Number(e.target.value) as 2 | 4,
                    },
                  }))
                }
                className="w-full bg-[#09090b] border border-[#27272f] focus:border-[#5e6ad2] rounded-md px-3 py-2 text-xs font-mono text-[#f4f4f5] focus:outline-none"
              >
                <option value={2}>2 spaces</option>
                <option value={4}>4 spaces</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pref-default-view" className="block text-xs font-medium text-[#d4d4d8]">
                Default landing view
              </label>
              <select
                id="pref-default-view"
                value={draft.preferences.defaultView}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    preferences: {
                      ...prev.preferences,
                      defaultView: e.target.value as Exclude<NavigationView, 'settings'>,
                    },
                  }))
                }
                className="w-full bg-[#09090b] border border-[#27272f] focus:border-[#5e6ad2] rounded-md px-3 py-2 text-xs text-[#f4f4f5] focus:outline-none"
              >
                <option value="dashboard">Dashboard</option>
                <option value="analysis">Repository Analysis</option>
                <option value="assistant">AI Codebase Assistant</option>
                <option value="explorer">Code Explorer</option>
                <option value="reports">Analysis Reports</option>
              </select>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap gap-6 text-xs text-[#d4d4d8]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.preferences.wordWrap}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    preferences: { ...prev.preferences, wordWrap: e.target.checked },
                  }))
                }
                className="rounded border-[#343440] bg-[#09090b] text-[#5e6ad2]"
              />
              <span>Wrap long lines in Code Explorer</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.preferences.compactDensity}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    preferences: { ...prev.preferences, compactDensity: e.target.checked },
                  }))
                }
                className="rounded border-[#343440] bg-[#09090b] text-[#5e6ad2]"
              />
              <span>Compact vertical page padding</span>
            </label>
          </div>
        </section>

        {/* Section 2: AI Model Configuration */}
        <section className="border border-[#232329] bg-[#111114] rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-white">AI model configuration</h2>
            <p className="text-xs text-[#71717a] mt-0.5">
              Sent as request parameters to the Python FastAPI backend when executing codebase queries.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="model-provider" className="block text-xs font-medium text-[#d4d4d8]">
                Provider
              </label>
              <select
                id="model-provider"
                value={draft.aiModel.provider}
                onChange={(e) => handleProviderChange(e.target.value as AIProvider)}
                className="w-full bg-[#09090b] border border-[#27272f] focus:border-[#5e6ad2] rounded-md px-3 py-2 text-xs text-[#f4f4f5] focus:outline-none"
              >
                <option value="anthropic">Anthropic</option>
                <option value="openai">OpenAI</option>
                <option value="gemini">Google Gemini</option>
                <option value="ollama">Local Ollama</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="model-name" className="block text-xs font-medium text-[#d4d4d8]">
                Model identifier
              </label>
              <select
                id="model-name"
                value={draft.aiModel.model}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    aiModel: { ...prev.aiModel, model: e.target.value },
                  }))
                }
                className="w-full bg-[#09090b] border border-[#27272f] focus:border-[#5e6ad2] rounded-md px-3 py-2 text-xs font-mono text-[#f4f4f5] focus:outline-none"
              >
                {PROVIDER_MODELS[draft.aiModel.provider].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="model-temp" className="font-medium text-[#d4d4d8]">
                  Temperature
                </label>
                <span className="font-mono text-[#a1a1aa] tabular-nums">
                  {draft.aiModel.temperature.toFixed(1)}
                </span>
              </div>
              <input
                id="model-temp"
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={draft.aiModel.temperature}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    aiModel: { ...prev.aiModel, temperature: Number(e.target.value) },
                  }))
                }
                className="w-full accent-[#5e6ad2]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="model-context" className="block text-xs font-medium text-[#d4d4d8]">
                Max retrieval context (tokens)
              </label>
              <input
                id="model-context"
                type="number"
                min={4000}
                max={128000}
                step={4000}
                value={draft.aiModel.maxContextTokens}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    aiModel: {
                      ...prev.aiModel,
                      maxContextTokens: Number(e.target.value) || 32000,
                    },
                  }))
                }
                className="w-full bg-[#09090b] border border-[#27272f] focus:border-[#5e6ad2] rounded-md px-3 py-2 text-xs font-mono text-[#f4f4f5] tabular-nums focus:outline-none"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#d4d4d8] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.aiModel.requireCitations}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  aiModel: { ...prev.aiModel, requireCitations: e.target.checked },
                }))
              }
              className="rounded border-[#343440] bg-[#09090b] text-[#5e6ad2]"
            />
            <span>Require line-level source citations in assistant responses</span>
          </label>
        </section>

        {/* Section 3: FastAPI Backend Configuration */}
        <section className="border border-[#232329] bg-[#111114] rounded-lg p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-white">API configuration (FastAPI backend)</h2>
              <p className="text-xs text-[#71717a] mt-0.5">
                Connect CodeMind to a running Python FastAPI server to enable live GitHub cloning, AST parsing, and grounded AI queries.
              </p>
            </div>
            <Server className="w-4 h-4 text-[#71717a] shrink-0 mt-0.5" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="api-base-url" className="block text-xs font-medium text-[#d4d4d8]">
                FastAPI base URL
              </label>
              <input
                id="api-base-url"
                type="url"
                value={draft.api.baseUrl}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    api: { ...prev.api, baseUrl: e.target.value },
                  }))
                }
                placeholder="http://localhost:8000"
                className="w-full bg-[#09090b] border border-[#27272f] focus:border-[#5e6ad2] rounded-md px-3 py-2 text-xs font-mono text-[#f4f4f5] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="api-prefix" className="block text-xs font-medium text-[#d4d4d8]">
                API prefix
              </label>
              <input
                id="api-prefix"
                type="text"
                value={draft.api.apiPrefix}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    api: { ...prev.api, apiPrefix: e.target.value },
                  }))
                }
                placeholder="/api/v1"
                className="w-full bg-[#09090b] border border-[#27272f] focus:border-[#5e6ad2] rounded-md px-3 py-2 text-xs font-mono text-[#f4f4f5] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="api-mode" className="block text-xs font-medium text-[#d4d4d8]">
                Data mode
              </label>
              <select
                id="api-mode"
                value={draft.api.connectionMode}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    api: {
                      ...prev.api,
                      connectionMode: e.target.value as 'sample' | 'backend',
                    },
                  }))
                }
                className="w-full bg-[#09090b] border border-[#27272f] focus:border-[#5e6ad2] rounded-md px-3 py-2 text-xs text-[#f4f4f5] focus:outline-none"
              >
                <option value="sample">Sample Dataset (offline frontend preview)</option>
                <option value="backend">Live FastAPI Backend</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="api-timeout" className="block text-xs font-medium text-[#d4d4d8]">
                Request timeout (ms)
              </label>
              <input
                id="api-timeout"
                type="number"
                min={1000}
                max={120000}
                step={1000}
                value={draft.api.timeoutMs}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    api: { ...prev.api, timeoutMs: Number(e.target.value) || 15000 },
                  }))
                }
                className="w-full bg-[#09090b] border border-[#27272f] focus:border-[#5e6ad2] rounded-md px-3 py-2 text-xs font-mono text-[#f4f4f5] tabular-nums focus:outline-none"
              />
            </div>
          </div>

          {/* Health Check Tester */}
          <div className="pt-2 space-y-3">
            <button
              type="button"
              onClick={() => void handleTestHealth()}
              disabled={testingHealth}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#e4e4e7] bg-[#1a1a22] hover:bg-[#23232e] border border-[#2d2d38] rounded-md transition-colors whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${testingHealth ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{testingHealth ? 'Checking /health...' : 'Test backend connection'}</span>
            </button>

            {healthResult && (
              <div
                role="status"
                className={`p-3 rounded-md border text-xs leading-relaxed ${
                  healthResult.reachable
                    ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-300'
                    : 'border-amber-500/30 bg-amber-950/20 text-amber-200'
                }`}
              >
                <p className="font-medium">
                  {healthResult.reachable ? 'Backend reachable' : 'Backend unreachable'} ·{' '}
                  {healthResult.checkedAt}
                </p>
                <p className="mt-1 text-[#d4d4d8]">{healthResult.message}</p>
              </div>
            )}
          </div>

          {/* Security Notice (No Client API Keys) */}
          <div className="pt-3 border-t border-[#1f1f25] flex items-start gap-2.5 text-xs text-[#a1a1aa]">
            <Lock className="w-4 h-4 text-[#71717a] mt-0.5 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">
              <span className="text-[#e4e4e7] font-medium">Server-side credential boundary:</span>{' '}
              LLM API keys and GitHub tokens are never collected, stored, or transmitted by the browser client. Configure{' '}
              <code className="font-mono text-[#d4d4d8]">ANTHROPIC_API_KEY</code>,{' '}
              <code className="font-mono text-[#d4d4d8]">OPENAI_API_KEY</code>,{' '}
              <code className="font-mono text-[#d4d4d8]">GEMINI_API_KEY</code>, and{' '}
              <code className="font-mono text-[#d4d4d8]">GITHUB_TOKEN</code> exclusively as server environment variables on the FastAPI backend.
            </p>
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#a1a1aa] hover:text-white border border-[#232329] hover:border-[#343440] rounded-md transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset defaults</span>
          </button>

          <button
            type="submit"
            className="px-5 py-2 text-xs font-medium text-white bg-[#5e6ad2] hover:bg-[#6e7bf2] rounded-md transition-colors whitespace-nowrap"
          >
            Save settings
          </button>
        </div>
      </form>
    </div>
  );
}
