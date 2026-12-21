import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Database,
  FileCode2,
  Headphones,
  Layers,
  Loader2,
  Search,
  Send,
  ServerCog,
  ShieldCheck,
  User,
  Wrench,
} from 'lucide-react';
import type {
  AgentId,
  ChatWorkspaceMode,
  MentionTarget,
  WorkspaceMessage,
} from '../types/rag';

interface AgentChatColumnProps {
  messages: WorkspaceMessage[];
  mode: ChatWorkspaceMode;
  onModeChange: (mode: ChatWorkspaceMode) => void;
  mention: MentionTarget;
  onMentionChange: (mention: MentionTarget) => void;
  activeTypingAgent: AgentId | null;
  isBusy: boolean;
  onSendMessage: (text: string, mode: ChatWorkspaceMode, mention: MentionTarget) => void;
  onQuickChip: (action: 'build_all' | 'test_cs' | 'postgres' | 'hallucination') => void;
  onOpenFile: (path: string) => void;
}

const BUILD_MENTIONS: MentionTarget[] = [
  '@SemuaTim',
  '@Agen1-Chunking',
  '@Agen2-Database',
  '@Agen3-MCPServer',
];

const QUICK_CHIPS: Array<{
  id: 'build_all' | 'test_cs' | 'postgres' | 'hallucination';
  label: string;
}> = [
  { id: 'build_all', label: 'Bangun Semua Kode MCP RAG' },
  { id: 'test_cs', label: 'Tes Tanya Sebagai Pelanggan' },
  { id: 'postgres', label: 'Ubah Database ke PostgreSQL' },
  { id: 'hallucination', label: 'Cek Potensi Halusinasi' },
];

function agentVisual(sender: AgentId) {
  switch (sender) {
    case 'chunking':
      return {
        handle: '@Agen1-Chunking',
        role: 'Arsitek Pemecahan Data',
        icon: <Layers className="w-3.5 h-3.5 text-cyan-300" />,
        iconBg: 'bg-cyan-500/15 border-cyan-500/30',
        nameColor: 'text-cyan-300',
      };
    case 'retrieval':
      return {
        handle: '@Agen2-Database',
        role: 'Insinyur SQLite-vec & BM25',
        icon: <Database className="w-3.5 h-3.5 text-teal-300" />,
        iconBg: 'bg-teal-500/15 border-teal-500/30',
        nameColor: 'text-teal-300',
      };
    case 'mcp':
      return {
        handle: '@Agen3-MCPServer',
        role: 'Wrapper Tool & MCP Server',
        icon: <ServerCog className="w-3.5 h-3.5 text-sky-300" />,
        iconBg: 'bg-sky-500/15 border-sky-500/30',
        nameColor: 'text-sky-300',
      };
    case 'auditor':
      return {
        handle: '@Agen4-SimulasiCS',
        role: 'Simulator CS & Anti-Halusinasi',
        icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />,
        iconBg: 'bg-emerald-500/15 border-emerald-500/30',
        nameColor: 'text-emerald-300',
      };
  }
}

export function AgentChatColumn({
  messages,
  mode,
  onModeChange,
  mention,
  onMentionChange,
  activeTypingAgent,
  isBusy,
  onSendMessage,
  onQuickChip,
  onOpenFile,
}: AgentChatColumnProps) {
  const [draft, setDraft] = useState('');
  const [expandedToolIds, setExpandedToolIds] = useState<Record<string, boolean>>({});
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeTypingAgent]);

  const toggleToolTrace = (msgId: string) => {
    setExpandedToolIds((prev) => ({ ...prev, [msgId]: !prev[msgId] }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || isBusy) return;
    onSendMessage(text, mode, mode === 'simulate_cs' ? '@Agen4-SimulasiCS' : mention);
    setDraft('');
  };

  const handleModeSwitch = (nextMode: ChatWorkspaceMode) => {
    onModeChange(nextMode);
    if (nextMode === 'simulate_cs') {
      onMentionChange('@Agen4-SimulasiCS');
    } else if (mention === '@Agen4-SimulasiCS') {
      onMentionChange('@SemuaTim');
    }
  };

  const typingMeta = activeTypingAgent ? agentVisual(activeTypingAgent) : null;

  return (
    <section className="flex-1 min-w-0 flex flex-col bg-[#0B1120] lg:h-[calc(100vh-57px)]">
      {/* Chatroom Header */}
      <div className="px-5 py-3 border-b border-slate-800 bg-[#0F172A]/70 flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-sm font-semibold text-slate-50 truncate">
            Ruang Diskusi Multi-Agen &amp; Simulator RAG
          </h1>
          <p className="text-[11px] text-slate-400 truncate">
            @Agen1-Chunking · @Agen2-Database · @Agen3-MCPServer · @Agen4-SimulasiCS
          </p>
        </div>

        {/* Mode Toggle */}
        <div className="inline-flex items-center gap-1 p-0.5 bg-[#0B1120] border border-slate-800 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => handleModeSwitch('build')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'build'
                ? 'bg-cyan-500/15 text-cyan-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            <span>Diskusi &amp; Bangun Kode</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch('simulate_cs')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'simulate_cs'
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Headphones className="w-3.5 h-3.5 shrink-0" />
            <span>Simulasi AI CS</span>
          </button>
        </div>
      </div>

      {/* Main Message Stream */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
        {messages.map((msg) => {
          if (msg.sender === 'user') {
            return (
              <div key={msg.id} className="flex justify-end items-start gap-2.5">
                <div className="max-w-[85%] md:max-w-[72%] space-y-1">
                  <div className="flex items-center justify-end gap-2 text-[11px] text-slate-400">
                    {msg.mention && (
                      <span className="font-mono text-cyan-400">{msg.mention}</span>
                    )}
                    <span>Anda</span>
                  </div>
                  <div className="px-4 py-3 rounded-2xl rounded-tr-sm bg-cyan-500/15 border border-cyan-500/35 text-sm leading-relaxed text-cyan-50 whitespace-pre-wrap">
                    {msg.content}
                  </div>
                </div>
                <div className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0 mt-5">
                  <User className="w-3.5 h-3.5 text-slate-300" />
                </div>
              </div>
            );
          }

          const visual = agentVisual(msg.sender);
          const traceExpanded = Boolean(expandedToolIds[msg.id]);

          return (
            <div key={msg.id} className="flex items-start gap-3">
              <div
                className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${visual.iconBg}`}
              >
                {visual.icon}
              </div>

              <div className="flex-1 min-w-0 max-w-[88%] space-y-1.5">
                {/* Identity header (zero-pill clean inline metadata) */}
                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <span className={`font-mono font-semibold ${visual.nameColor}`}>
                    {visual.handle}
                  </span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-[11px] text-slate-400">{visual.role}</span>
                  {msg.metaSummary && (
                    <>
                      <span className="text-slate-700" aria-hidden="true">·</span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {msg.metaSummary}
                      </span>
                    </>
                  )}
                </div>

                {/* Optional RAG Tool Call Trace (before answer!) */}
                {msg.toolCall && (
                  <div className="rounded-xl bg-[#0F172A] border border-slate-800 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleToolTrace(msg.id)}
                      className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0 text-[11px] font-mono">
                        <Search className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span className="text-cyan-300 shrink-0">
                          Tool: {msg.toolCall.toolName}
                        </span>
                        <span className="text-slate-500 truncate">
                          ({JSON.stringify(msg.toolCall.arguments)})
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono">
                        <span className={msg.toolCall.grounded ? 'text-emerald-400' : 'text-amber-400'}>
                          {msg.toolCall.resultsCount} chunk
                        </span>
                        {traceExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </div>
                    </button>

                    {traceExpanded && (
                      <div className="px-3.5 pb-3 pt-1 border-t border-slate-800 space-y-2">
                        {msg.toolCall.chunks.length === 0 ? (
                          <p className="text-[11px] font-mono text-slate-500">
                            Tidak ada chunk yang cocok ditemukan.
                          </p>
                        ) : (
                          msg.toolCall.chunks.map((rc) => (
                            <div
                              key={rc.chunk.id}
                              className="p-2.5 rounded-lg bg-[#0B1120] border border-slate-800/90 text-[11px] font-mono"
                            >
                              <div className="flex items-center justify-between gap-2 text-slate-400 flex-wrap">
                                <span className="text-cyan-300 font-medium">
                                  {rc.chunk.id} · {rc.chunk.category}
                                  {rc.chunk.sku ? ` · ${rc.chunk.sku}` : ''}
                                </span>
                                <span className="tabular-nums text-slate-500">
                                  BM25 {rc.bm25Score.toFixed(2)} · Sem {rc.semanticScore.toFixed(2)} · RRF {rc.rrfScore.toFixed(4)}
                                </span>
                              </div>
                              <p className="mt-1 text-slate-300 whitespace-pre-wrap line-clamp-3 leading-relaxed">
                                {rc.chunk.text}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Main Agent Bubble */}
                <div
                  className={`px-4 py-3 rounded-2xl rounded-tl-sm border text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.error
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                      : 'bg-[#0F172A] border-slate-800 text-slate-100'
                  }`}
                >
                  {msg.content}

                  {/* Clickable Generated Files */}
                  {msg.filePaths && msg.filePaths.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-800 flex flex-wrap gap-2">
                      {msg.filePaths.map((path) => (
                        <button
                          key={path}
                          type="button"
                          onClick={() => onOpenFile(path)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 rounded-md transition-colors cursor-pointer"
                        >
                          <FileCode2 className="w-3 h-3 shrink-0" />
                          <span>{path}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Live Agent Typing Indicator */}
        {typingMeta && (
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <div
              className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${typingMeta.iconBg}`}
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-300" />
            </div>
            <div>
              <span className={`font-mono font-semibold ${typingMeta.nameColor}`}>
                {typingMeta.handle}
              </span>{' '}
              sedang {activeTypingAgent === 'auditor' && mode === 'simulate_cs'
                ? 'memanggil search_knowledge_base & menyusun jawaban...'
                : 'menyusun analisis & kode...'}
            </div>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Composer Area with Quick Chips + @Mention selector */}
      <div className="border-t border-slate-800 bg-[#0F172A] px-4 py-3 space-y-2.5">
        {/* Quick Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              disabled={isBusy}
              onClick={() => onQuickChip(chip.id)}
              className="px-2.5 py-1.5 text-[11px] font-medium text-slate-300 bg-[#0B1120] hover:bg-slate-800 hover:text-cyan-200 border border-slate-800 hover:border-cyan-500/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* @Mention Selector (visible in Build mode) */}
        <div className="flex items-center gap-1.5 overflow-x-auto text-[11px]">
          {mode === 'build' ? (
            BUILD_MENTIONS.map((m) => {
              const active = mention === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => onMentionChange(m)}
                  className={`px-2 py-0.5 rounded font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-cyan-500/20 text-cyan-300 font-medium'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {m}
                </button>
              );
            })
          ) : (
            <span className="font-mono text-emerald-400">
              @Agen4-SimulasiCS aktif · Pertanyaan langsung diuji via search_knowledge_base
            </span>
          )}
        </div>

        {/* Input Box */}
        <form onSubmit={handleSubmit} className="flex items-end gap-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            rows={2}
            disabled={isBusy}
            placeholder={
              mode === 'simulate_cs'
                ? 'Tanya layaknya pelanggan, misal: "Berapa ongkir ke luar pulau?" atau "Stok ukuran XL ada?"'
                : `Kirim instruksi ke ${mention}, misal: "Tambahkan filter kategori produk" atau "Ubah ke PostgreSQL pgvector"...`
            }
            className="flex-1 px-3.5 py-2.5 text-sm bg-[#0B1120] border border-slate-700/80 rounded-xl text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40 resize-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isBusy || !draft.trim()}
            className="h-[46px] px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <Send className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Kirim</span>
          </button>
        </form>
      </div>
    </section>
  );
}
