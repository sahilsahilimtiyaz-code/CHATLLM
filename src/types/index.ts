export type ModelTier = 1 | 2 | 3 | 4;

export type GpuBackend = 'vulkan' | 'opencl' | 'cpu';

export type KvCacheType = 'FP16' | 'Q8_0' | 'Q4_0';

export type MemorySafetyLevel = 'smooth' | 'tight' | 'oom_risk';

export type SamplingPresetKey = 'fast' | 'balanced' | 'deep_think' | 'coder';

export type ActiveView =
  | 'chat'
  | 'models'
  | 'gpu'
  | 'personas'
  | 'benchmarks'
  | 'android'
  | 'settings';

export interface HardwareProfile {
  platform: 'android' | 'linux' | 'darwin' | 'win32' | 'web';
  deviceModel: string;
  socName: string;
  cpuArch: string;
  cpuCores: number;
  primeCores: number;
  gpuVendor: string;
  gpuRenderer: string;
  supportedBackends: GpuBackend[];
  totalRamMb: number;
  freeRamMb: number;
  usedRamMb: number;
  storageFreeGb: number;
  batteryTempC: number;
  thermalStatus: 'nominal' | 'light' | 'moderate' | 'severe';
  isAndroidBridge: boolean;
  llamaBackendMode: 'native_llama_cpp' | 'local_simulator';
}

export interface GgufQuantOption {
  id: string;
  quant: string;
  filename: string;
  sizeBytes: number;
  sizeGb: number;
  ramRequiredMb: number;
  sha256: string;
  downloadUrl: string;
  recommended?: boolean;
}

export interface ModelCatalogItem {
  id: string;
  name: string;
  repoId: string;
  author: string;
  parameters: string;
  tier: ModelTier;
  tierLabel: string;
  architecture: string;
  contextLength: number;
  layerCount: number;
  supportsReasoning: boolean;
  summary: string;
  capabilities: string[];
  quants: GgufQuantOption[];
  isDownloaded?: boolean;
  downloadedQuant?: string | null;
  localPath?: string | null;
  verifiedSha256?: boolean;
  customImport?: boolean;
}

export interface DownloadTask {
  id: string;
  modelId: string;
  modelName: string;
  quant: string;
  filename: string;
  status: 'queued' | 'downloading' | 'paused' | 'verifying' | 'completed' | 'failed' | 'cancelled';
  bytesDownloaded: number;
  totalBytes: number;
  speedMbps: number;
  etaSeconds: number;
  sha256Verified: boolean;
  error?: string;
}

export interface LoadedModelState {
  modelId: string;
  name: string;
  tier: ModelTier;
  quant: string;
  parameters: string;
  backend: GpuBackend;
  nGpuLayers: number;
  totalLayers: number;
  contextLength: number;
  ramFootprintMb: number;
  supportsReasoning: boolean;
  status: 'idle' | 'loading' | 'ready' | 'error';
  stage?: string;
  progressPct?: number;
  localPath?: string;
}

export interface GpuPerformanceSettings {
  autoOptimize: boolean;
  backend: GpuBackend;
  nGpuLayers: number;
  flashAttention: boolean;
  kvCacheType: KvCacheType;
  useMmap: boolean;
  useMlock: boolean;
  nThreads: number;
  nBatch: number;
  nCtx: number;
  thermalGuardEnabled: boolean;
  thermalLimitC: number;
}

export interface InferenceParams {
  systemPrompt: string;
  temperature: number;
  topP: number;
  topK: number;
  minP: number;
  repeatPenalty: number;
  contextLength: number;
  seed: number;
  preset: SamplingPresetKey;
}

export interface Conversation {
  id: string;
  title: string;
  folder: string;
  pinned: boolean;
  modelId: string | null;
  personaId: string | null;
  systemPrompt: string;
  params: InferenceParams;
  createdAt: string;
  updatedAt: string;
  messageCount?: number;
  snippet?: string;
}

export interface MessageAttachment {
  name: string;
  type: string;
  sizeBytes: number;
  content: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  parentId: string | null;
  role: 'user' | 'assistant' | 'system';
  content: string;
  thinkingContent: string | null;
  thinkingMs: number;
  branchIndex: number;
  siblingCount: number;
  siblingIds: string[];
  attachments: MessageAttachment[];
  tokensPrompt: number;
  tokensGenerated: number;
  tokPerSec: number;
  prefillTokPerSec: number;
  ttftMs: number;
  modelName: string | null;
  createdAt: string;
}

export interface TelemetrySnapshot {
  decodeTokPerSec: number;
  prefillTokPerSec: number;
  ttftMs: number;
  contextUsed: number;
  contextMax: number;
  activeRamMb: number;
  totalRamMb: number;
  deviceTempC: number;
  thermalStatus: 'nominal' | 'light' | 'moderate' | 'severe';
  isGenerating: boolean;
}

export interface Persona {
  id: string;
  name: string;
  category: string;
  description: string;
  systemPrompt: string;
  defaultPreset: SamplingPresetKey;
  createdAt: string;
}

export interface BenchmarkResult {
  id: string;
  modelId: string;
  modelName: string;
  quant: string;
  backend: GpuBackend;
  nGpuLayers: number;
  kvCacheType: KvCacheType;
  flashAttention: boolean;
  promptTokPerSec: number;
  decodeTokPerSec: number;
  ttftMs: number;
  peakRamMb: number;
  endTempC: number;
  createdAt: string;
}
