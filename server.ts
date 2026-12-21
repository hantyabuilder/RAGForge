import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  runAgentConversationTurn,
  runCustomerServiceSimulation,
} from './server/agents.ts';
import type { ProviderRequest } from './server/llm.ts';
import type {
  AgentId,
  ChunkingSpec,
  GeneratedFile,
  RetrievedChunk,
  RuntimeStack,
} from './src/types/rag.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.post('/api/chat/agent', async (req, res) => {
  try {
    const body = req.body as {
      agentId?: AgentId;
      userMessage?: string;
      projectName?: string;
      runtime?: RuntimeStack;
      sampleData?: string;
      provider?: ProviderRequest;
      conversationSummary?: string;
      chunkingSpec?: ChunkingSpec | null;
      existingFiles?: GeneratedFile[];
    };

    const validAgents: AgentId[] = ['chunking', 'retrieval', 'mcp', 'auditor'];
    if (!body.agentId || !validAgents.includes(body.agentId)) {
      res.status(400).json({ error: 'agentId tidak valid.' });
      return;
    }

    const userMessage = (body.userMessage || '').trim();
    if (!userMessage) {
      res.status(400).json({ error: 'Pesan pengguna tidak boleh kosong.' });
      return;
    }

    const sampleData = (body.sampleData || '').trim();
    if (!sampleData) {
      res.status(400).json({
        error:
          'Data dokumen perusahaan kosong. Tempel dokumen atau klik "Muat Contoh Data Toko & SOP" di kolom kiri.',
      });
      return;
    }

    const provider: ProviderRequest = {
      mode: body.provider?.mode === 'local' ? 'local' : 'gemini',
      localBaseUrl: body.provider?.localBaseUrl,
      localModel: body.provider?.localModel,
    };

    const result = await runAgentConversationTurn({
      agentId: body.agentId,
      userMessage,
      projectName: (body.projectName || 'cs-toko-rag-mcp').trim().slice(0, 80),
      runtime: body.runtime === 'typescript' ? 'typescript' : 'python',
      sampleData,
      provider,
      conversationSummary: (body.conversationSummary || '').slice(0, 3500),
      chunkingSpec: body.chunkingSpec || null,
      existingFiles: Array.isArray(body.existingFiles) ? body.existingFiles : [],
    });

    res.json({ ok: true, ...result });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Gagal menjalankan giliran agen.';
    console.error('[api/chat/agent]', message);
    res.status(500).json({ error: message });
  }
});

app.post('/api/chat/simulate-cs', async (req, res) => {
  try {
    const body = req.body as {
      question?: string;
      retrievedChunks?: RetrievedChunk[];
      provider?: ProviderRequest;
      systemPrompt?: string;
    };

    const question = (body.question || '').trim();
    if (!question) {
      res.status(400).json({ error: 'Pertanyaan pelanggan tidak boleh kosong.' });
      return;
    }

    const provider: ProviderRequest = {
      mode: body.provider?.mode === 'local' ? 'local' : 'gemini',
      localBaseUrl: body.provider?.localBaseUrl,
      localModel: body.provider?.localModel,
    };

    const result = await runCustomerServiceSimulation({
      provider,
      question,
      retrievedChunks: Array.isArray(body.retrievedChunks)
        ? body.retrievedChunks
        : [],
      systemPrompt: body.systemPrompt,
    });

    res.json({ ok: true, ...result });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Gagal menjalankan simulasi CS.';
    console.error('[api/chat/simulate-cs]', message);
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RAGForge server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
