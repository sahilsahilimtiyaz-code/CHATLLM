import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAutoOptimizedSettings,
  estimateKvCacheMb,
  estimateUnifiedRamMb,
  evaluateMemorySafety,
  groupConversationsByDate,
  recommendTierForHardware,
  splitThinkingContent,
  validateGgufHeader,
} from './hardwareRules';
import type { Conversation, HardwareProfile } from '../types';

test('KV cache quantization significantly cuts memory usage vs FP16', () => {
  const fp16 = estimateKvCacheMb(8192, 3, 'FP16', false);
  const q8 = estimateKvCacheMb(8192, 3, 'Q8_0', false);
  const q4 = estimateKvCacheMb(8192, 3, 'Q4_0', true);

  assert.ok(q8 < fp16 * 0.6, `Expected Q8_0 (${q8}) to be <60% of FP16 (${fp16})`);
  assert.ok(q4 < fp16 * 0.3, `Expected Q4_0+FA (${q4}) to be <30% of FP16 (${fp16})`);
});

test('memory safety classifier flags smooth, tight, and OOM risk accurately', () => {
  const smooth = evaluateMemorySafety(1100, 6200, 1);
  assert.equal(smooth.level, 'smooth');
  assert.equal(smooth.requiresOverride, false);

  const tight = evaluateMemorySafety(3800, 4400, 3);
  assert.equal(tight.level, 'tight');
  assert.equal(tight.requiresOverride, false);

  const oom = evaluateMemorySafety(9200, 4200, 4);
  assert.equal(oom.level, 'oom_risk');
  assert.equal(oom.requiresOverride, true);
});

test('mmap reduces estimated unified RAM compared to non-mmap loading', () => {
  const withMmap = estimateUnifiedRamMb({
    modelSizeMb: 2000,
    tier: 2,
    nCtx: 4096,
    kvCacheType: 'Q8_0',
    flashAttention: true,
    useMmap: true,
    nGpuLayers: 24,
    totalLayers: 28,
  });
  const withoutMmap = estimateUnifiedRamMb({
    modelSizeMb: 2000,
    tier: 2,
    nCtx: 4096,
    kvCacheType: 'Q8_0',
    flashAttention: true,
    useMmap: false,
    nGpuLayers: 24,
    totalLayers: 28,
  });

  assert.ok(withMmap.totalMb < withoutMmap.totalMb);
});

test('GGUF binary header validator accepts valid GGUF v3 and rejects corrupt files', () => {
  const validBytes = new Uint8Array([0x47, 0x47, 0x55, 0x46, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00]);
  const validRes = validateGgufHeader(validBytes);
  assert.equal(validRes.valid, true);
  assert.equal(validRes.version, 3);

  const badMagic = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x03, 0x00, 0x00, 0x00]);
  const badRes = validateGgufHeader(badMagic);
  assert.equal(badRes.valid, false);
  assert.match(badRes.reason ?? '', /Invalid magic bytes/);

  const tiny = new Uint8Array([0x47, 0x47]);
  assert.equal(validateGgufHeader(tiny).valid, false);
});

test('splitThinkingContent handles open streaming blocks and closed blocks', () => {
  const streaming = splitThinkingContent('<think>Analyzing memory constraints...');
  assert.equal(streaming.isThinkingOpen, true);
  assert.equal(streaming.thinking, 'Analyzing memory constraints...');
  assert.equal(streaming.answer, '');

  const completed = splitThinkingContent(
    '<think>Step 1: Verify KV cache.\nStep 2: Offload layers.</think>\nUse Q8_0 KV cache for 8K context.'
  );
  assert.equal(completed.isThinkingOpen, false);
  assert.match(completed.thinking, /Step 1: Verify KV cache/);
  assert.equal(completed.answer, 'Use Q8_0 KV cache for 8K context.');

  const plain = splitThinkingContent('Direct answer without think tags.');
  assert.equal(plain.thinking, '');
  assert.equal(plain.answer, 'Direct answer without think tags.');
});

test('recommendTierForHardware and computeAutoOptimizedSettings respect RAM and thermal state', () => {
  const lowRamPhone: HardwareProfile = {
    platform: 'android',
    deviceModel: 'Pixel 7a',
    socName: 'Google Tensor G2',
    cpuArch: 'arm64-v8a',
    cpuCores: 8,
    primeCores: 4,
    gpuVendor: 'ARM',
    gpuRenderer: 'Mali-G710',
    supportedBackends: ['vulkan', 'opencl', 'cpu'],
    totalRamMb: 6144,
    freeRamMb: 2800,
    usedRamMb: 3344,
    storageFreeGb: 42,
    batteryTempC: 42.5,
    thermalStatus: 'moderate',
    isAndroidBridge: true,
    llamaBackendMode: 'native_llama_cpp',
  };

  assert.equal(recommendTierForHardware(lowRamPhone), 2);
  const tuned = computeAutoOptimizedSettings(lowRamPhone, 32);
  assert.equal(tuned.backend, 'vulkan');
  assert.equal(tuned.kvCacheType, 'Q4_0');
  assert.equal(tuned.nBatch, 256);
  assert.equal(tuned.useMmap, true);
  assert.equal(tuned.nThreads, 4);
});

test('groupConversationsByDate buckets pinned, today, previous 7 days, and older', () => {
  const now = new Date('2026-11-24T12:00:00Z');
  const makeConv = (id: string, updatedAt: string, pinned = false): Conversation => ({
    id,
    title: id,
    folder: 'General',
    pinned,
    modelId: null,
    personaId: null,
    systemPrompt: '',
    params: {
      systemPrompt: '',
      temperature: 0.7,
      topP: 0.9,
      topK: 40,
      minP: 0.05,
      repeatPenalty: 1.1,
      contextLength: 4096,
      seed: -1,
      preset: 'balanced',
    },
    createdAt: updatedAt,
    updatedAt,
  });

  const grouped = groupConversationsByDate(
    [
      makeConv('pin', '2026-11-01T10:00:00Z', true),
      makeConv('today', '2026-11-24T09:30:00Z'),
      makeConv('week', '2026-11-20T15:00:00Z'),
      makeConv('old', '2026-10-15T10:00:00Z'),
    ],
    now
  );

  assert.deepEqual(grouped.pinned.map((c) => c.id), ['pin']);
  assert.deepEqual(grouped.today.map((c) => c.id), ['today']);
  assert.deepEqual(grouped.previous7Days.map((c) => c.id), ['week']);
  assert.deepEqual(grouped.older.map((c) => c.id), ['old']);
});
