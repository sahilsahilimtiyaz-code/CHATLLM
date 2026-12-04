import React from 'react';
import { Cpu, Flame, ShieldCheck, Zap } from 'lucide-react';
import type {
  GpuBackend,
  GpuPerformanceSettings,
  HardwareProfile,
  KvCacheType,
  LoadedModelState,
} from '../types';
import {
  computeAutoOptimizedSettings,
  estimateUnifiedRamMb,
  formatMbToGb,
} from '../lib/hardwareRules';

interface GpuStudioViewProps {
  settings: GpuPerformanceSettings;
  hardware: HardwareProfile | null;
  loadedModel: LoadedModelState | null;
  onSaveSettings: (next: GpuPerformanceSettings) => Promise<void>;
}

export const GpuStudioView: React.FC<GpuStudioViewProps> = ({
  settings,
  hardware,
  loadedModel,
  onSaveSettings,
}) => {
  const totalLayers = loadedModel?.totalLayers ?? 32;
  const modelSizeMb = loadedModel ? Math.round(loadedModel.ramFootprintMb * 0.72) : 2048;

  const estimate = estimateUnifiedRamMb({
    modelSizeMb,
    tier: loadedModel?.tier ?? 2,
    nCtx: settings.nCtx,
    kvCacheType: settings.kvCacheType,
    flashAttention: settings.flashAttention,
    useMmap: settings.useMmap,
    nGpuLayers: settings.backend === 'cpu' ? 0 : settings.nGpuLayers,
    totalLayers,
  });

  const totalRamMb = hardware?.totalRamMb ?? 8192;
  const freeRamMb = hardware?.freeRamMb ?? 4800;
  const usedPct = Math.min(100, Math.round((estimate.totalMb / totalRamMb) * 100));
  const weightsPct = Math.min(100, Math.round((estimate.weightsMb / totalRamMb) * 100));
  const kvPct = Math.min(100 - weightsPct, Math.round((estimate.kvCacheMb / totalRamMb) * 100));

  const update = (patch: Partial<GpuPerformanceSettings>) => {
    void onSaveSettings({ ...settings, autoOptimize: false, ...patch });
  };

  const handleToggleAuto = () => {
    if (!settings.autoOptimize && hardware) {
      void onSaveSettings(computeAutoOptimizedSettings(hardware, totalLayers));
    } else {
      void onSaveSettings({ ...settings, autoOptimize: !settings.autoOptimize });
    }
  };

  const backends: Array<{ id: GpuBackend; label: string; desc: string }> = [
    { id: 'vulkan', label: 'Vulkan GPU', desc: 'Adreno 6xx/7xx & Mali-G7xx compute' },
    { id: 'opencl', label: 'OpenCL', desc: 'Fallback mobile GPU kernels' },
    { id: 'cpu', label: 'ARM64 CPU (NEON)', desc: 'Multi-threaded CPU only' },
  ];

  const kvTypes: Array<{ id: KvCacheType; label: string; note: string }> = [
    { id: 'FP16', label: 'FP16 (Full)', note: '100% KV memory' },
    { id: 'Q8_0', label: 'Q8_0 (Balanced)', note: '~48% less RAM' },
    { id: 'Q4_0', label: 'Q4_0 (Max Context)', note: '~72% less RAM' },
  ];

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden smooth-scroll px-4 sm:px-8 py-5 sm:py-6 pb-safe">
      <div className="max-w-4xl mx-auto space-y-5 sm:space-y-6 min-w-0">
        {/* Header + Auto-Optimize Switch */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
              GPU &amp; Thermal Performance Studio
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-400">
              Configure Vulkan/OpenCL layer offloading, KV-cache quantization, prime-core pinning, and thermal limits.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoOptimize}
            onClick={handleToggleAuto}
            className={`tap-press min-h-[44px] px-4 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              settings.autoOptimize
                ? 'bg-cyan-500/18 border-cyan-500/40 text-cyan-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                : 'studio-surface text-slate-300 hover:text-white'
            }`}
          >
            <Zap className="w-4 h-4 text-cyan-400" />
            Auto-Optimize for My Phone: {settings.autoOptimize ? 'On' : 'Off'}
          </button>
        </div>

        {/* Live Unified Memory Footprint Bar */}
        <section className="rounded-2xl studio-surface p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-white">
              Estimated Unified RAM / VRAM Consumption
            </h2>
            <span className="font-mono text-xs tabular-nums text-cyan-300">
              {formatMbToGb(estimate.totalMb)} projected ({usedPct}% of {formatMbToGb(totalRamMb)} total)
            </span>
          </div>

          <div className="h-3 w-full rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)] overflow-hidden flex">
            <div
              className="h-full bg-cyan-400 transition-all duration-300"
              style={{ width: `${weightsPct}%` }}
              title={`Model Weights: ${estimate.weightsMb} MB`}
            />
            <div
              className="h-full bg-emerald-400 transition-all duration-300"
              style={{ width: `${kvPct}%` }}
              title={`KV Cache: ${estimate.kvCacheMb} MB`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono tabular-nums text-slate-400">
            <span>Weights: {formatMbToGb(estimate.weightsMb)}</span>
            <span>
              KV Cache ({settings.kvCacheType}): {estimate.kvCacheMb} MB
            </span>
            <span>Compute Buffers: {estimate.runtimeOverheadMb} MB</span>
            <span>Current Free RAM: {formatMbToGb(freeRamMb)}</span>
          </div>
        </section>

        {/* Mobile GPU Backend Selector */}
        <section className="rounded-2xl studio-surface p-5 space-y-4">
          <h2 className="font-display text-sm font-semibold text-white">
            Compute Acceleration Backend
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {backends.map((b) => {
              const active = settings.backend === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() =>
                    update({
                      backend: b.id,
                      nGpuLayers:
                        b.id === 'cpu' ? 0 : Math.max(16, settings.nGpuLayers || totalLayers),
                    })
                  }
                  className={`tap-press p-3.5 rounded-xl border text-left cursor-pointer ${
                    active
                      ? 'bg-cyan-500/14 border-cyan-500/45 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                      : 'bg-[var(--bg-inset)] border-[var(--border-default)] text-slate-300 hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="text-sm font-semibold">{b.label}</div>
                  <div className="mt-1 text-xs text-slate-400">{b.desc}</div>
                </button>
              );
            })}
          </div>

          {/* n_gpu_layers Slider */}
          <div className="pt-2">
            <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
              <label htmlFor="ngl-slider" className="font-medium text-slate-200 min-w-0 truncate">
                GPU Layer Offloading (-ngl)
              </label>
              <span className="font-mono tabular-nums text-cyan-300 whitespace-nowrap shrink-0">
                {settings.backend === 'cpu'
                  ? '0 (CPU Only)'
                  : `${Math.min(totalLayers, settings.nGpuLayers)} / ${totalLayers} layers`}
              </span>
            </div>
            <input
              id="ngl-slider"
              type="range"
              min={0}
              max={totalLayers}
              step={1}
              disabled={settings.backend === 'cpu'}
              value={settings.backend === 'cpu' ? 0 : Math.min(totalLayers, settings.nGpuLayers)}
              onChange={(e) => update({ nGpuLayers: Number(e.target.value) })}
              className="w-full"
            />
          </div>
        </section>

        {/* Memory & KV-Cache Optimizations */}
        <section className="rounded-2xl studio-surface p-5 space-y-5">
          <h2 className="font-display text-sm font-semibold text-white">
            Memory &amp; Speed Optimizations
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              role="switch"
              aria-checked={settings.flashAttention}
              onClick={() => {
                const nextFlash = !settings.flashAttention;
                update({
                  flashAttention: nextFlash,
                  kvCacheType:
                    !nextFlash && settings.kvCacheType !== 'FP16' ? 'FP16' : settings.kvCacheType,
                });
              }}
              className="tap-press p-3.5 rounded-xl bg-[var(--bg-inset)] hover:bg-[var(--bg-elevated)] border border-[var(--border-default)] flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div>
                <div className="text-sm font-medium text-white">Flash Attention</div>
                <div className="text-xs text-slate-400">Reduces memory bandwidth &amp; boosts decode</div>
              </div>
              <span
                className={`text-xs font-mono font-semibold ${
                  settings.flashAttention ? 'text-emerald-400' : 'text-slate-500'
                }`}
              >
                {settings.flashAttention ? 'On' : 'Off'}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={settings.useMmap}
              onClick={() => update({ useMmap: !settings.useMmap })}
              className="tap-press p-3.5 rounded-xl bg-[var(--bg-inset)] hover:bg-[var(--bg-elevated)] border border-[var(--border-default)] flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div>
                <div className="text-sm font-medium text-white">mmap Direct Flash Loading</div>
                <div className="text-xs text-slate-400">Streams weights from UFS storage safely</div>
              </div>
              <span
                className={`text-xs font-mono font-semibold ${
                  settings.useMmap ? 'text-emerald-400' : 'text-slate-500'
                }`}
              >
                {settings.useMmap ? 'On' : 'Off'}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={settings.useMlock}
              onClick={() => update({ useMlock: !settings.useMlock })}
              className="tap-press p-3.5 rounded-xl bg-[var(--bg-inset)] hover:bg-[var(--bg-elevated)] border border-[var(--border-default)] flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div>
                <div className="text-sm font-medium text-white">mlock Pin Weights</div>
                <div className="text-xs text-slate-400">Prevent OS swap (12GB+ RAM devices)</div>
              </div>
              <span
                className={`text-xs font-mono font-semibold ${
                  settings.useMlock ? 'text-cyan-300' : 'text-slate-500'
                }`}
              >
                {settings.useMlock ? 'On' : 'Off'}
              </span>
            </button>

            <div>
              <label htmlFor="kv-quant-select" className="block text-xs font-medium text-slate-300 mb-1.5">
                KV-Cache Quantization
              </label>
              <select
                id="kv-quant-select"
                value={settings.kvCacheType}
                onChange={(e) => {
                  const nextKv = e.target.value as KvCacheType;
                  update({
                    kvCacheType: nextKv,
                    flashAttention: nextKv !== 'FP16' ? true : settings.flashAttention,
                  });
                }}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-default)] text-xs font-mono text-white"
              >
                {kvTypes.map((kv) => (
                  <option key={kv.id} value={kv.id}>
                    {kv.label} — {kv.note}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Prime Core Thread Pinning, Batch, Context */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-white/[0.06]">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="threads-slider" className="text-slate-300 font-medium">
                  Prime Core Threads (n_threads)
                </label>
                <span className="font-mono tabular-nums text-cyan-300">{settings.nThreads}</span>
              </div>
              <input
                id="threads-slider"
                type="range"
                min={1}
                max={hardware?.cpuCores ?? 8}
                step={1}
                value={settings.nThreads}
                onChange={(e) => update({ nThreads: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor="nbatch-select" className="block text-xs font-medium text-slate-300 mb-1">
                Prompt Batch Size (n_batch)
              </label>
              <select
                id="nbatch-select"
                value={settings.nBatch}
                onChange={(e) => update({ nBatch: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-default)] text-xs font-mono text-white"
              >
                <option value={128}>128 (Low Thermal)</option>
                <option value={256}>256 (Mobile Balanced)</option>
                <option value={512}>512 (Recommended)</option>
                <option value={1024}>1024 (Fast Prefill)</option>
                <option value={2048}>2048 (Workstation)</option>
              </select>
            </div>

            <div>
              <label htmlFor="nctx-select" className="block text-xs font-medium text-slate-300 mb-1">
                Context Window (n_ctx)
              </label>
              <select
                id="nctx-select"
                value={settings.nCtx}
                onChange={(e) => update({ nCtx: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-default)] text-xs font-mono text-white"
              >
                <option value={2048}>2,048 tokens</option>
                <option value={4096}>4,096 tokens</option>
                <option value={8192}>8,192 tokens</option>
                <option value={16384}>16,384 tokens</option>
                <option value={32768}>32,768 tokens</option>
              </select>
            </div>
          </div>
        </section>

        {/* Thermal Throttling Guard */}
        <section className="rounded-2xl studio-surface p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Flame className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-sm font-semibold text-white">
                Thermal Throttling Guard
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Monitors Android PowerManager thermal status; caps batch size if SoC exceeds{' '}
                <span className="font-mono text-slate-200">{settings.thermalLimitC}°C</span>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="w-28">
              <label htmlFor="thermal-limit" className="sr-only">
                Thermal threshold in Celsius
              </label>
              <input
                id="thermal-limit"
                type="range"
                min={39}
                max={46}
                step={0.5}
                value={settings.thermalLimitC}
                onChange={(e) => update({ thermalLimitC: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.thermalGuardEnabled}
              onClick={() => update({ thermalGuardEnabled: !settings.thermalGuardEnabled })}
              className={`tap-press min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                settings.thermalGuardEnabled
                  ? 'bg-emerald-500/14 border-emerald-500/30 text-emerald-300'
                  : 'bg-[var(--bg-inset)] border-[var(--border-default)] text-slate-400'
              }`}
            >
              {settings.thermalGuardEnabled ? 'Guard Active' : 'Disabled'}
            </button>
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Settings persist automatically to local SQLite3 storage.</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Cpu className="w-4 h-4 text-slate-500 shrink-0" />
            <span>Changes take effect immediately on active &amp; subsequent model loads.</span>
          </span>
        </div>
      </div>
    </div>
  );
};
