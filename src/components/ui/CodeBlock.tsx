import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { isLineInRange, tokenizeLine } from '../../utils/syntaxHighlight';

interface CodeBlockProps {
  code: string;
  language: string;
  title?: string;
  meta?: string;
  showLineNumbers?: boolean;
  highlightStart?: number;
  highlightEnd?: number;
  fontSize?: 12 | 13 | 14;
  wordWrap?: boolean;
  maxHeightClass?: string;
}

const FONT_SIZE_CLASS: Record<12 | 13 | 14, string> = {
  12: 'text-xs leading-5',
  13: 'text-[13px] leading-[1.45rem]',
  14: 'text-sm leading-6',
};

export function CodeBlock({
  code,
  language,
  title,
  meta,
  showLineNumbers = true,
  highlightStart,
  highlightEnd,
  fontSize = 13,
  wordWrap = false,
  maxHeightClass,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const highlightedLineRef = useRef<HTMLDivElement | null>(null);
  const lines = code.split('\n');

  useEffect(() => {
    if (highlightStart && highlightedLineRef.current) {
      highlightedLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [highlightStart, highlightEnd, code]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  return (
    <div className="border border-[#232329] bg-[#0c0c0f] rounded-lg overflow-hidden">
      <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 border-b border-[#232329] bg-[#111114]">
        <div className="flex items-center gap-2 text-xs text-[#a1a1aa] min-w-0">
          {title ? (
            <span className="font-mono text-[#e4e4e7] truncate">{title}</span>
          ) : (
            <span className="font-mono text-[#a1a1aa]">{language}</span>
          )}
          {title && (
            <>
              <span aria-hidden="true" className="text-[#52525b]">·</span>
              <span className="font-mono text-[#71717a] shrink-0">{language}</span>
            </>
          )}
          <span aria-hidden="true" className="text-[#52525b]">·</span>
          <span className="font-mono tabular-nums text-[#71717a] shrink-0">
            {lines.length} {lines.length === 1 ? 'line' : 'lines'}
          </span>
          {meta && (
            <>
              <span aria-hidden="true" className="text-[#52525b] hidden sm:inline">·</span>
              <span className="font-mono tabular-nums text-[#71717a] shrink-0 hidden sm:inline">
                {meta}
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? 'Copied code snippet' : 'Copy code snippet'}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#a1a1aa] hover:text-white rounded hover:bg-[#1e1e24] transition-colors whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>

      <div
        className={`overflow-auto font-mono ${FONT_SIZE_CLASS[fontSize]} ${maxHeightClass ?? ''}`}
        tabIndex={0}
        aria-label={`Source code in ${language}`}
      >
        <div className="py-2.5 min-w-full inline-block">
          {lines.map((line, index) => {
            const lineNumber = index + 1;
            const highlighted = isLineInRange(lineNumber, highlightStart, highlightEnd);
            const tokens = tokenizeLine(line, language);
            const isFirstHighlighted = highlightStart === lineNumber;

            return (
              <div
                key={lineNumber}
                ref={isFirstHighlighted ? highlightedLineRef : undefined}
                data-line={lineNumber}
                data-highlighted={highlighted ? 'true' : undefined}
                className={`flex px-3.5 ${
                  highlighted ? 'bg-[#5e6ad2]/15' : 'hover:bg-[#141418]'
                }`}
              >
                {showLineNumbers && (
                  <span
                    aria-hidden="true"
                    className={`select-none w-10 pr-4 text-right tabular-nums shrink-0 ${
                      highlighted ? 'text-[#a5b4fc] font-medium' : 'text-[#52525b]'
                    }`}
                  >
                    {lineNumber}
                  </span>
                )}
                <code
                  className={`flex-1 ${
                    wordWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
                  }`}
                >
                  {tokens.map((tok, tokIdx) => (
                    <span key={tokIdx} className={`tok-${tok.type}`}>
                      {tok.value}
                    </span>
                  ))}
                  {line.length === 0 ? '\u00A0' : null}
                </code>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
