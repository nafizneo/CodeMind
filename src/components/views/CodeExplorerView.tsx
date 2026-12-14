import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  Folder,
  FolderOpen,
  Search,
} from 'lucide-react';
import type {
  AppSettings,
  CodeSelectionTarget,
  CodeSymbol,
  FileNode,
  NavigationView,
  RepositoryRecord,
} from '../../types/codemind';
import {
  filterFileTree,
  findFileByPath,
  flattenFileTree,
  formatBytes,
} from '../../utils/repository';
import { CodeBlock } from '../ui/CodeBlock';
import { EmptyState, SampleDataNotice } from '../ui/StateViews';

interface CodeExplorerViewProps {
  activeRepo: RepositoryRecord;
  selectionTarget: CodeSelectionTarget | null;
  settings: AppSettings;
  onNavigate: (view: NavigationView) => void;
}

const SYMBOL_KIND_LABEL: Record<CodeSymbol['kind'], string> = {
  class: 'cls',
  function: 'fn',
  interface: 'int',
  method: 'mth',
  type: 'typ',
  const: 'val',
};

export function CodeExplorerView({
  activeRepo,
  selectionTarget,
  settings,
  onNavigate,
}: CodeExplorerViewProps) {
  const [selectedPath, setSelectedPath] = useState<string>(activeRepo.defaultFilePath);
  const [highlightRange, setHighlightRange] = useState<{
    start?: number;
    end?: number;
  }>({});
  const [fileQuery, setFileQuery] = useState('');
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({});

  // Expand all directories by default when repository changes
  useEffect(() => {
    const allNodes = flattenFileTree(activeRepo.tree);
    const initialExpanded: Record<string, boolean> = {};
    for (const node of allNodes) {
      if (node.type === 'directory') {
        initialExpanded[node.path] = true;
      }
    }
    setExpandedDirs(initialExpanded);
    setSelectedPath(activeRepo.defaultFilePath);
    setHighlightRange({});
    setFileQuery('');
  }, [activeRepo.id, activeRepo.defaultFilePath, activeRepo.tree]);

  // Apply cross-view jump targets (from Assistant citations or Analysis Report issues)
  useEffect(() => {
    if (!selectionTarget) return;
    const match = findFileByPath(activeRepo.tree, selectionTarget.filePath);
    if (match) {
      setSelectedPath(match.path);
      setHighlightRange({
        start: selectionTarget.startLine,
        end: selectionTarget.endLine ?? selectionTarget.startLine,
      });
    }
  }, [selectionTarget, activeRepo.tree]);

  const filteredTree = useMemo(
    () => filterFileTree(activeRepo.tree, fileQuery),
    [activeRepo.tree, fileQuery]
  );

  const selectedFile = useMemo(
    () => findFileByPath(activeRepo.tree, selectedPath),
    [activeRepo.tree, selectedPath]
  );

  const toggleDirectory = (dirPath: string) => {
    setExpandedDirs((prev) => ({ ...prev, [dirPath]: !prev[dirPath] }));
  };

  const renderTree = (nodes: FileNode[], depth = 0) =>
    nodes.map((node) => {
      if (node.type === 'directory') {
        const isOpen = fileQuery.trim().length > 0 ? true : Boolean(expandedDirs[node.path]);
        return (
          <div key={node.id}>
            <button
              type="button"
              onClick={() => toggleDirectory(node.path)}
              aria-expanded={isOpen}
              style={{ paddingLeft: `${depth * 14 + 10}px` }}
              className="w-full flex items-center gap-1.5 py-1.5 pr-3 text-xs text-[#d4d4d8] hover:bg-[#17171d] rounded transition-colors text-left"
            >
              {isOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-[#71717a] shrink-0" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-[#71717a] shrink-0" aria-hidden="true" />
              )}
              {isOpen ? (
                <FolderOpen className="w-3.5 h-3.5 text-[#a1a1aa] shrink-0" aria-hidden="true" />
              ) : (
                <Folder className="w-3.5 h-3.5 text-[#71717a] shrink-0" aria-hidden="true" />
              )}
              <span className="font-mono truncate">{node.name}</span>
            </button>
            {isOpen && node.children && <div>{renderTree(node.children, depth + 1)}</div>}
          </div>
        );
      }

      const isSelected = node.path === selectedPath;
      return (
        <button
          key={node.id}
          type="button"
          onClick={() => {
            setSelectedPath(node.path);
            setHighlightRange({});
          }}
          style={{ paddingLeft: `${depth * 14 + 26}px` }}
          className={`w-full flex items-center gap-2 py-1.5 pr-3 text-xs rounded transition-colors text-left ${
            isSelected
              ? 'bg-[#1d1d27] text-white font-medium'
              : 'text-[#a1a1aa] hover:text-white hover:bg-[#16161c]'
          }`}
        >
          <FileCode2
            className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-[#a5b4fc]' : 'text-[#71717a]'}`}
            aria-hidden="true"
          />
          <span className="font-mono truncate">{node.name}</span>
        </button>
      );
    });

  return (
    <div className="space-y-6">
      <SampleDataNotice
        origin={activeRepo.origin}
        contextLabel="Browsing static sample source files and symbol outlines. Connect the FastAPI backend to explore cloned GitHub repositories."
        onConfigureBackend={() => onNavigate('settings')}
      />

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-white">Code Explorer</h1>
          <p className="text-xs text-[#a1a1aa] mt-0.5">
            Inspect source files, syntax tokens, and function or class symbols across{' '}
            <span className="font-mono text-[#d4d4d8]">{activeRepo.fullName}</span>.
          </p>
        </div>
        {highlightRange.start && (
          <div className="flex items-center gap-2 text-xs text-[#a5b4fc] font-mono">
            <span>
              Highlighted: L{highlightRange.start}
              {highlightRange.end && highlightRange.end !== highlightRange.start
                ? `-L${highlightRange.end}`
                : ''}
            </span>
            <button
              type="button"
              onClick={() => setHighlightRange({})}
              className="text-[#a1a1aa] hover:text-white underline underline-offset-2"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* 3-Pane Explorer Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Pane: Directory Tree */}
        <section
          aria-label="Directory tree"
          className="lg:col-span-3 border border-[#232329] bg-[#111114] rounded-lg overflow-hidden"
        >
          <div className="p-3 border-b border-[#232329]">
            <label htmlFor="explorer-file-filter" className="sr-only">
              Filter files in repository
            </label>
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[#71717a] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="explorer-file-filter"
                type="search"
                value={fileQuery}
                onChange={(e) => setFileQuery(e.target.value)}
                placeholder="Filter files..."
                className="w-full bg-[#09090b] border border-[#27272f] focus:border-[#5e6ad2] rounded-md pl-8 pr-2.5 py-1.5 text-xs font-mono text-[#f4f4f5] placeholder:text-[#52525b] focus:outline-none"
              />
            </div>
          </div>

          <div className="p-2 max-h-[580px] overflow-y-auto space-y-0.5">
            {filteredTree.length > 0 ? (
              renderTree(filteredTree)
            ) : (
              <p className="px-3 py-6 text-xs text-[#71717a] text-center">
                No files match &ldquo;{fileQuery}&rdquo;.
              </p>
            )}
          </div>
        </section>

        {/* Center Pane: File Viewer */}
        <section aria-label="Source file viewer" className="lg:col-span-6 min-w-0">
          {selectedFile && selectedFile.content ? (
            <CodeBlock
              code={selectedFile.content}
              language={selectedFile.language ?? 'typescript'}
              title={selectedFile.path}
              meta={`${selectedFile.sizeBytes ? `${formatBytes(selectedFile.sizeBytes)} · ` : ''}${settings.preferences.editorFontSize}px`}
              highlightStart={highlightRange.start}
              highlightEnd={highlightRange.end}
              fontSize={settings.preferences.editorFontSize}
              wordWrap={settings.preferences.wordWrap}
              maxHeightClass="max-h-[580px]"
            />
          ) : (
            <EmptyState
              title="Select a file to inspect"
              description="Choose any file from the directory tree on the left to view syntax-highlighted source code and navigate symbols."
            />
          )}
        </section>

        {/* Right Pane: Function & Class Outline */}
        <section
          aria-label="Function and class navigation"
          className="lg:col-span-3 border border-[#232329] bg-[#111114] rounded-lg overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[#232329] flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-white">Symbols & outline</h2>
            <span className="font-mono text-[11px] text-[#71717a] tabular-nums">
              {selectedFile?.symbols?.length ?? 0}
            </span>
          </div>

          <div className="divide-y divide-[#1d1d24] max-h-[580px] overflow-y-auto">
            {selectedFile?.symbols && selectedFile.symbols.length > 0 ? (
              selectedFile.symbols.map((sym) => {
                const isActiveLine = highlightRange.start === sym.line;
                return (
                  <button
                    key={`${sym.name}-${sym.line}`}
                    type="button"
                    onClick={() => setHighlightRange({ start: sym.line, end: sym.line })}
                    className={`w-full px-4 py-2.5 text-left transition-colors ${
                      isActiveLine ? 'bg-[#1d1d27]' : 'hover:bg-[#16161c]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-[#e4e4e7] truncate">
                        <span className="text-[#71717a] mr-2">
                          {SYMBOL_KIND_LABEL[sym.kind]}
                        </span>
                        {sym.name}
                      </span>
                      <span className="font-mono text-[11px] text-[#71717a] tabular-nums shrink-0">
                        L{sym.line}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-[#71717a] truncate">
                      {sym.signature}
                    </p>
                  </button>
                );
              })
            ) : (
              <p className="px-4 py-8 text-xs text-[#71717a] text-center leading-relaxed">
                No top-level functions, classes, or interfaces extracted for this file.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
