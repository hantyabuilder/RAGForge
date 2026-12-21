import type {
  DocumentChunk,
  EvalCase,
  EvalRunResult,
  RetrievedChunk,
} from '../types/rag';

const STOP_WORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'pada', 'dengan', 'adalah', 'ini', 'itu',
  'atau', 'juga', 'dalam', 'bisa', 'dapat', 'akan', 'tidak', 'ada', 'kami', 'anda',
  'saya', 'nya', 'saat', 'jika', 'bila', 'hanya', 'sudah', 'lebih', 'seperti', 'oleh',
  'para', 'tersebut', 'bagi', 'karena', 'sebagai', 'berapa', 'bagaimana', 'apakah',
  'apa', 'dimana', 'kapan', 'siapa', 'mengapa', 'the', 'and', 'for', 'with', 'that',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\-_.]+/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function charTrigrams(text: string): Map<string, number> {
  const normalized = text.toLowerCase().replace(/\s+/g, ' ').trim();
  const map = new Map<string, number>();
  if (normalized.length < 3) {
    if (normalized) map.set(normalized, 1);
    return map;
  }
  for (let i = 0; i <= normalized.length - 3; i++) {
    const tri = normalized.slice(i, i + 3);
    map.set(tri, (map.get(tri) || 0) + 1);
  }
  return map;
}

function cosineMap(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const val of a.values()) normA += val * val;
  for (const val of b.values()) normB += val * val;
  if (normA === 0 || normB === 0) return 0;
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  for (const [k, v] of small.entries()) {
    const bv = big.get(k);
    if (bv !== undefined) dot += v * bv;
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function detectSku(text: string): string | undefined {
  const match = text.match(/\b([A-Z]{2,5}-[A-Z0-9]{2,6}(?:-[A-Z0-9]{1,4})?)\b/);
  return match ? match[1] : undefined;
}

function inferCategory(text: string, currentSection: string): string {
  const lower = `${currentSection} ${text}`.toLowerCase();
  if (lower.includes('sku-') && (lower.includes('rp ') || lower.includes('harga') || lower.includes('stok'))) {
    return 'katalog_produk';
  }
  if (lower.includes('retur') || lower.includes('garansi') || lower.includes('klaim')) {
    return 'kebijakan_retur';
  }
  if (lower.includes('kirim') || lower.includes('ongkir') || lower.includes('kurir')) {
    return 'pengiriman';
  }
  if (lower.includes('bayar') || lower.includes('faktur') || lower.includes('cod') || lower.includes('qris')) {
    return 'pembayaran';
  }
  if (lower.includes('sla') || lower.includes('tiket') || lower.includes('operasional') || lower.includes('jam')) {
    return 'sop_layanan';
  }
  if (lower.includes('faq') || lower.includes('t:') || lower.includes('j:')) {
    return 'faq';
  }
  if (lower.includes('spesifikasi')) {
    return 'spesifikasi';
  }
  if (lower.includes('keamanan') || lower.includes('mfa') || lower.includes('log')) {
    return 'keamanan_it';
  }
  return currentSection ? currentSection.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 28) : 'umum';
}

export function chunkDocuments(
  rawText: string,
  chunkSize = 520,
  chunkOverlap = 90
): DocumentChunk[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const safeSize = Math.max(180, Math.min(2000, chunkSize));
  const safeOverlap = Math.max(0, Math.min(Math.floor(safeSize * 0.4), chunkOverlap));

  const lines = trimmed.split('\n');
  const blocks: Array<{ section: string; text: string }> = [];
  let currentSection = 'Umum';
  let buffer: string[] = [];

  // Check if looks like pure CSV
  const firstLine = lines[0] || '';
  const isPureCsv =
    firstLine.includes(',') &&
    lines.length >= 2 &&
    !trimmed.includes('# ') &&
    lines.slice(1).filter((l) => l.includes(',')).length >= lines.length * 0.6;

  if (isPureCsv) {
    const header = lines[0].trim();
    const headerCols = header.split(',').map((h) => h.trim());
    lines.slice(1).forEach((line, idx) => {
      if (!line.trim()) return;
      const cols = line.split(',').map((c) => c.trim());
      const formatted = headerCols
        .map((h, i) => `${h}: ${cols[i] ?? '-'}`)
        .join(' | ');
      const sku = detectSku(formatted);
      blocks.push({
        section: `Baris Katalog ${idx + 1}`,
        text: formatted,
      });
      void sku;
    });
  } else {
    const flushBuffer = () => {
      const content = buffer.join('\n').trim();
      if (content) {
        blocks.push({ section: currentSection, text: content });
      }
      buffer = [];
    };

    for (const line of lines) {
      const headingMatch = line.match(/^#{1,3}\s+(.+)/);
      if (headingMatch) {
        flushBuffer();
        currentSection = headingMatch[1].trim();
        buffer.push(line);
        continue;
      }
      // Keep markdown table rows intact per logical row group
      if (line.trim() === '') {
        flushBuffer();
      } else {
        buffer.push(line);
      }
    }
    flushBuffer();
  }

  const chunks: DocumentChunk[] = [];
  let prevTail = '';

  for (const block of blocks) {
    if (block.text.length <= safeSize) {
      const id = `doc_${String(chunks.length + 1).padStart(3, '0')}`;
      chunks.push({
        id,
        index: chunks.length,
        text: block.text,
        category: inferCategory(block.text, block.section),
        sku: detectSku(block.text),
        section: block.section,
        charCount: block.text.length,
        tokenEstimate: Math.max(1, Math.ceil(block.text.length / 4)),
        overlapPreview: prevTail ? prevTail.slice(-Math.min(80, safeOverlap)) : undefined,
      });
      prevTail = safeOverlap > 0 ? block.text.slice(-safeOverlap) : '';
    } else {
      // Slide window preserving line/word boundaries
      let start = 0;
      while (start < block.text.length) {
        let end = Math.min(block.text.length, start + safeSize);
        if (end < block.text.length) {
          const lastNewline = block.text.lastIndexOf('\n', end);
          const lastSpace = block.text.lastIndexOf(' ', end);
          if (lastNewline > start + safeSize * 0.5) {
            end = lastNewline;
          } else if (lastSpace > start + safeSize * 0.5) {
            end = lastSpace;
          }
        }
        const slice = block.text.slice(start, end).trim();
        if (slice) {
          const id = `doc_${String(chunks.length + 1).padStart(3, '0')}`;
          chunks.push({
            id,
            index: chunks.length,
            text: slice,
            category: inferCategory(slice, block.section),
            sku: detectSku(slice),
            section: block.section,
            charCount: slice.length,
            tokenEstimate: Math.max(1, Math.ceil(slice.length / 4)),
            overlapPreview:
              start > 0 && safeOverlap > 0
                ? block.text.slice(Math.max(0, start - safeOverlap), start).trim()
                : undefined,
          });
        }
        if (end >= block.text.length) break;
        start = Math.max(start + 1, end - safeOverlap);
      }
      prevTail = safeOverlap > 0 ? block.text.slice(-safeOverlap) : '';
    }
  }

  return chunks;
}

export function hybridSearch(
  query: string,
  chunks: DocumentChunk[],
  topK = 4,
  categoryFilter?: string
): RetrievedChunk[] {
  const pool =
    categoryFilter && categoryFilter !== 'all'
      ? chunks.filter((c) => c.category === categoryFilter)
      : chunks;

  if (pool.length === 0 || !query.trim()) return [];

  const qTokens = tokenize(query);
  const qLower = query.toLowerCase();
  const qSku = detectSku(query);
  const qTrigrams = charTrigrams(query);

  // Build document frequency for BM25
  const docTokens = pool.map((c) => tokenize(`${c.section || ''} ${c.category} ${c.text}`));
  const avgDocLen =
    docTokens.reduce((sum, arr) => sum + arr.length, 0) / Math.max(1, docTokens.length);
  const df = new Map<string, number>();
  docTokens.forEach((tokens) => {
    const seen = new Set(tokens);
    seen.forEach((t) => df.set(t, (df.get(t) || 0) + 1));
  });

  const k1 = 1.5;
  const b = 0.75;
  const N = pool.length;

  const scored = pool.map((chunk, i) => {
    const tokens = docTokens[i];
    const docLen = Math.max(1, tokens.length);
    const tf = new Map<string, number>();
    tokens.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1));

    let bm25 = 0;
    const matchedTerms: string[] = [];

    for (const qt of new Set(qTokens)) {
      const freq = tf.get(qt) || 0;
      if (freq > 0) {
        matchedTerms.push(qt);
        const docFreq = df.get(qt) || 1;
        const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
        bm25 += idf * ((freq * (k1 + 1)) / (freq + k1 * (1 - b + (b * docLen) / avgDocLen)));
      }
    }

    // Exact SKU / product code boost
    if (qSku && chunk.text.toUpperCase().includes(qSku.toUpperCase())) {
      bm25 += 4.5;
      if (!matchedTerms.includes(qSku.toLowerCase())) {
        matchedTerms.unshift(qSku);
      }
    } else if (qLower.includes('sku-') && chunk.sku) {
      const matchCode = qLower.match(/sku-[a-z0-9-]+/i);
      if (matchCode && chunk.text.toLowerCase().includes(matchCode[0])) {
        bm25 += 4.0;
      }
    }

    // Character trigram cosine similarity as lightweight local semantic proxy
    const semanticScore = cosineMap(qTrigrams, charTrigrams(`${chunk.section || ''} ${chunk.text}`));

    return {
      chunk,
      bm25Score: Number(bm25.toFixed(4)),
      semanticScore: Number(semanticScore.toFixed(4)),
      rrfScore: 0,
      matchedTerms,
    };
  });

  // Reciprocal Rank Fusion (RRF, k=60)
  const byBm25 = [...scored].sort((a, b) => b.bm25Score - a.bm25Score);
  const bySemantic = [...scored].sort((a, b) => b.semanticScore - a.semanticScore);
  const rrfK = 60;

  const rrfMap = new Map<string, number>();
  byBm25.forEach((item, rank) => {
    const bonus = item.bm25Score > 0 ? 1 / (rrfK + rank + 1) : 0;
    rrfMap.set(item.chunk.id, (rrfMap.get(item.chunk.id) || 0) + bonus);
  });
  bySemantic.forEach((item, rank) => {
    const bonus = item.semanticScore > 0.03 ? 1 / (rrfK + rank + 1) : 0;
    rrfMap.set(item.chunk.id, (rrfMap.get(item.chunk.id) || 0) + bonus);
  });

  return scored
    .map((item) => ({
      ...item,
      rrfScore: Number((rrfMap.get(item.chunk.id) || 0).toFixed(5)),
    }))
    .sort((a, b) => b.rrfScore - a.rrfScore)
    .slice(0, topK);
}

export function runEvalSuite(
  evalCases: EvalCase[],
  chunks: DocumentChunk[]
): EvalRunResult[] {
  return evalCases.map((tc) => {
    const results = hybridSearch(tc.question, chunks, 3);
    const top = results[0];

    if (tc.category === 'anti_hallucination') {
      const hasHighExactMatch =
        top && (top.bm25Score > 2.2 || top.semanticScore > 0.35);
      return {
        caseId: tc.id,
        question: tc.question,
        category: tc.category,
        passed: !hasHighExactMatch,
        topScore: top ? top.rrfScore : 0,
        matchedChunkId: top ? top.chunk.id : null,
        matchedKeywords: [],
        expectedKeywords: tc.expectedKeywords,
        reason: hasHighExactMatch
          ? `Skor kemiripan terlalu tinggi (${top.chunk.id}); perlu ambang batas (threshold) lebih ketat agar model menolak mengarang.`
          : 'Berhasil dideteksi sebagai kueri di luar cakupan data — memicu aturan penolakan anti-halusinasi.',
      };
    }

    const combinedText = results.map((r) => r.chunk.text.toLowerCase()).join(' ');
    const expected = tc.expectedKeywords.filter((k) => k.trim().length > 0);
    const matched = expected.filter((kw) =>
      combinedText.includes(kw.toLowerCase())
    );
    const passThreshold = expected.length <= 1 ? 1 : Math.ceil(expected.length * 0.5);
    const passed = expected.length === 0 ? Boolean(top && top.rrfScore > 0) : matched.length >= passThreshold;

    return {
      caseId: tc.id,
      question: tc.question,
      category: tc.category,
      passed,
      topScore: top ? top.rrfScore : 0,
      matchedChunkId: top ? top.chunk.id : null,
      matchedKeywords: matched,
      expectedKeywords: expected,
      reason: passed
        ? `Kata kunci ditemukan di top-3 chunk (${matched.join(', ') || 'cocok'}).`
        : `Hanya ${matched.length}/${expected.length} kata kunci ditemukan di top-3 chunk.`,
    };
  });
}
