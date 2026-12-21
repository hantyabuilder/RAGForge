import { GoogleGenAI } from '@google/genai';

export interface ProviderRequest {
  mode: 'gemini' | 'local';
  localBaseUrl?: string;
  localModel?: string;
}

const GEMINI_MODEL = 'gemini-helium';

let cachedGeminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error(
      'GEMINI_API_KEY belum tersedia di server. Silakan periksa konfigurasi Secrets di AI Studio.'
    );
  }
  if (!cachedGeminiClient) {
    cachedGeminiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedGeminiClient;
}

function validateLocalBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      'URL Endpoint Lokal tidak valid. Gunakan format http://localhost:11434/v1 atau http://127.0.0.1:8080/v1.'
    );
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Protokol Endpoint Lokal harus http:// atau https://.');
  }
  return trimmed;
}

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export async function generateStructuredJson<T>(options: {
  provider: ProviderRequest;
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
}): Promise<T> {
  const { provider, systemInstruction, prompt, schema, thinkingLevel = 'low' } = options;

  if (provider.mode === 'local') {
    const baseUrl = validateLocalBaseUrl(provider.localBaseUrl || '');
    const model = (provider.localModel || 'qwen2.5-coder:7b').trim();
    const endpoint = baseUrl.endsWith('/chat/completions')
      ? baseUrl
      : `${baseUrl}/chat/completions`;

    const schemaHint = JSON.stringify(schema, null, 2);
    const localSystem = `${systemInstruction}\n\nWAJIB kembalikan HANYA objek JSON valid (tanpa teks tambahan di luar JSON) yang sesuai dengan skema JSON berikut:\n${schemaHint}`;

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: localSystem },
            { role: 'user', content: prompt },
          ],
          temperature: 0.2,
          response_format: { type: 'json_object' },
        }),
        signal: AbortSignal.timeout(90000),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Koneksi gagal';
      throw new Error(
        `Endpoint lokal (${endpoint}) tidak dapat dijangkau: ${message}. Pastikan llama-server/Ollama aktif dan dapat diakses dari server ini, atau gunakan Gemini API.`
      );
    }

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(
        `Endpoint lokal mengembalikan status ${response.status}: ${errBody.slice(0, 240)}`
      );
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data?.choices?.[0]?.message?.content;
    if (!text) {
      throw new Error('Respons dari endpoint lokal kosong.');
    }
    return JSON.parse(extractJsonObject(text)) as T;
  }

  // Default: Gemini API via Interactions API
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    system_instruction: systemInstruction,
    input: prompt,
    store: false,
    generation_config: {
      thinking_level: thinkingLevel,
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema,
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Gemini API tidak mengembalikan keluaran teks JSON.');
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    return JSON.parse(extractJsonObject(text)) as T;
  }
}

export async function generateText(options: {
  provider: ProviderRequest;
  systemInstruction: string;
  prompt: string;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
}): Promise<string> {
  const { provider, systemInstruction, prompt, thinkingLevel = 'low' } = options;

  if (provider.mode === 'local') {
    const baseUrl = validateLocalBaseUrl(provider.localBaseUrl || '');
    const model = (provider.localModel || 'qwen2.5-coder:7b').trim();
    const endpoint = baseUrl.endsWith('/chat/completions')
      ? baseUrl
      : `${baseUrl}/chat/completions`;

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: prompt },
          ],
          temperature: 0.1,
        }),
        signal: AbortSignal.timeout(60000),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Koneksi gagal';
      throw new Error(
        `Endpoint lokal (${endpoint}) tidak dapat dijangkau: ${message}. Pastikan server lokal aktif atau beralih ke Gemini API.`
      );
    }

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(
        `Endpoint lokal mengembalikan status ${response.status}: ${errBody.slice(0, 240)}`
      );
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data?.choices?.[0]?.message?.content?.trim() || '';
  }

  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    system_instruction: systemInstruction,
    input: prompt,
    store: false,
    generation_config: {
      thinking_level: thinkingLevel,
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Gemini API tidak mengembalikan respons teks.');
  }
  return text;
}
