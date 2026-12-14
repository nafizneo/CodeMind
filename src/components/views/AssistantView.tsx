import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  FileCode2,
  RotateCcw,
  SendHorizontal,
} from 'lucide-react';
import type {
  AppSettings,
  AssistantMessage,
  CodeCitation,
  NavigationView,
  RepositoryRecord,
  SamplePromptReference,
} from '../../types/codemind';
import { codeMindApi, CodeMindApiError } from '../../services/apiClient';
import { CodeBlock } from '../ui/CodeBlock';
import {
  EmptyState,
  ErrorNotice,
  LoadingRowsSkeleton,
  SampleDataNotice,
} from '../ui/StateViews';

interface AssistantViewProps {
  activeRepo: RepositoryRecord;
  settings: AppSettings;
  onJumpToCitation: (citation: CodeCitation) => void;
  onNavigate: (view: NavigationView) => void;
}

export function AssistantView({
  activeRepo,
  settings,
  onJumpToCitation,
  onNavigate,
}: AssistantViewProps) {
  const [messages, setMessages] = useState<AssistantMessage[]>(activeRepo.sampleConversation);
  const [promptInput, setPromptInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [isQuerying, setIsQuerying] = useState(false);

  // Reset thread when switching active repository
  useEffect(() => {
    setMessages(activeRepo.sampleConversation);
    setPromptInput('');
    setInputError(null);
    setIsQuerying(false);
  }, [activeRepo.id, activeRepo.sampleConversation]);

  const submitQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed) {
      setInputError('Enter a question about the active repository before sending.');
      return;
    }

    setInputError(null);
    const userMsg: AssistantMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      origin: settings.api.connectionMode === 'backend' ? 'live' : 'sample',
    };

    setMessages((prev) => [...prev, userMsg]);
    setPromptInput('');
    setIsQuerying(true);

    try {
      const reply = await codeMindApi.queryAssistant(
        {
          repositoryId: activeRepo.id,
          question: trimmed,
          modelConfig: settings.aiModel,
        },
        settings
      );
      setMessages((prev) => [...prev, reply]);
    } catch (err) {
      const apiErr =
        err instanceof CodeMindApiError
          ? err
          : new CodeMindApiError(
              'Unable to complete assistant query.',
              'UNKNOWN_ERROR',
              `${settings.api.baseUrl}${settings.api.apiPrefix}/assistant/query`
            );

      const errorMsg: AssistantMessage = {
        id: `err-${Date.now()}`,
        role: 'error',
        content: apiErr.message,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        origin: 'sample',
        errorDetail: {
          code: apiErr.code,
          endpoint: apiErr.endpoint,
          canRetry: true,
        },
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsQuerying(false);
    }
  };

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitQuestion(promptInput);
  };

  const handleLoadSampleReference = (refItem: SamplePromptReference) => {
    const now = Date.now();
    const userMsg: AssistantMessage = {
      id: `ref-u-${now}`,
      role: 'user',
      content: refItem.question,
      timestamp: 'Sample reference prompt',
      origin: 'sample',
    };
    const assistantMsg: AssistantMessage = {
      id: `ref-a-${now + 1}`,
      role: 'assistant',
      content: refItem.answer,
      timestamp: 'Sample reference (static fixture)',
      origin: 'sample',
      citations: refItem.citations,
      snippets: refItem.snippets,
    };
    setMessages((prev) => [...prev, userMsg, assistantMsg]);
  };

  const handleRetryLast = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (lastUser) {
      void submitQuestion(lastUser.content);
    }
  };

  return (
    <div className="space-y-6">
      <SampleDataNotice
        origin={settings.api.connectionMode === 'backend' ? 'live' : 'sample'}
        contextLabel="Pre-loaded exchanges are static sample references. Custom questions require a connected CodeMind FastAPI backend with server-side LLM credentials."
        onConfigureBackend={() => onNavigate('settings')}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Conversation Column */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-semibold text-white">AI Codebase Assistant</h1>
              <p className="text-xs text-[#a1a1aa] mt-0.5">
                Repository context: <span className="font-mono text-[#d4d4d8]">{activeRepo.fullName}</span>
                <span aria-hidden="true" className="mx-1.5 text-[#52525b]">·</span>
                <span>Target model: {settings.aiModel.model}</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMessages([])}
                className="px-3 py-1.5 text-xs font-medium text-[#a1a1aa] hover:text-white border border-[#232329] hover:border-[#343440] rounded-md transition-colors whitespace-nowrap"
              >
                Clear thread
              </button>
              <button
                type="button"
                onClick={() => setMessages(activeRepo.sampleConversation)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#a1a1aa] hover:text-white border border-[#232329] hover:border-[#343440] rounded-md transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Restore sample</span>
              </button>
            </div>
          </div>

          {/* Messages List */}
          {messages.length === 0 && !isQuerying ? (
            <EmptyState
              title="No messages in this thread"
              description="Submit a question below to query your configured FastAPI backend, or load a static sample reference from the right panel to preview source citations."
              actionLabel="Restore sample exchange"
              onAction={() => setMessages(activeRepo.sampleConversation)}
            />
          ) : (
            <div className="space-y-4">
              {messages.map((msg) => {
                if (msg.role === 'error') {
                  return (
                    <ErrorNotice
                      key={msg.id}
                      title={
                        msg.errorDetail?.code === 'BACKEND_NOT_CONNECTED'
                          ? 'Backend connection required for live Q&A'
                          : 'Assistant request failed'
                      }
                      message={msg.content}
                      endpoint={msg.errorDetail?.endpoint}
                      onRetry={msg.errorDetail?.canRetry ? handleRetryLast : undefined}
                      onConfigureBackend={() => onNavigate('settings')}
                    />
                  );
                }

                const isUser = msg.role === 'user';
                return (
                  <article
                    key={msg.id}
                    className={`border rounded-lg p-5 space-y-4 ${
                      isUser
                        ? 'border-[#272731] bg-[#141419]'
                        : 'border-[#232329] bg-[#111114]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[#71717a]">
                      <span className="font-medium text-[#e4e4e7]">
                        {isUser ? 'Developer' : 'CodeMind Assistant'}
                      </span>
                      <span>
                        {msg.origin === 'sample' ? 'Sample reference' : 'Live response'}
                        {msg.timestamp &&
                          msg.timestamp !== 'Sample reference' &&
                          msg.timestamp !== 'Live response' && (
                            <>
                              <span aria-hidden="true" className="mx-1.5">·</span>
                              {msg.timestamp}
                            </>
                          )}
                      </span>
                    </div>

                    <p className="text-sm text-[#e4e4e7] leading-relaxed whitespace-pre-line">
                      {msg.content}
                    </p>

                    {msg.snippets && msg.snippets.length > 0 && (
                      <div className="space-y-3">
                        {msg.snippets.map((snippet, idx) => (
                          <CodeBlock
                            key={idx}
                            code={snippet.code}
                            language={snippet.language}
                            title={snippet.title}
                            fontSize={settings.preferences.editorFontSize}
                            wordWrap={settings.preferences.wordWrap}
                          />
                        ))}
                      </div>
                    )}

                    {msg.citations && msg.citations.length > 0 && (
                      <div className="pt-3 border-t border-[#1f1f25] space-y-2">
                        <p className="text-xs font-medium text-[#a1a1aa]">
                          Source citations ({msg.citations.length})
                        </p>
                        <div className="divide-y divide-[#1d1d24] border border-[#232329] rounded-md bg-[#0d0d10]">
                          {msg.citations.map((citation, idx) => (
                            <button
                              key={`${citation.filePath}-${citation.startLine}-${idx}`}
                              type="button"
                              onClick={() => onJumpToCitation(citation)}
                              className="w-full px-3.5 py-2.5 flex items-start justify-between gap-3 text-left hover:bg-[#15151b] transition-colors group"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2 text-xs font-mono text-[#a5b4fc] group-hover:text-white">
                                  <FileCode2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  <span className="truncate">
                                    {citation.filePath}:{citation.startLine}-{citation.endLine}
                                  </span>
                                  {citation.symbol && (
                                    <span className="text-[#71717a] hidden sm:inline truncate">
                                      ({citation.symbol})
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-[#a1a1aa] leading-relaxed">
                                  {citation.excerpt}
                                </p>
                              </div>
                              <ArrowUpRight
                                className="w-3.5 h-3.5 text-[#71717a] group-hover:text-white shrink-0 mt-0.5"
                                aria-hidden="true"
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}

              {isQuerying && <LoadingRowsSkeleton rows={2} />}
            </div>
          )}

          {/* Prompt Composer */}
          <form
            onSubmit={handleFormSubmit}
            noValidate
            className="border border-[#232329] bg-[#111114] rounded-lg p-4 space-y-3"
          >
            <label htmlFor="assistant-prompt" className="block text-xs font-medium text-[#d4d4d8]">
              Ask a question about {activeRepo.fullName}
            </label>
            <textarea
              id="assistant-prompt"
              rows={3}
              value={promptInput}
              onChange={(e) => {
                setPromptInput(e.target.value);
                if (inputError) setInputError(null);
              }}
              placeholder="Ask about control flow, error handling, module boundaries, or edge cases..."
              aria-invalid={inputError ? 'true' : undefined}
              className="w-full bg-[#09090b] border border-[#27272f] focus:border-[#5e6ad2] rounded-md px-3.5 py-2.5 text-sm text-[#f4f4f5] placeholder:text-[#52525b] focus:outline-none resize-y"
            />
            {inputError && (
              <p role="alert" className="text-xs text-red-400">
                {inputError}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#71717a]">
                {settings.api.connectionMode === 'backend'
                  ? `Sends query to ${settings.api.baseUrl}${settings.api.apiPrefix}/assistant/query`
                  : 'Sample Dataset mode: live queries require connecting the FastAPI backend'}
              </p>
              <button
                type="submit"
                disabled={isQuerying}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#5e6ad2] hover:bg-[#6e7bf2] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
              >
                <SendHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isQuerying ? 'Sending...' : 'Send question'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right Context Sidebar: Sample Reference Queries */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="border border-[#232329] bg-[#111114] rounded-lg p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#a5b4fc]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-white">Sample reference queries</h2>
            </div>
            <p className="text-xs text-[#a1a1aa] leading-relaxed">
              Insert a pre-authored static Q&A pair to inspect citation jump navigation without calling an external LLM backend.
            </p>
            <div className="divide-y divide-[#1f1f25] border-t border-[#1f1f25]">
              {activeRepo.sampleReferences.map((refItem) => (
                <button
                  key={refItem.id}
                  type="button"
                  onClick={() => handleLoadSampleReference(refItem)}
                  className="w-full py-3 text-left group space-y-1"
                >
                  <p className="text-xs font-medium text-[#e4e4e7] group-hover:text-[#a5b4fc] transition-colors leading-relaxed">
                    {refItem.question}
                  </p>
                  <p className="text-[11px] text-[#71717a] font-mono">
                    {refItem.citations.length} source{' '}
                    {refItem.citations.length === 1 ? 'citation' : 'citations'} · Static fixture
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="border border-[#232329] bg-[#111114] rounded-lg p-5 space-y-2.5 text-xs">
            <h2 className="text-sm font-semibold text-white">Retrieval pipeline configuration</h2>
            <dl className="space-y-2 text-[#a1a1aa]">
              <div className="flex justify-between gap-2">
                <dt className="text-[#71717a]">Provider</dt>
                <dd className="font-mono text-[#e4e4e7]">{settings.aiModel.provider}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#71717a]">Model</dt>
                <dd className="font-mono text-[#e4e4e7]">{settings.aiModel.model}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#71717a]">Context budget</dt>
                <dd className="font-mono text-[#e4e4e7] tabular-nums">
                  {settings.aiModel.maxContextTokens.toLocaleString()} tokens
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#71717a]">Grounded citations</dt>
                <dd className="text-[#e4e4e7]">
                  {settings.aiModel.requireCitations ? 'Required' : 'Optional'}
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
