import React, { useMemo, useState } from 'react';
import { Check, Copy, FileCode2, Search } from 'lucide-react';
import { ANDROID_SOURCE_FILES, AndroidSourceFile } from '../data/androidFiles';

export const CodeExplorer: React.FC = () => {
  const [selectedId, setSelectedId] = useState<string>('service');
  const [fileFilter, setFileFilter] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const categories: AndroidSourceFile['category'][] = [
    'Core Deliverables',
    'Resources & Theme',
    'Gradle & Build',
  ];

  const visibleFiles = useMemo(() => {
    const q = fileFilter.trim().toLowerCase();
    if (!q) return ANDROID_SOURCE_FILES;
    return ANDROID_SOURCE_FILES.filter(
      (f) => f.name.toLowerCase().includes(q) || f.path.toLowerCase().includes(q)
    );
  }, [fileFilter]);

  const activeFile = useMemo(
    () => ANDROID_SOURCE_FILES.find((f) => f.id === selectedId) ?? ANDROID_SOURCE_FILES[0],
    [selectedId]
  );

  const lines = useMemo(() => activeFile.content.split('\n'), [activeFile]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedId(activeFile.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col lg:flex-row min-h-[720px]">
      {/* File Sidebar */}
      <aside className="w-full lg:w-[270px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-col">
        <div className="p-3 border-b border-slate-200 dark:border-slate-800">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={fileFilter}
              onChange={(e) => setFileFilter(e.target.value)}
              placeholder="Filter project files..."
              className="w-full h-8 pl-8 pr-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
          {categories.map((category) => {
            const group = visibleFiles.filter((f) => f.category === category);
            if (group.length === 0) return null;
            return (
              <div key={category} className="space-y-1">
                <div className="px-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {category}
                </div>
                {group.map((file) => {
                  const isActive = file.id === activeFile.id;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => setSelectedId(file.id)}
                      className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center gap-2 transition-colors ${
                        isActive
                          ? 'bg-blue-600 text-white font-medium'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      <FileCode2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive ? 'text-blue-100' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{file.name}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </aside>

      {/* Code Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* File Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-mono text-slate-900 dark:text-slate-100 font-semibold truncate">
              {activeFile.path}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {activeFile.summary}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {lines.length} lines
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {copiedId === activeFile.id ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy File</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Code Lines */}
        <div className="flex-1 overflow-auto bg-[#0B1120] text-slate-200 text-xs leading-6 font-mono p-4 max-h-[640px]">
          <table className="w-full border-collapse">
            <tbody>
              {lines.map((line, idx) => (
                <tr key={idx} className="hover:bg-slate-800/45">
                  <td className="select-none pr-4 text-right text-slate-600 tabular-nums w-10 align-top">
                    {idx + 1}
                  </td>
                  <td className="whitespace-pre text-slate-100">{line || ' '}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
