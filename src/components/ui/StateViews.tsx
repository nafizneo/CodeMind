import { AlertCircle, Database, Inbox, RefreshCw, Settings } from 'lucide-react';
import type { DataOrigin } from '../../types/codemind';

interface SampleDataNoticeProps {
  origin: DataOrigin;
  contextLabel: string;
  onConfigureBackend?: () => void;
}

export function SampleDataNotice({
  origin,
  contextLabel,
  onConfigureBackend,
}: SampleDataNoticeProps) {
  if (origin === 'live') return null;

  return (
    <div
      role="status"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 px-4 py-2.5 border border-[#27272f] bg-[#111114] rounded-lg text-xs text-[#a1a1aa]"
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
        <Database className="w-3.5 h-3.5 text-[#a5b4fc] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
        <p className="leading-relaxed">
          <span className="font-medium text-[#e4e4e7]">Sample dataset active</span>
          <span aria-hidden="true" className="mx-2 text-[#52525b]">·</span>
          <span>{contextLabel}</span>
        </p>
      </div>
      {onConfigureBackend && (
        <button
          type="button"
          onClick={onConfigureBackend}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a5b4fc] hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Settings className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Configure backend</span>
        </button>
      )}
    </div>
  );
}

interface ErrorNoticeProps {
  title: string;
  message: string;
  endpoint?: string;
  onRetry?: () => void;
  onConfigureBackend?: () => void;
  onDismiss?: () => void;
}

export function ErrorNotice({
  title,
  message,
  endpoint,
  onRetry,
  onConfigureBackend,
  onDismiss,
}: ErrorNoticeProps) {
  return (
    <div
      role="alert"
      className="border border-red-500/30 bg-[#181113] rounded-lg p-4 space-y-3"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="text-sm font-semibold text-[#fca5a5]">{title}</h3>
          <p className="text-sm text-[#d4d4d8] leading-relaxed">{message}</p>
          {endpoint && (
            <p className="text-xs font-mono text-[#a1a1aa] pt-0.5 break-all">
              Endpoint: {endpoint}
            </p>
          )}
        </div>
      </div>

      {(onRetry || onConfigureBackend || onDismiss) && (
        <div className="flex flex-wrap items-center gap-2.5 pl-7">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#27272f] hover:bg-[#32323d] border border-[#3a3a46] rounded-md transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry request</span>
            </button>
          )}
          {onConfigureBackend && (
            <button
              type="button"
              onClick={onConfigureBackend}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#a5b4fc] hover:text-white border border-[#2c2c38] hover:border-[#3f3f52] rounded-md transition-colors whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Open API settings</span>
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="px-2.5 py-1.5 text-xs font-medium text-[#a1a1aa] hover:text-white transition-colors whitespace-nowrap"
            >
              Dismiss
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="border border-[#232329] bg-[#111114] rounded-lg px-6 py-12 text-center">
      <div className="mx-auto w-9 h-9 rounded-md border border-[#27272f] bg-[#17171b] flex items-center justify-center mb-3.5">
        <Inbox className="w-4 h-4 text-[#71717a]" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-[#f4f4f5]">{title}</h3>
      <p className="mt-1.5 text-sm text-[#a1a1aa] max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center px-4 py-2 text-xs font-medium text-white bg-[#5e6ad2] hover:bg-[#6e7bf2] rounded-md transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function LoadingRowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading content"
      className="border border-[#232329] bg-[#111114] rounded-lg divide-y divide-[#232329]"
    >
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="px-4 py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-2 flex-1">
            <div className="h-3.5 w-1/3 bg-[#1e1e25] rounded animate-pulse" />
            <div className="h-3 w-2/3 bg-[#18181e] rounded animate-pulse" />
          </div>
          <div className="h-3.5 w-20 bg-[#1e1e25] rounded animate-pulse shrink-0" />
        </div>
      ))}
    </div>
  );
}
