import {
  Database,
  FileText,
  Layers,
  Loader2,
  Send,
  Server,
  Sparkles,
} from 'lucide-react';
import type { ChunkingSpec, ProjectConfig, RuntimeStack } from '../types/rag';

interface DataConfigColumnProps {
  config: ProjectConfig;
  onChange: (next: ProjectConfig) => void;
  onLoadSample: () => void;
  onSendToTeam: () => void;
  isBusy: boolean;
  chunkCount: number;
  chunkingSpec: ChunkingSpec | null;
}

const RUNTIMES: Array<{ value: RuntimeStack; title: string; subtitle: string }> = [
  {
    value: 'python',
    title: 'Python FastMCP + SQLite',
    subtitle: 'sqlite-vec · FTS5 BM25',
  },
  {
    value: 'typescript',
    title: 'TypeScript + SQLite',
    subtitle: 'MCP SDK · FTS5 / Vectra',
  },
];

export function DataConfigColumn({
  config,
  onChange,
  onLoadSample,
  onSendToTeam,
  isBusy,
  chunkCount,
  chunkingSpec,
}: DataConfigColumnProps) {
  const update = <K extends keyof ProjectConfig>(key: K, value: ProjectConfig[K]) => {
    onChange({ ...config, [key]: value });
  };

  return (
    <aside className="w-full lg:w-[292px] xl:w-[310px] shrink-0 bg-[#0F172A] border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col lg:h-[calc(100vh-57px)]">
      <div className="px-4 py-3.5 border-b border-slate-800">
        <h2 className="text-xs font-semibold text-slate-100">
          Data Perusahaan &amp; Konfigurasi
        </h2>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
          Siapkan dokumen sumber lalu kirimkan ke tim 4 agen di ruang obrolan tengah.
        </p>
      </div>

      <div className="p-4 space-y-4 flex-1 overflow-y-auto">
        {/* Sample Document Textarea */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="company-docs"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-200"
            >
              <FileText className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>Dokumen / Katalog / SOP</span>
            </label>
            <span className="text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap">
              {chunkCount} chunk
            </span>
          </div>

          <button
            type="button"
            onClick={onLoadSample}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/15 border border-cyan-500/30 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>Muat Contoh Data Toko &amp; SOP</span>
          </button>

          <textarea
            id="company-docs"
            value={config.sampleData}
            onChange={(e) => update('sampleData', e.target.value)}
            rows={10}
            placeholder="Tempel tabel produk, harga, stok ukuran, SKU, ongkir, atau SOP/FAQ perusahaan di sini..."
            className="w-full px-3 py-2.5 text-[11px] font-mono leading-relaxed bg-[#0B1120] border border-slate-700/80 rounded-lg text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40 resize-y"
          />

          <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
            <span>{config.sampleData.length.toLocaleString('id-ID')} kar</span>
            <span>
              {chunkingSpec
                ? `Target ${chunkingSpec.chunkSize} / overlap ${chunkingSpec.chunkOverlap}`
                : 'Default 520 / 90 kar'}
            </span>
          </div>
        </div>

        {/* Runtime Stack */}
        <div className="space-y-2 pt-3 border-t border-slate-800/80">
          <span className="block text-xs font-medium text-slate-200">
            Runtime Kode
          </span>
          <div className="space-y-1.5">
            {RUNTIMES.map((opt) => {
              const active = config.runtime === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update('runtime', opt.value)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-cyan-500/10 border-cyan-500/70 text-cyan-50'
                      : 'bg-[#0B1120] border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Database className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span className="truncate">{opt.title}</span>
                  </div>
                  <div className="mt-0.5 pl-5.5 text-[11px] text-slate-400 font-mono">
                    {opt.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Project Name */}
        <div className="space-y-1.5 pt-3 border-t border-slate-800/80">
          <label
            htmlFor="project-slug"
            className="block text-xs font-medium text-slate-300"
          >
            Nama Proyek / MCP Server
          </label>
          <input
            id="project-slug"
            type="text"
            value={config.projectName}
            onChange={(e) => update('projectName', e.target.value)}
            placeholder="cs-toko-rag-mcp"
            className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#0B1120] border border-slate-700/80 rounded-lg text-slate-100 focus:outline-none focus:border-cyan-500"
          />
        </div>

        {/* LLM Provider Toggle */}
        <div className="space-y-2 pt-3 border-t border-slate-800/80">
          <span className="block text-xs font-medium text-slate-300">
            Mesin AI Agen
          </span>
          <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#0B1120] border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() =>
                update('provider', { ...config.provider, mode: 'gemini' })
              }
              className={`flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                config.provider.mode === 'gemini'
                  ? 'bg-slate-800 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>Gemini API</span>
            </button>
            <button
              type="button"
              onClick={() =>
                update('provider', { ...config.provider, mode: 'local' })
              }
              className={`flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                config.provider.mode === 'local'
                  ? 'bg-slate-800 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Server className="w-3 h-3 shrink-0" />
              <span>Lokal LLM</span>
            </button>
          </div>

          {config.provider.mode === 'local' && (
            <div className="space-y-2 pt-1">
              <input
                type="url"
                value={config.provider.localBaseUrl}
                onChange={(e) =>
                  update('provider', {
                    ...config.provider,
                    localBaseUrl: e.target.value,
                  })
                }
                placeholder="http://localhost:11434/v1"
                aria-label="URL Base Endpoint Lokal"
                className="w-full px-2.5 py-1.5 text-[11px] font-mono bg-[#0B1120] border border-slate-700/80 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
              />
              <input
                type="text"
                value={config.provider.localModel}
                onChange={(e) =>
                  update('provider', {
                    ...config.provider,
                    localModel: e.target.value,
                  })
                }
                placeholder="qwen2.5-coder:7b"
                aria-label="Nama Model Lokal"
                className="w-full px-2.5 py-1.5 text-[11px] font-mono bg-[#0B1120] border border-slate-700/80 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>
          )}
        </div>
      </div>

      {/* Primary Action */}
      <div className="p-3.5 border-t border-slate-800 bg-[#0B1120]/70">
        <button
          type="button"
          onClick={onSendToTeam}
          disabled={isBusy || !config.sampleData.trim()}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
        >
          {isBusy ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>Tim Agen Bekerja...</span>
            </>
          ) : (
            <>
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span>Kirim Data ke Tim Agen</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
