import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { AgentChatColumn } from './components/AgentChatColumn';
import { CodeFilesColumn } from './components/CodeFilesColumn';
import { DataConfigColumn } from './components/DataConfigColumn';
import { SAMPLE_TOKO_DAN_SOP } from './data/samples';
import type {
  AgentId,
  ChatWorkspaceMode,
  ChunkingSpec,
  GeneratedFile,
  MentionTarget,
  ProjectConfig,
  WorkspaceMessage,
} from './types/rag';
import { downloadBundleMarkdown } from './utils/download';
import { chunkDocuments, hybridSearch } from './utils/hybridSearch';

const STORAGE_KEY = 'ragforge_chat_config_v2';

const INITIAL_CONFIG: ProjectConfig = {
  projectName: 'cs-toko-rag-mcp',
  runtime: 'python',
  sampleData: SAMPLE_TOKO_DAN_SOP,
  provider: {
    mode: 'gemini',
    localBaseUrl: 'http://localhost:11434/v1',
    localModel: 'qwen2.5-coder:7b',
  },
};

const INITIAL_MESSAGES: WorkspaceMessage[] = [
  {
    id: 'welcome-1',
    sender: 'chunking',
    senderLabel: '@Agen1-Chunking',
    mode: 'build',
    content:
      'Halo! Ruang kerja tim RAGForge sudah siap. Data contoh Katalog Toko Nusantara Gear & SOP sudah termuat di kolom kiri.\n\nKlik "Kirim Data ke Tim Agen" atau tekan chip "Bangun Semua Kode MCP RAG" di bawah agar kami berempat berdiskusi dan menghasilkan seluruh kode secara berurutan. Anda juga bisa langsung beralih ke mode "Simulasi AI CS" untuk menguji pertanyaan pelanggan seperti ongkir luar pulau atau stok ukuran XL.',
    metaSummary: 'Siap menganalisis dokumen',
    timestamp: Date.now(),
  },
];

function agentHandle(id: AgentId): string {
  switch (id) {
    case 'chunking':
      return '@Agen1-Chunking';
    case 'retrieval':
      return '@Agen2-Database';
    case 'mcp':
      return '@Agen3-MCPServer';
    case 'auditor':
      return '@Agen4-SimulasiCS';
  }
}

function resolveAgentsFromMention(mention: MentionTarget): AgentId[] {
  switch (mention) {
    case '@Agen1-Chunking':
      return ['chunking'];
    case '@Agen2-Database':
      return ['retrieval'];
    case '@Agen3-MCPServer':
      return ['mcp'];
    case '@Agen4-SimulasiCS':
      return ['auditor'];
    default:
      return ['chunking', 'retrieval', 'mcp', 'auditor'];
  }
}

export default function App() {
  const [config, setConfig] = useState<ProjectConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<ProjectConfig>;
        if (parsed.sampleData) {
          return {
            ...INITIAL_CONFIG,
            ...parsed,
            provider: {
              ...INITIAL_CONFIG.provider,
              ...(parsed.provider || {}),
            },
          };
        }
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_CONFIG;
  });

  const [messages, setMessages] = useState<WorkspaceMessage[]>(INITIAL_MESSAGES);
  const [mode, setMode] = useState<ChatWorkspaceMode>('build');
  const [mention, setMention] = useState<MentionTarget>('@SemuaTim');
  const [files, setFiles] = useState<GeneratedFile[]>([]);
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [chunkingSpec, setChunkingSpec] = useState<ChunkingSpec | null>(null);
  const [activeTypingAgent, setActiveTypingAgent] = useState<AgentId | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore storage errors
    }
  }, [config]);

  const chunks = useMemo(() => {
    return chunkDocuments(
      config.sampleData,
      chunkingSpec?.chunkSize ?? 520,
      chunkingSpec?.chunkOverlap ?? 90
    );
  }, [config.sampleData, chunkingSpec]);

  const systemPromptContent = useMemo(() => {
    const sp = files.find((f) => f.path === 'system_prompt.md');
    return sp?.content || undefined;
  }, [files]);

  const buildConversationSummary = (history: WorkspaceMessage[]): string => {
    return history
      .slice(-8)
      .map((m) => `${m.sender === 'user' ? 'User' : agentHandle(m.sender)}: ${m.content.slice(0, 320)}`)
      .join('\n');
  };

  const mergeFiles = (current: GeneratedFile[], incoming: GeneratedFile[]): GeneratedFile[] => {
    const map = new Map(current.map((f) => [f.path, f]));
    incoming.forEach((f) => map.set(f.path, f));
    return Array.from(map.values());
  };

  const runSequentialAgents = async (
    agentList: AgentId[],
    userText: string,
    targetMention: MentionTarget
  ) => {
    if (isBusy) return;
    if (!config.sampleData.trim()) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'chunking',
          senderLabel: '@Agen1-Chunking',
          mode: 'build',
          content:
            'Data dokumen perusahaan masih kosong. Tempel dokumen atau klik "Muat Contoh Data Toko & SOP" di kolom kiri terlebih dahulu.',
          error: true,
          timestamp: Date.now(),
        },
      ]);
      return;
    }

    const userMsg: WorkspaceMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      senderLabel: 'Anda',
      mention: targetMention,
      mode: 'build',
      content: userText,
      timestamp: Date.now(),
    };

    let history = [...messages, userMsg];
    let currentSpec = chunkingSpec;
    let currentFiles = [...files];

    setMessages(history);
    setIsBusy(true);

    try {
      for (const agentId of agentList) {
        setActiveTypingAgent(agentId);

        const res = await fetch('/api/chat/agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agentId,
            userMessage: userText,
            projectName: config.projectName,
            runtime: config.runtime,
            sampleData: config.sampleData,
            provider: config.provider,
            conversationSummary: buildConversationSummary(history),
            chunkingSpec: currentSpec,
            existingFiles: currentFiles,
          }),
        });

        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          reply?: string;
          metaSummary?: string;
          chunkingSpec?: ChunkingSpec;
          files?: GeneratedFile[];
        };

        if (!res.ok || !data.reply) {
          throw new Error(data.error || `Gagal mendapatkan balasan dari ${agentHandle(agentId)}.`);
        }

        if (data.chunkingSpec) {
          currentSpec = data.chunkingSpec;
          setChunkingSpec(data.chunkingSpec);
        }

        const newFiles = Array.isArray(data.files) ? data.files : [];
        if (newFiles.length > 0) {
          currentFiles = mergeFiles(currentFiles, newFiles);
          setFiles(currentFiles);
          setSelectedFilePath(newFiles[0].path);
        }

        const agentMsg: WorkspaceMessage = {
          id: `${agentId}-${Date.now()}`,
          sender: agentId,
          senderLabel: agentHandle(agentId),
          mode: 'build',
          content: data.reply,
          metaSummary: data.metaSummary,
          filePaths: newFiles.map((f) => f.path),
          timestamp: Date.now(),
        };

        history = [...history, agentMsg];
        setMessages(history);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat menghubungi tim agen.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: activeTypingAgent || 'chunking',
          senderLabel: agentHandle(activeTypingAgent || 'chunking'),
          mode: 'build',
          content: msg,
          error: true,
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setActiveTypingAgent(null);
      setIsBusy(false);
    }
  };

  const runSimulateCs = async (question: string) => {
    if (isBusy) return;
    if (!config.sampleData.trim()) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'auditor',
          senderLabel: '@Agen4-SimulasiCS',
          mode: 'simulate_cs',
          content:
            'Belum ada dokumen perusahaan untuk dicari. Muat contoh data di kolom kiri terlebih dahulu.',
          error: true,
          timestamp: Date.now(),
        },
      ]);
      return;
    }

    const userMsg: WorkspaceMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      senderLabel: 'Anda',
      mention: '@Agen4-SimulasiCS',
      mode: 'simulate_cs',
      content: question,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsBusy(true);
    setActiveTypingAgent('auditor');

    try {
      const retrieved = hybridSearch(question, chunks, 4);
      const res = await fetch('/api/chat/simulate-cs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          retrievedChunks: retrieved,
          provider: config.provider,
          systemPrompt: systemPromptContent,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        reply?: string;
        grounded?: boolean;
        metaSummary?: string;
      };

      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Gagal menjalankan simulasi Customer Service.');
      }

      const csMsg: WorkspaceMessage = {
        id: `cs-${Date.now()}`,
        sender: 'auditor',
        senderLabel: '@Agen4-SimulasiCS',
        mode: 'simulate_cs',
        content: data.reply,
        metaSummary: data.metaSummary,
        toolCall: {
          toolName: 'search_knowledge_base',
          arguments: { query: question, top_k: 4 },
          resultsCount: retrieved.length,
          chunks: retrieved,
          grounded: Boolean(data.grounded),
        },
        timestamp: Date.now(),
      };

      setMessages((prev) => [...prev, csMsg]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungi simulator CS.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'auditor',
          senderLabel: '@Agen4-SimulasiCS',
          mode: 'simulate_cs',
          content: msg,
          error: true,
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setActiveTypingAgent(null);
      setIsBusy(false);
    }
  };

  const handleSendMessage = (
    text: string,
    targetMode: ChatWorkspaceMode,
    targetMention: MentionTarget
  ) => {
    if (targetMode === 'simulate_cs' || targetMention === '@Agen4-SimulasiCS') {
      void runSimulateCs(text);
    } else {
      const targets = resolveAgentsFromMention(targetMention);
      void runSequentialAgents(targets, text, targetMention);
    }
  };

  const handleSendDataToTeam = () => {
    setMode('build');
    setMention('@SemuaTim');
    void runSequentialAgents(
      ['chunking'],
      'Saya baru saja mengirimkan dokumen perusahaan di kolom kiri. Tolong analisis strukturnya dan usulkan strategi chunking serta model embedding terbaik sebelum kita bangun kodenya.',
      '@Agen1-Chunking'
    );
  };

  const handleQuickChip = (
    action: 'build_all' | 'test_cs' | 'postgres' | 'hallucination'
  ) => {
    if (action === 'build_all') {
      setMode('build');
      setMention('@SemuaTim');
      void runSequentialAgents(
        ['chunking', 'retrieval', 'mcp', 'auditor'],
        `Tolong diskusikan dan bangun seluruh kode lengkap RAG Tool & MCP Server (${config.runtime === 'python' ? 'Python FastMCP + SQLite' : 'TypeScript + SQLite'}) untuk dokumen perusahaan saya.`,
        '@SemuaTim'
      );
      return;
    }

    if (action === 'test_cs') {
      setMode('simulate_cs');
      setMention('@Agen4-SimulasiCS');
      void runSimulateCs(
        'Halo min, berapa ongkir ke luar pulau Jawa dan apakah stok jaket ukuran XL masih ada?'
      );
      return;
    }

    if (action === 'postgres') {
      setMode('build');
      setMention('@Agen2-Database');
      void runSequentialAgents(
        ['retrieval', 'mcp'],
        'Ubah database penyimpanan vektor & full-text search dari SQLite menjadi PostgreSQL dengan ekstensi pgvector dan tsvector GIN index. Perbarui file ingest, retriever, serta README/dependencies yang terdampak.',
        '@Agen2-Database'
      );
      return;
    }

    // hallucination audit
    setMode('build');
    setMention('@Agen4-SimulasiCS');
    void runSequentialAgents(
      ['auditor'],
      'Cek potensi halusinasi pada dokumen perusahaan saya! Sebutkan pertanyaan menjebak yang rawan dijawab ngawur oleh AI CS, perketat system_prompt.md, dan hasilkan skrip evaluasi eval_rag.',
      '@Agen4-SimulasiCS'
    );
  };

  const handleResetChat = () => {
    setMessages(INITIAL_MESSAGES);
    setChunkingSpec(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0B1120] text-slate-100">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-8 px-5 py-3 bg-[#0F172A] border-b border-slate-800">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="text-base font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
        >
          RAGForge
        </a>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-400">
          <button
            type="button"
            onClick={() => {
              setMode('build');
              setMention('@SemuaTim');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'build' ? 'text-cyan-300' : 'hover:text-slate-100'
            }`}
          >
            Diskusi Tim Agen
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('simulate_cs');
              setMention('@Agen4-SimulasiCS');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'simulate_cs' ? 'text-emerald-300' : 'hover:text-slate-100'
            }`}
          >
            Simulasi AI CS
          </button>
          <button
            type="button"
            onClick={() => handleQuickChip('build_all')}
            disabled={isBusy}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
          >
            Bangun MCP
          </button>
          <button
            type="button"
            onClick={handleResetChat}
            disabled={isBusy}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
          >
            Bersihkan Chat
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            disabled={files.length === 0}
            onClick={() => downloadBundleMarkdown(config.projectName, files)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Ekspor Kode (.md)</span>
          </button>
        </div>
      </header>

      {/* 3-Column Chat-First Workspace */}
      <main className="flex-1 flex flex-col lg:flex-row min-h-0">
        <DataConfigColumn
          config={config}
          onChange={setConfig}
          onLoadSample={() =>
            setConfig((prev) => ({ ...prev, sampleData: SAMPLE_TOKO_DAN_SOP }))
          }
          onSendToTeam={handleSendDataToTeam}
          isBusy={isBusy}
          chunkCount={chunks.length}
          chunkingSpec={chunkingSpec}
        />

        <AgentChatColumn
          messages={messages}
          mode={mode}
          onModeChange={setMode}
          mention={mention}
          onMentionChange={setMention}
          activeTypingAgent={activeTypingAgent}
          isBusy={isBusy}
          onSendMessage={handleSendMessage}
          onQuickChip={handleQuickChip}
          onOpenFile={(path) => setSelectedFilePath(path)}
        />

        <CodeFilesColumn
          files={files}
          selectedPath={selectedFilePath}
          onSelectPath={setSelectedFilePath}
          projectName={config.projectName}
        />
      </main>
    </div>
  );
}
