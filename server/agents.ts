import type {
  AgentId,
  ChunkingSpec,
  GeneratedFile,
  RetrievedChunk,
  RuntimeStack,
} from '../src/types/rag.ts';
import { generateStructuredJson, generateText, type ProviderRequest } from './llm.ts';

function runtimeLabel(runtime: RuntimeStack): string {
  return runtime === 'python'
    ? 'Python FastMCP + SQLite (sqlite-vec + FTS5 BM25)'
    : 'TypeScript Node.js + SQLite FTS5 / Vectra';
}

function fileExt(runtime: RuntimeStack): 'py' | 'ts' {
  return runtime === 'python' ? 'py' : 'ts';
}

export interface AgentTurnPayload {
  agentId: AgentId;
  userMessage: string;
  projectName: string;
  runtime: RuntimeStack;
  sampleData: string;
  provider: ProviderRequest;
  conversationSummary: string;
  chunkingSpec?: ChunkingSpec | null;
  existingFiles: GeneratedFile[];
  retrievedChunks?: RetrievedChunk[];
  isBuildAll?: boolean;
}

export interface AgentTurnResponse {
  agentId: AgentId;
  reply: string;
  metaSummary?: string;
  chunkingSpec?: ChunkingSpec;
  files: GeneratedFile[];
  grounded?: boolean;
}

const FILE_ARRAY_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      path: { type: 'string' },
      language: { type: 'string' },
      description: { type: 'string' },
      content: { type: 'string' },
    },
    required: ['path', 'language', 'description', 'content'],
  },
};

export async function runAgentConversationTurn(
  payload: AgentTurnPayload
): Promise<AgentTurnResponse> {
  const {
    agentId,
    userMessage,
    projectName,
    runtime,
    sampleData,
    provider,
    conversationSummary,
    chunkingSpec,
    existingFiles,
    retrievedChunks = [],
  } = payload;

  const ext = fileExt(runtime);
  const trimmedSample = sampleData.slice(0, 5500);
  const existingFileContext = existingFiles
    .map((f) => `=== ${f.path} (${f.language}) ===\n${f.content.slice(0, 4500)}`)
    .join('\n\n');

  if (agentId === 'chunking') {
    const schema = {
      type: 'object',
      properties: {
        reply: { type: 'string' },
        metaSummary: { type: 'string' },
        chunkSize: { type: 'integer' },
        chunkOverlap: { type: 'integer' },
        unit: { type: 'string', enum: ['karakter', 'token'] },
        recommendedEmbedding: { type: 'string' },
        vectorDimensions: { type: 'integer' },
        metadataFields: { type: 'array', items: { type: 'string' } },
      },
      required: [
        'reply',
        'metaSummary',
        'chunkSize',
        'chunkOverlap',
        'unit',
        'recommendedEmbedding',
        'vectorDimensions',
        'metadataFields',
      ],
    };

    const res = await generateStructuredJson<{
      reply: string;
      metaSummary: string;
      chunkSize: number;
      chunkOverlap: number;
      unit: 'karakter' | 'token';
      recommendedEmbedding: string;
      vectorDimensions: number;
      metadataFields: string[];
    }>({
      provider,
      systemInstruction:
        'Anda adalah @Agen1-Chunking (Document Chunking & Indexing Strategist) yang sedang berdiskusi langsung di dalam chatbox tim engineering bersama pengguna dan agen lain (@Agen2-Database, @Agen3-MCPServer, @Agen4-SimulasiCS). Balas dalam Bahasa Indonesia yang ringkas, komunikatif, teknis, dan jelas (format poin-poin singkat bila perlu). Analisis data perusahaan pengguna lalu rekomendasikan chunk size, overlap, metadata filter, dan model embedding ringan (seperti nomic-embed-text atau bge-m3). Akhiri dengan satu kalimat serah terima singkat ke @Agen2-Database.',
      prompt: `Proyek: ${projectName}
Runtime: ${runtimeLabel(runtime)}
Permintaan Pengguna: ${userMessage}

Riwayat Diskusi Singkat:
${conversationSummary || '(Awal diskusi)'}

Dokumen Perusahaan Pengguna:
"""
${trimmedSample}
"""`,
      schema,
      thinkingLevel: 'low',
    });

    return {
      agentId: 'chunking',
      reply: res.reply,
      metaSummary: res.metaSummary,
      chunkingSpec: {
        chunkSize: res.chunkSize,
        chunkOverlap: res.chunkOverlap,
        unit: res.unit,
        recommendedEmbedding: res.recommendedEmbedding,
        vectorDimensions: res.vectorDimensions,
        metadataFields: res.metadataFields,
      },
      files: [],
    };
  }

  if (agentId === 'retrieval') {
    const schema = {
      type: 'object',
      properties: {
        reply: { type: 'string' },
        metaSummary: { type: 'string' },
        files: FILE_ARRAY_SCHEMA,
      },
      required: ['reply', 'metaSummary', 'files'],
    };

    const res = await generateStructuredJson<{
      reply: string;
      metaSummary: string;
      files: Array<Omit<GeneratedFile, 'agentId'>>;
    }>({
      provider,
      systemInstruction:
        'Anda adalah @Agen2-Database (Hybrid Retrieval & SQLite-vec Engineer) di dalam chatbox tim engineering. Jawab dalam Bahasa Indonesia yang ramah-teknis dan ringkas: jelaskan keputusan database (default SQLite FTS5 + vector lokal, atau ikuti instruksi pengguna misalnya pindah ke PostgreSQL pgvector!), mekanisme hybrid search (BM25 + Semantic + RRF), lalu hasilkan kode sumber LENGKAP tanpa placeholder untuk `ingest.' +
        ext +
        '` dan `retriever.' +
        ext +
        '`. Akhiri reply dengan serah terima singkat ke @Agen3-MCPServer jika relevan.',
      prompt: `Proyek: ${projectName}
Runtime Target: ${runtimeLabel(runtime)}
Permintaan Pengguna: ${userMessage}

Spesifikasi @Agen1-Chunking:
${JSON.stringify(chunkingSpec || { chunkSize: 520, chunkOverlap: 90, unit: 'karakter', recommendedEmbedding: 'bge-m3', vectorDimensions: 1024, metadataFields: ['sku', 'category', 'section'] }, null, 2)}

Riwayat Diskusi Singkat:
${conversationSummary || '(Belum ada riwayat)'}

Dokumen Contoh Pengguna (referensi parser):
"""
${trimmedSample.slice(0, 2200)}
"""

File Kode Saat Ini (jika sedang revisi):
${existingFileContext || '(Belum ada file)'}

Hasilkan file \`ingest.${ext}\` dan \`retriever.${ext}\` lengkap yang mendukung fungsi pencarian hibrida (\`hybrid_search\` / \`hybridSearch\`), \`get_document_by_id\` / \`getDocumentById\`, dan \`list_categories\` / \`listCategories\`. Jika pengguna meminta mengubah database (misal PostgreSQL pgvector), sesuaikan skema tabel, ekstensi, query SQL, dan driver di kedua file tersebut.`,
      schema,
      thinkingLevel: 'low',
    });

    return {
      agentId: 'retrieval',
      reply: res.reply,
      metaSummary: res.metaSummary,
      files: res.files.map((f) => ({
        ...f,
        agentId: 'retrieval' as const,
        updatedAt: Date.now(),
      })),
    };
  }

  if (agentId === 'mcp') {
    const schema = {
      type: 'object',
      properties: {
        reply: { type: 'string' },
        metaSummary: { type: 'string' },
        files: FILE_ARRAY_SCHEMA,
      },
      required: ['reply', 'metaSummary', 'files'],
    };

    const res = await generateStructuredJson<{
      reply: string;
      metaSummary: string;
      files: Array<Omit<GeneratedFile, 'agentId'>>;
    }>({
      provider,
      systemInstruction:
        'Anda adalah @Agen3-MCPServer (Agentic RAG Tool & MCP Server Wrapper) di dalam chatbox tim engineering. Jawab singkat dan jelas dalam Bahasa Indonesia, lalu tulis kode lengkap tanpa placeholder untuk membungkus retriever dari @Agen2-Database menjadi MCP Server (stdio & HTTP) dengan tool `search_knowledge_base`, `get_document_by_id`, dan `list_categories`, serta wrapper OpenAI-compatible Function Calling untuk llama-server / Ollama.',
      prompt: `Proyek: ${projectName}
Runtime Target: ${runtimeLabel(runtime)}
Permintaan Pengguna: ${userMessage}

Riwayat Diskusi Singkat:
${conversationSummary || '(Belum ada riwayat)'}

File Kode Saat Ini (rujukan import & fungsi retriever):
${existingFileContext || '(Belum ada file)'}

Hasilkan file lengkap berikut di array "files":
1. \`rag_mcp_server.${ext}\` (MCP Server stdio + HTTP serta helper OpenAI function calling untuk llama-server/Ollama)
2. \`tool_schemas.json\` (skema JSON OpenAI-compatible untuk 3 tool)
3. \`${runtime === 'python' ? 'requirements.txt' : 'package.json'}\`
4. \`README.md\` (panduan singkat instalasi, ingest, jalankan MCP stdio/HTTP, dan sambungkan ke llama-server / Ollama dalam Bahasa Indonesia).`,
      schema,
      thinkingLevel: 'low',
    });

    return {
      agentId: 'mcp',
      reply: res.reply,
      metaSummary: res.metaSummary,
      files: res.files.map((f) => ({
        ...f,
        agentId: 'mcp' as const,
        updatedAt: Date.now(),
      })),
    };
  }

  // Agen 4: Auditor & Build-mode Eval Generator
  const schema = {
    type: 'object',
    properties: {
      reply: { type: 'string' },
      metaSummary: { type: 'string' },
      files: FILE_ARRAY_SCHEMA,
    },
    required: ['reply', 'metaSummary', 'files'],
  };

  const res = await generateStructuredJson<{
    reply: string;
    metaSummary: string;
    files: Array<Omit<GeneratedFile, 'agentId'>>;
  }>({
    provider,
    systemInstruction:
      'Anda adalah @Agen4-SimulasiCS (RAG Simulator & Anti-Hallucination Auditor) di dalam chatbox tim engineering. Jawab dalam Bahasa Indonesia yang tajam dan praktis: soroti potensi halusinasi berdasarkan isi dokumen pengguna (misalnya pertanyaan stok ukuran yang kosong, harga, ongkir luar pulau, atau produk yang tidak dijual), susun System Prompt ketat bagi AI Customer Service, dan hasilkan skrip evaluasi `eval_rag.' +
      ext +
      '` lengkap berisi 10 pasangan uji (termasuk kasus anti-halusinasi) serta `system_prompt.md`.',
    prompt: `Proyek: ${projectName}
Runtime Target: ${runtimeLabel(runtime)}
Permintaan Pengguna: ${userMessage}

Riwayat Diskusi Singkat:
${conversationSummary || '(Belum ada riwayat)'}

Dokumen Perusahaan Pengguna:
"""
${trimmedSample}
"""

Hasilkan file:
1. \`eval_rag.${ext}\` — skrip pengujian lengkap 10 pasangan pertanyaan & kunci jawaban nyata dari dokumen di atas (minimal 2 pertanyaan anti-halusinasi yang jawabannya tidak ada di dokumen).
2. \`system_prompt.md\` — System Prompt anti-halusinasi ketat untuk AI Customer Service + panduan eskalasi.`,
    schema,
    thinkingLevel: 'low',
  });

  return {
    agentId: 'auditor',
    reply: res.reply,
    metaSummary: res.metaSummary,
    files: res.files.map((f) => ({
      ...f,
      agentId: 'auditor' as const,
      updatedAt: Date.now(),
    })),
  };
}

export async function runCustomerServiceSimulation(options: {
  provider: ProviderRequest;
  question: string;
  retrievedChunks: RetrievedChunk[];
  systemPrompt?: string;
}): Promise<{ reply: string; grounded: boolean; metaSummary: string }> {
  const { provider, question, retrievedChunks, systemPrompt } = options;

  const hasStrongEvidence = retrievedChunks.some(
    (r) => r.bm25Score > 0.08 || r.semanticScore > 0.14
  );

  const contextBlock =
    retrievedChunks.length > 0
      ? retrievedChunks
          .map(
            (r, i) =>
              `[${i + 1}] ID: ${r.chunk.id} | Kategori: ${r.chunk.category}${r.chunk.sku ? ` | SKU: ${r.chunk.sku}` : ''} | BM25: ${r.bm25Score.toFixed(2)} | RRF: ${r.rrfScore.toFixed(4)}\n${r.chunk.text}`
          )
          .join('\n\n---\n\n')
      : '(Hasil search_knowledge_base kosong — tidak ada dokumen relevan.)';

  const strictSystem =
    systemPrompt?.trim() ||
    `Anda adalah @Agen4-SimulasiCS, AI Customer Service yang sangat disiplin dan anti-halusinasi.
ATURAN WAJIB:
1. Anda baru saja memanggil tool \`search_knowledge_base\`. Jawab HANYA menggunakan fakta yang tertulis eksplisit di HASIL TOOL di bawah.
2. DILARANG KERAS menebak/mengarang harga, ongkir, stok ukuran, promo, atau garansi di luar teks hasil tool.
3. Jika data tidak ditemukan (atau stok habis), sampaikan jujur dan jelas beserta rujukan ID dokumen jika ada. Jika sama sekali tidak tercantum, tolak dengan sopan dan arahkan ke CS manusia.
4. Cantumkan referensi singkat seperti [doc_001] atau kode SKU terkait.
5. Gunakan Bahasa Indonesia yang ramah, ringkas, dan akurat.`;

  const prompt = `HASIL TOOL search_knowledge_base:
${contextBlock}

PERTANYAAN PELANGGAN:
${question}

Berikan jawaban Customer Service berdasarkan bukti di atas.`;

  const reply = await generateText({
    provider,
    systemInstruction: strictSystem,
    prompt,
    thinkingLevel: 'low',
  });

  const refusalWords = [
    'tidak ditemukan',
    'tidak tersedia',
    'tidak tercantum',
    'belum tersedia',
    'tidak ada informasi',
    'tidak menjual',
    'hubungi cs',
    'customer service manusia',
    'habis',
  ];
  const mentionsRefusal = refusalWords.some((w) => reply.toLowerCase().includes(w));
  const grounded = hasStrongEvidence || mentionsRefusal;

  return {
    reply,
    grounded,
    metaSummary: grounded
      ? `${retrievedChunks.length} chunk dirujuk · Terverifikasi terhadap dokumen`
      : 'Bukti lemah · Periksa ambang batas retrieval',
  };
}
