import type {
  Conversation,
  GpuBackend,
  GpuPerformanceSettings,
  HardwareProfile,
  InferenceParams,
  KvCacheType,
  LoadedModelState,
  MemorySafetyLevel,
  ModelCatalogItem,
  ModelTier,
  SamplingPresetKey,
} from '../types';

export interface MemorySafetyEvaluation {
  level: MemorySafetyLevel;
  label: string;
  shortLabel: string;
  estimatedTotalMb: number;
  kvCacheMb: number;
  headroomMb: number;
  headroomRatio: number;
  requiresOverride: boolean;
}

/**
 * Estimates KV-cache memory consumption in MB for a given context length,
 * parameter tier, KV quantization precision, and Flash Attention state.
 */
export function estimateKvCacheMb(
  nCtx: number,
  tier: ModelTier,
  kvCacheType: KvCacheType,
  flashAttention: boolean
): number {
  const basePer1kTokensMb: Record<ModelTier, number> = {
    1: 28,
    2: 56,
    3: 128,
    4: 224,
  };
  const precisionMultiplier: Record<KvCacheType, number> = {
    FP16: 1.0,
    Q8_0: 0.52,
    Q4_0: 0.28,
  };
  const flashFactor = flashAttention ? 0.84 : 1.0;
  const raw = (nCtx / 1024) * basePer1kTokensMb[tier] * precisionMultiplier[kvCacheType] * flashFactor;
  return Math.max(24, Math.round(raw));
}

/**
 * Estimates total unified RAM/VRAM usage in MB when loading a model with
 * the specified GPU/memory configuration.
 */
export function estimateUnifiedRamMb(params: {
  modelSizeMb: number;
  tier: ModelTier;
  nCtx: number;
  kvCacheType: KvCacheType;
  flashAttention: boolean;
  useMmap: boolean;
  nGpuLayers: number;
  totalLayers: number;
}): { totalMb: number; weightsMb: number; kvCacheMb: number; runtimeOverheadMb: number } {
  const kvCacheMb = estimateKvCacheMb(params.nCtx, params.tier, params.kvCacheType, params.flashAttention);
  // mmap streams directly from UFS flash and keeps resident working set tighter
  const mmapFactor = params.useMmap ? 1.04 : 1.32;
  const gpuRatio = params.totalLayers > 0 ? Math.min(1, params.nGpuLayers / params.totalLayers) : 0;
  // Vulkan/OpenCL command buffers add modest unified memory overhead
  const runtimeOverheadMb = Math.round(140 + gpuRatio * 180);
  const weightsMb = Math.round(params.modelSizeMb * mmapFactor);
  return {
    totalMb: weightsMb + kvCacheMb + runtimeOverheadMb,
    weightsMb,
    kvCacheMb,
    runtimeOverheadMb,
  };
}

/**
 * Evaluates real-time Android / device memory safety against currently free RAM.
 * - Smooth on Your Phone (GPU Ready): fits in free RAM with >= 25% headroom
 * - Tight Fit (Close Background Apps): fits in free RAM (or <= 95% of free RAM)
 * - Risk of Android OOM Crash: exceeds safe free RAM budget
 */
export function evaluateMemorySafety(
  modelSizeMb: number,
  freeRamMb: number,
  tier: ModelTier,
  nCtx = 4096,
  kvCacheType: KvCacheType = 'Q8_0',
  flashAttention = true
): MemorySafetyEvaluation {
  const estimate = estimateUnifiedRamMb({
    modelSizeMb,
    tier,
    nCtx,
    kvCacheType,
    flashAttention,
    useMmap: true,
    nGpuLayers: 24,
    totalLayers: 32,
  });

  const headroomMb = freeRamMb - estimate.totalMb;
  const headroomRatio = freeRamMb > 0 ? headroomMb / freeRamMb : -1;

  if (headroomRatio >= 0.25 && headroomMb >= 700) {
    return {
      level: 'smooth',
      label: 'Smooth on Your Phone (GPU Ready)',
      shortLabel: 'Smooth (GPU Ready)',
      estimatedTotalMb: estimate.totalMb,
      kvCacheMb: estimate.kvCacheMb,
      headroomMb,
      headroomRatio,
      requiresOverride: false,
    };
  }

  if (headroomMb >= -350 && estimate.totalMb <= freeRamMb * 1.08) {
    return {
      level: 'tight',
      label: 'Tight Fit (Close Background Apps)',
      shortLabel: 'Tight Fit',
      estimatedTotalMb: estimate.totalMb,
      kvCacheMb: estimate.kvCacheMb,
      headroomMb,
      headroomRatio,
      requiresOverride: false,
    };
  }

  return {
    level: 'oom_risk',
    label: 'Risk of Android OOM Crash',
    shortLabel: 'OOM Risk',
    estimatedTotalMb: estimate.totalMb,
    kvCacheMb: estimate.kvCacheMb,
    headroomMb,
    headroomRatio,
    requiresOverride: true,
  };
}

/**
 * Recommends the highest safe model tier (1-4) for the detected hardware profile.
 */
export function recommendTierForHardware(profile: Pick<HardwareProfile, 'totalRamMb' | 'freeRamMb'>): ModelTier {
  if (profile.totalRamMb >= 15000 && profile.freeRamMb >= 8500) return 4;
  if (profile.totalRamMb >= 7800 && profile.freeRamMb >= 4800) return 3;
  if (profile.totalRamMb >= 5800 && profile.freeRamMb >= 2600) return 2;
  return 1;
}

/**
 * Auto-computes optimal GPU/CPU performance settings for the detected hardware.
 */
export function computeAutoOptimizedSettings(
  profile: HardwareProfile,
  totalLayers = 32
): GpuPerformanceSettings {
  const preferredBackend: GpuBackend = profile.supportedBackends.includes('vulkan')
    ? 'vulkan'
    : profile.supportedBackends.includes('opencl')
    ? 'opencl'
    : 'cpu';

  const isLowRam = profile.freeRamMb < 3500;
  const isMidRam = profile.freeRamMb >= 3500 && profile.freeRamMb < 6500;
  const isWarm = profile.batteryTempC >= 41;

  const nGpuLayers =
    preferredBackend === 'cpu'
      ? 0
      : isLowRam
      ? Math.max(8, Math.round(totalLayers * 0.5))
      : isMidRam
      ? Math.round(totalLayers * 0.85)
      : totalLayers;

  const flashAttention = preferredBackend !== 'cpu';
  const kvCacheType: KvCacheType = !flashAttention
    ? 'FP16'
    : isLowRam
    ? 'Q4_0'
    : isMidRam
    ? 'Q8_0'
    : 'Q8_0';

  return {
    autoOptimize: true,
    backend: preferredBackend,
    nGpuLayers,
    flashAttention,
    kvCacheType,
    useMmap: true,
    useMlock: !isLowRam && profile.freeRamMb >= 8000,
    nThreads: Math.max(2, Math.min(profile.primeCores || 4, Math.max(4, Math.floor(profile.cpuCores / 2)))),
    nBatch: isWarm ? 256 : isLowRam ? 256 : 512,
    nCtx: isLowRam ? 4096 : 8192,
    thermalGuardEnabled: true,
    thermalLimitC: 43,
  };
}

/**
 * Validates binary GGUF file magic bytes ("GGUF" = 0x47, 0x47, 0x55, 0x46)
 * and extracts GGUF format version (v2 or v3).
 */
export function validateGgufHeader(bytes: Uint8Array): {
  valid: boolean;
  version: number | null;
  reason?: string;
} {
  if (!bytes || bytes.length < 8) {
    return { valid: false, version: null, reason: 'File is too small to contain a valid GGUF header (minimum 8 bytes).' };
  }
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== 'GGUF') {
    return {
      valid: false,
      version: null,
      reason: `Invalid magic bytes "${magic.replace(/[^\x20-\x7E]/g, '?')}". Expected "GGUF" (0x46554747).`,
    };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(4, true);
  if (version < 1 || version > 5) {
    return {
      valid: false,
      version,
      reason: `Unsupported GGUF schema version v${version}. Expected v2 or v3.`,
    };
  }
  return { valid: true, version };
}

/**
 * Parses `<think>...</think>` blocks from streaming or completed assistant output.
 */
export function splitThinkingContent(rawText: string): {
  thinking: string;
  answer: string;
  isThinkingOpen: boolean;
} {
  const openIdx = rawText.indexOf('<think>');
  if (openIdx === -1) {
    return { thinking: '', answer: rawText, isThinkingOpen: false };
  }

  const closeIdx = rawText.indexOf('</think>', openIdx + 7);
  if (closeIdx === -1) {
    return {
      thinking: rawText.slice(openIdx + 7).trimStart(),
      answer: rawText.slice(0, openIdx).trim(),
      isThinkingOpen: true,
    };
  }

  const before = rawText.slice(0, openIdx).trim();
  const thinking = rawText.slice(openIdx + 7, closeIdx).trim();
  const after = rawText.slice(closeIdx + 8).trimStart();
  return {
    thinking,
    answer: before ? `${before}\n\n${after}` : after,
    isThinkingOpen: false,
  };
}

/**
 * Returns predefined sampling presets for the bottom composer selector.
 */
export function getSamplingPreset(preset: SamplingPresetKey, currentSystemPrompt?: string): InferenceParams {
  const basePrompt =
    currentSystemPrompt ??
    'You are PocketLLM, a concise, accurate, offline-first local AI assistant running directly on device. Format code cleanly and show step-by-step reasoning when helpful.';

  switch (preset) {
    case 'fast':
      return {
        systemPrompt: basePrompt,
        temperature: 0.45,
        topP: 0.85,
        topK: 30,
        minP: 0.08,
        repeatPenalty: 1.08,
        contextLength: 4096,
        seed: -1,
        preset: 'fast',
      };
    case 'coder':
      return {
        systemPrompt:
          currentSystemPrompt ??
          'You are an expert systems and mobile software engineer. Provide clean, production-ready code with clear edge-case handling and minimal fluff.',
        temperature: 0.2,
        topP: 0.9,
        topK: 40,
        minP: 0.05,
        repeatPenalty: 1.05,
        contextLength: 8192,
        seed: 42,
        preset: 'coder',
      };
    case 'deep_think':
      return {
        systemPrompt:
          currentSystemPrompt ??
          'Think systematically inside <think>...</think> tags before giving a clear, verified final answer.',
        temperature: 0.6,
        topP: 0.95,
        topK: 50,
        minP: 0.04,
        repeatPenalty: 1.1,
        contextLength: 8192,
        seed: -1,
        preset: 'deep_think',
      };
    case 'balanced':
    default:
      return {
        systemPrompt: basePrompt,
        temperature: 0.7,
        topP: 0.9,
        topK: 40,
        minP: 0.05,
        repeatPenalty: 1.1,
        contextLength: 8192,
        seed: -1,
        preset: 'balanced',
      };
  }
}

/**
 * Groups conversations into Pinned, Today, Previous 7 Days, and Older buckets.
 */
export function groupConversationsByDate(
  conversations: Conversation[],
  now = new Date()
): {
  pinned: Conversation[];
  today: Conversation[];
  previous7Days: Conversation[];
  older: Conversation[];
} {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const sevenDaysAgo = startOfToday - 7 * 24 * 60 * 60 * 1000;

  const pinned: Conversation[] = [];
  const today: Conversation[] = [];
  const previous7Days: Conversation[] = [];
  const older: Conversation[] = [];

  for (const conv of conversations) {
    if (conv.pinned) {
      pinned.push(conv);
      continue;
    }
    const ts = new Date(conv.updatedAt).getTime();
    if (ts >= startOfToday) {
      today.push(conv);
    } else if (ts >= sevenDaysAgo) {
      previous7Days.push(conv);
    } else {
      older.push(conv);
    }
  }

  return { pinned, today, previous7Days, older };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val >= 100 || idx === 0 ? val.toFixed(0) : val.toFixed(2)} ${units[idx]}`;
}

export function formatMbToGb(mb: number): string {
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(1)} GB`;
  }
  return `${Math.round(mb)} MB`;
}

export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--';
  if (seconds < 60) return `${Math.ceil(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.ceil(seconds % 60);
  return `${mins}m ${secs}s`;
}

/**
 * Checks whether a loaded model is truly initialized and ready for inference.
 */
export function isModelReady(loadedModel: LoadedModelState | null | undefined): boolean {
  return Boolean(loadedModel && loadedModel.status === 'ready');
}

/**
 * Resolves the most appropriate quantization tag for a catalog model.
 */
export function resolvePreferredQuant(model: ModelCatalogItem, selectedQuant?: string): string {
  if (selectedQuant && model.quants.some((q) => q.quant === selectedQuant)) {
    return selectedQuant;
  }
  if (model.downloadedQuant && model.quants.some((q) => q.quant === model.downloadedQuant)) {
    return model.downloadedQuant;
  }
  return model.quants.find((q) => q.recommended)?.quant || model.quants[0]?.quant || 'Q4_K_M';
}

/**
 * Separates downloaded (on-device) models from downloadable catalog models,
 * keeping the currently loaded model first in the downloaded list.
 */
export function partitionCatalogModels(
  models: ModelCatalogItem[],
  activeModelId?: string | null
): { downloaded: ModelCatalogItem[]; available: ModelCatalogItem[] } {
  const downloaded: ModelCatalogItem[] = [];
  const available: ModelCatalogItem[] = [];

  for (const m of models) {
    if (m.isDownloaded) {
      downloaded.push(m);
    } else {
      available.push(m);
    }
  }

  downloaded.sort((a, b) => {
    if (activeModelId) {
      if (a.id === activeModelId && b.id !== activeModelId) return -1;
      if (b.id === activeModelId && a.id !== activeModelId) return 1;
    }
    return a.tier - b.tier;
  });

  return { downloaded, available };
}

/**
 * Selects the safest on-device downloaded model to auto-load or suggest when chat
 * starts with no model currently active in RAM.
 */
export function pickAutoLoadCandidate(
  models: ModelCatalogItem[],
  freeRamMb: number,
  gpuSettings?: Pick<GpuPerformanceSettings, 'nCtx' | 'kvCacheType' | 'flashAttention'> | null
): { model: ModelCatalogItem; quant: string; requiresOverride: boolean } | null {
  const downloaded = models.filter((m) => m.isDownloaded);
  if (downloaded.length === 0) return null;

  const evaluated = downloaded.map((model) => {
    const quant = resolvePreferredQuant(model);
    const qObj = model.quants.find((q) => q.quant === quant) ?? model.quants[0];
    const sizeMb = Math.round((qObj?.sizeBytes ?? 800 * 1024 * 1024) / (1024 * 1024));
    const safety = evaluateMemorySafety(
      sizeMb,
      freeRamMb,
      model.tier,
      gpuSettings?.nCtx ?? 4096,
      gpuSettings?.kvCacheType ?? 'Q8_0',
      gpuSettings?.flashAttention ?? true
    );
    return { model, quant, safety };
  });

  const safePick =
    evaluated.find((e) => e.safety.level === 'smooth') ??
    evaluated.find((e) => e.safety.level === 'tight') ??
    evaluated[0];

  return {
    model: safePick.model,
    quant: safePick.quant,
    requiresOverride: safePick.safety.requiresOverride,
  };
}

