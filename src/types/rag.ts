export type RuntimeStack = 'python' | 'typescript';

export type ProviderMode = 'gemini' | 'local';

export interface LlmProviderConfig {
  mode: ProviderMode;
  localBaseUrl: string;
  localModel: string;
}

export type AgentId = 'chunking' | 'retrieval' | 'mcp' | 'auditor';

export type MentionTarget =
  | '@SemuaTim'
  | '@Agen1-Chunking'
  | '@Agen2-Database'
  | '@Agen3-MCPServer'
  | '@Agen4-SimulasiCS';

export type ChatWorkspaceMode = 'build' | 'simulate_cs';

export interface ProjectConfig {
  projectName: string;
  runtime: RuntimeStack;
  sampleData: string;
  provider: LlmProviderConfig;
}

export interface GeneratedFile {
  path: string;
  language: string;
  description: string;
  content: string;
  agentId: AgentId;
  updatedAt?: number;
}

export interface DocumentChunk {
  id: string;
  index: number;
  text: string;
  category: string;
  sku?: string;
  section?: string;
  charCount: number;
  tokenEstimate: number;
  overlapPreview?: string;
}

export interface RetrievedChunk {
  chunk: DocumentChunk;
  bm25Score: number;
  semanticScore: number;
  rrfScore: number;
  matchedTerms: string[];
}

export interface EvalCase {
  id: number;
  question: string;
  expectedAnswer: string;
  expectedKeywords: string[];
  category: 'factual' | 'code_price' | 'policy' | 'anti_hallucination';
}

export interface ToolCallTrace {
  toolName: 'search_knowledge_base' | 'list_categories' | 'get_document_by_id';
  arguments: Record<string, unknown>;
  resultsCount: number;
  chunks: RetrievedChunk[];
  grounded: boolean;
}

export interface WorkspaceMessage {
  id: string;
  sender: 'user' | AgentId;
  senderLabel: string;
  mention?: MentionTarget;
  mode: ChatWorkspaceMode;
  content: string;
  timestamp: number;
  filePaths?: string[];
  toolCall?: ToolCallTrace;
  metaSummary?: string;
  error?: boolean;
}

export interface ChunkingSpec {
  chunkSize: number;
  chunkOverlap: number;
  unit: string;
  recommendedEmbedding: string;
  vectorDimensions: number;
  metadataFields: string[];
}

export interface EvalRunResult {
  caseId: number;
  question: string;
  category: EvalCase['category'];
  passed: boolean;
  topScore: number;
  matchedChunkId: string | null;
  matchedKeywords: string[];
  expectedKeywords: string[];
  reason: string;
}
