import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileJson,
  FileText,
  FolderOpen,
} from 'lucide-react';
import type { GeneratedFile } from '../types/rag';
import {
  downloadBundleMarkdown,
  downloadBundleText,
  downloadProjectZip,
  downloadSingleFile,
} from '../utils/download';

interface CodeFilesColumnProps {
  files: GeneratedFile[];
  selectedPath: string | null;
  onSelectPath: (path: string) => void;
  projectName: string;
}

function fileIcon(path: string) {
  if (path.endsWith('.json')) {
    return <FileJson className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
  }
  if (path.endsWith('.md') || path.endsWith('.txt')) {
    return <FileText className="w-3.5 h-3.5 text-teal-400 shrink-0" />;
  }
  return <FileCode2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
}

export function CodeFilesColumn({
  files,
  selectedPath,
  onSelectPath,
  projectName,
}: CodeFilesColumnProps) {
  const [copied, setCopied] = useState(false);

  const activeFile = useMemo(
    () => files.find((f) => f.path === selectedPath) || files[0] || null,
    [files, selectedPath]
  );

  const lines = useMemo(
    () => (activeFile ? activeFile.content.split('\n') : []),
    [activeFile]
  );

  const handleCopy = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = activeFile.content;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <aside className="w-full lg:w-[370px] xl:w-[430px] shrink-0 bg-[#0F172A] border-t lg:border-t-0 lg:border-l border-slate-800 flex flex-col lg:h-[calc(100vh-57px)]">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-slate-100 truncate">
            Panel File Kode &amp; Ekspor
          </h2>
          <p className="text-[11px] font-mono text-slate-400 truncate">
            {projectName || 'cs-toko-rag-mcp'}/ · {files.length} file
          </p>
        </div>
        {activeFile && (
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-emerald-400" />
                <span className="text-emerald-300">Disalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Salin Kode</span>
              </>
            )}
          </button>
        )}
      </div>

      {files.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center min-h-[260px]">
          <FolderOpen className="w-7 h-7 text-slate-600 mb-3" />
          <h3 className="text-xs font-semibold text-slate-200">
            Menunggu File dari Tim Agen
          </h3>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400 max-w-[260px]">
            Klik <span className="text-cyan-300 font-medium">Bangun Semua Kode MCP RAG</span> di ruang obrolan untuk menghasilkan <span className="font-mono">ingest</span>, <span className="font-mono">retriever</span>, <span className="font-mono">rag_mcp_server</span>, <span className="font-mono">eval_rag</span>, dan <span className="font-mono">README.md</span>.
          </p>
        </div>
      ) : (
        <>
          {/* File Selector Strip / List */}
          <div className="p-2 border-b border-slate-800 bg-[#0B1120]/50 flex flex-wrap gap-1.5 max-h-[120px] overflow-y-auto">
            {files.map((file) => {
              const selected = activeFile?.path === file.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => onSelectPath(file.path)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-mono transition-colors whitespace-nowrap cursor-pointer ${
                    selected
                      ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-500/40'
                      : 'bg-[#0F172A] text-slate-400 border border-slate-800 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  {fileIcon(file.path)}
                  <span>{file.path}</span>
                </button>
              );
            })}
          </div>

          {/* Active File Info */}
          {activeFile && (
            <div className="px-3.5 py-2 border-b border-slate-800 flex items-center justify-between gap-2 text-[11px]">
              <div className="min-w-0 truncate text-slate-400">
                <span className="font-mono text-slate-200">{activeFile.path}</span>
                <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{lines.length} baris</span>
              </div>
              <button
                type="button"
                onClick={() => downloadSingleFile(activeFile)}
                className="inline-flex items-center gap-1 text-slate-400 hover:text-cyan-300 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>File ini</span>
              </button>
            </div>
          )}

          {/* Monospace Code Viewer */}
          <div className="flex-1 overflow-auto bg-[#0B1120] min-h-[260px]">
            <pre className="m-0 py-3 text-[11px] leading-5 font-mono text-slate-200">
              <table className="w-full border-collapse">
                <tbody>
                  {lines.map((line, idx) => (
                    <tr key={idx} className="hover:bg-slate-800/35">
                      <td className="select-none text-right pr-3 pl-3 text-slate-600 tabular-nums align-top w-10">
                        {idx + 1}
                      </td>
                      <td className="pr-4 whitespace-pre text-slate-200">
                        {line || ' '}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </pre>
          </div>
        </>
      )}

      {/* Export Footer */}
      <div className="p-3 border-t border-slate-800 bg-[#0B1120]/70 space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={files.length === 0}
            onClick={() => downloadBundleMarkdown(projectName, files)}
            className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-[11px] font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Unduh (.md)</span>
          </button>
          <button
            type="button"
            disabled={files.length === 0}
            onClick={() => downloadBundleText(projectName, files)}
            className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-[11px] font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Unduh (.txt)</span>
          </button>
        </div>
        <button
          type="button"
          disabled={files.length === 0}
          onClick={() => downloadProjectZip(projectName, files)}
          className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-[11px] font-medium text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/15 border border-cyan-500/30 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Unduh Paket Proyek (.zip)</span>
        </button>
      </div>
    </aside>
  );
}
