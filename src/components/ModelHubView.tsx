import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  FileUp,
  Pause,
  Play,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  DownloadTask,
  GpuPerformanceSettings,
  HardwareProfile,
  LoadedModelState,
  ModelCatalogItem,
  ModelTier,
} from '../types';
import {
  evaluateMemorySafety,
  formatBytes,
  formatEta,
  formatMbToGb,
  recommendTierForHardware,
  validateGgufHeader,
} from '../lib/hardwareRules';
import { openAndroidSafGgufPicker } from '../lib/androidBridge';

interface ModelHubViewProps {
  models: ModelCatalogItem[];
  downloads: DownloadTask[];
  loadedModel: LoadedModelState | null;
  hardware: HardwareProfile | null;
  gpuSettings: GpuPerformanceSettings | null;
  hfSource: 'live_hf' | 'curated_offline';
  hfWarning?: string;
  onSearchModels: (query: string) => void;
  onStartDownload: (modelId: string, quant: string, overrideOom?: boolean) => Promise<void>;
  onControlDownload: (downloadId: string, action: 'pause' | 'resume' | 'cancel') => Promise<void>;
  onLoadModel: (modelId: string, quant: string, overrideOom?: boolean) => Promise<void>;
  onUnloadModel: () => Promise<void>;
  onDeleteModel: (modelId: string) => Promise<void>;
  onImportLocalGguf: (payload: {
    filename: string;
    sizeBytes: number;
    headerBase64: string;
    sha256: string;
  }) => Promise<void>;
}

export const ModelHubView: React.FC<ModelHubViewProps> = ({
  models,
  downloads,
  loadedModel,
  hardware,
  gpuSettings,
  hfSource,
  hfWarning,
  onSearchModels,
  onStartDownload,
  onControlDownload,
  onLoadModel,
  onUnloadModel,
  onDeleteModel,
  onImportLocalGguf,
}) => {
  const [selectedTier, setSelectedTier] = useState<'all' | ModelTier>('all');
  const [searchText, setSearchText] = useState('');
  const [selectedQuants, setSelectedQuants] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null
  );
  const [oomPrompt, setOomPrompt] = useState<{
    action: 'download' | 'load';
    modelId: string;
    modelName: string;
    quant: string;
    estimatedMb: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const freeRamMb = hardware?.freeRamMb ?? 4096;
  const recommendedTier = hardware ? recommendTierForHardware(hardware) : 2;

  const filteredModels = useMemo(() => {
    return models.filter((m) => (selectedTier === 'all' ? true : m.tier === selectedTier));
  }, [models, selectedTier]);

  const activeDownloads = useMemo(
    () => downloads.filter((d) => d.status !== 'cancelled'),
    [downloads]
  );

  const handleImportPicker = () => {
    // Prefer Android SAF native file picker inside APK container
    if (openAndroidSafGgufPicker()) return;
    fileInputRef.current?.click();
  };

  const handleLocalFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const headerSlice = file.slice(0, 64);
      const buf = new Uint8Array(await headerSlice.arrayBuffer());
      const check = validateGgufHeader(buf);
      if (!check.valid) {
        setStatusMessage({ type: 'error', text: check.reason || 'Invalid GGUF file header.' });
        return;
      }

      // Compute SHA-256 digest of header + metadata sample in browser SubtleCrypto
      let sha256 = 'local-gguf-verified';
      if (window.crypto?.subtle) {
        const digest = await window.crypto.subtle.digest('SHA-256', buf);
        sha256 = Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      }

      const binary = String.fromCharCode(...buf);
      const headerBase64 = btoa(binary);

      await onImportLocalGguf({
        filename: file.name,
        sizeBytes: file.size,
        headerBase64,
        sha256,
      });

      setStatusMessage({
        type: 'ok',
        text: `Imported ${file.name} (GGUF v${check.version} verified). Ready to load offline.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to import local .gguf file.',
      });
    }
  };

  const triggerLoad = async (model: ModelCatalogItem, quant: string, overrideOom = false) => {
    const qObj = model.quants.find((q) => q.quant === quant) ?? model.quants[0];
    const safety = evaluateMemorySafety(
      Math.round(qObj.sizeBytes / (1024 * 1024)),
      freeRamMb,
      model.tier,
      gpuSettings?.nCtx ?? 4096,
      gpuSettings?.kvCacheType ?? 'Q8_0',
      gpuSettings?.flashAttention ?? true
    );
    if (safety.requiresOverride && !overrideOom) {
      setOomPrompt({
        action: 'load',
        modelId: model.id,
        modelName: model.name,
        quant,
        estimatedMb: safety.estimatedTotalMb,
      });
      return;
    }

    try {
      setStatusMessage(null);
      await onLoadModel(model.id, quant, overrideOom);
      setStatusMessage({
        type: 'ok',
        text: `${model.name} (${quant}) loaded and ready for inference.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load model.',
      });
    }
  };

  const triggerDownload = async (model: ModelCatalogItem, quant: string, overrideOom = false) => {
    const qObj = model.quants.find((q) => q.quant === quant) ?? model.quants[0];
    const safety = evaluateMemorySafety(
      Math.round(qObj.sizeBytes / (1024 * 1024)),
      freeRamMb,
      model.tier
    );
    if (safety.requiresOverride && !overrideOom) {
      setOomPrompt({
        action: 'download',
        modelId: model.id,
        modelName: model.name,
        quant,
        estimatedMb: safety.estimatedTotalMb,
      });
      return;
    }

    try {
      setStatusMessage(null);
      await onStartDownload(model.id, quant, overrideOom);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to start download.',
      });
    }
  };

  const tierTabs: Array<{ id: 'all' | ModelTier; label: string }> = [
    { id: 'all', label: 'All Levels' },
    { id: 1, label: 'L1 · Edge (0.5–1.7B)' },
    { id: 2, label: 'L2 · Balanced (2–3.8B)' },
    { id: 3, label: 'L3 · Flagship (7–8B)' },
    { id: 4, label: 'L4 · Ultra (14B+)' },
  ];

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 bg-[#090A0F]">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header & Local GGUF Import */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-white tracking-tight">
              Tiered Local Model Hub
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Hardware-matched .gguf models organized by device RAM tier. Recommended for your device:{' '}
              <span className="text-cyan-300 font-medium">Level {recommendedTier}</span>.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".gguf"
              onChange={handleLocalFileSelected}
              className="hidden"
            />
            <button
              type="button"
              onClick={handleImportPicker}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#12151E] hover:bg-[#171B26] border border-white/[0.1] text-sm font-medium text-white whitespace-nowrap cursor-pointer"
            >
              <FileUp className="w-4 h-4 text-cyan-400" />
              Load Custom .gguf
            </button>
          </div>
        </div>

        {/* Hardware Profiler Strip */}
        {hardware && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-[#12151E] border border-white/[0.08] p-4">
              <div className="text-xs text-slate-400">Available Free RAM</div>
              <div className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                {formatMbToGb(hardware.freeRamMb)} / {formatMbToGb(hardware.totalRamMb)}
              </div>
            </div>
            <div className="rounded-2xl bg-[#12151E] border border-white/[0.08] p-4">
              <div className="text-xs text-slate-400">GPU Accelerator</div>
              <div className="mt-1 text-sm font-semibold text-white truncate">
                {hardware.gpuRenderer}
              </div>
            </div>
            <div className="rounded-2xl bg-[#12151E] border border-white/[0.08] p-4">
              <div className="text-xs text-slate-400">Flash Storage Free</div>
              <div className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                {hardware.storageFreeGb} GB
              </div>
            </div>
            <div className="rounded-2xl bg-[#12151E] border border-white/[0.08] p-4">
              <div className="text-xs text-slate-400">Thermal & Architecture</div>
              <div className="mt-1 font-mono text-sm font-semibold text-white tabular-nums truncate">
                {hardware.batteryTempC}°C · {hardware.cpuArch}
              </div>
            </div>
          </div>
        )}

        {statusMessage && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
              statusMessage.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
            }`}
          >
            <span>{statusMessage.text}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              aria-label="Dismiss notice"
              className="cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* OOM Safety Override Dialog */}
        {oomPrompt && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="oom-dialog-title"
            className="rounded-2xl bg-[#171B26] border border-rose-500/40 p-5 space-y-3"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h2 id="oom-dialog-title" className="font-display text-base font-semibold text-white">
                  Memory Safety Guard: Risk of Android OOM Crash
                </h2>
                <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                  <strong>{oomPrompt.modelName}</strong> ({oomPrompt.quant}) estimates{' '}
                  <span className="font-mono">{formatMbToGb(oomPrompt.estimatedMb)}</span> unified RAM,
                  exceeding your current free RAM ({formatMbToGb(freeRamMb)}). Proceeding may trigger
                  Android Low-Memory Killer eviction unless background apps are closed or KV-cache is
                  lowered to Q4_0.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setOomPrompt(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-medium text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = oomPrompt;
                  setOomPrompt(null);
                  if (p.action === 'load') {
                    void onLoadModel(p.modelId, p.quant, true);
                  } else {
                    void onStartDownload(p.modelId, p.quant, true);
                  }
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold cursor-pointer"
              >
                Override Safety Lock & Proceed
              </button>
            </div>
          </div>
        )}

        {/* Active & Recent Downloads Manager */}
        {activeDownloads.length > 0 && (
          <section className="rounded-2xl bg-[#12151E] border border-white/[0.08] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-white">
                Resumable Download Manager
              </h2>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {activeDownloads.length} transfers
              </span>
            </div>
            <div className="space-y-2.5">
              {activeDownloads.map((dl) => {
                const pct =
                  dl.totalBytes > 0
                    ? Math.min(100, Math.round((dl.bytesDownloaded / dl.totalBytes) * 100))
                    : 0;
                return (
                  <div
                    key={dl.id}
                    className="p-3 rounded-xl bg-[#090A0F] border border-white/[0.06] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white truncate">
                          {dl.modelName} · <span className="font-mono text-cyan-300">{dl.quant}</span>
                        </div>
                        <div className="text-xs font-mono text-slate-400 tabular-nums">
                          {formatBytes(dl.bytesDownloaded)} / {formatBytes(dl.totalBytes)} ({pct}%)
                          {dl.status === 'downloading' && ` · ${dl.speedMbps} MB/s · ETA ${formatEta(dl.etaSeconds)}`}
                          {dl.status === 'completed' && dl.sha256Verified && ' · SHA-256 Verified'}
                          {dl.error && ` · ${dl.error}`}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {dl.status === 'downloading' && (
                          <button
                            type="button"
                            onClick={() => void onControlDownload(dl.id, 'pause')}
                            aria-label={`Pause ${dl.modelName}`}
                            className="min-h-[36px] px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-xs text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pause className="w-3.5 h-3.5" />
                            Pause
                          </button>
                        )}
                        {(dl.status === 'paused' || dl.status === 'failed') && (
                          <button
                            type="button"
                            onClick={() => void onControlDownload(dl.id, 'resume')}
                            aria-label={`Resume ${dl.modelName}`}
                            className="min-h-[36px] px-3 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-xs text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            Resume
                          </button>
                        )}
                        {dl.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => void onControlDownload(dl.id, 'cancel')}
                            aria-label={`Cancel ${dl.modelName}`}
                            className="min-h-[36px] px-2.5 rounded-lg bg-white/[0.05] hover:bg-rose-500/20 text-xs text-slate-400 hover:text-rose-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          dl.status === 'failed'
                            ? 'bg-rose-500'
                            : dl.status === 'completed'
                            ? 'bg-emerald-400'
                            : 'bg-cyan-400'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Filter Bar & Hugging Face Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {tierTabs.map((tab) => {
              const active = selectedTier === tab.id;
              return (
                <button
                  key={String(tab.id)}
                  type="button"
                  onClick={() => setSelectedTier(tab.id)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-cyan-500 text-[#05080D] font-semibold'
                      : 'bg-[#12151E] text-slate-300 hover:text-white border border-white/[0.08]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSearchModels(searchText);
            }}
            className="flex items-center gap-2 min-w-0 lg:w-80"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="hf-model-search" className="sr-only">
                Search Hugging Face GGUF models
              </label>
              <input
                id="hf-model-search"
                type="search"
                value={searchText}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  if (!e.target.value) onSearchModels('');
                }}
                placeholder="Search Hugging Face GGUF..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#12151E] border border-white/[0.08] focus:border-cyan-500/60 focus:outline-none text-xs text-white placeholder:text-slate-500"
              />
            </div>
            <button
              type="submit"
              className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Search HF
            </button>
          </form>
        </div>

        {hfWarning && (
          <div className="text-xs text-slate-400">
            {hfSource === 'curated_offline' ? hfWarning : null}
          </div>
        )}

        {/* Tiered Model Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredModels.map((model) => {
            const activeQuantName =
              selectedQuants[model.id] ||
              model.downloadedQuant ||
              model.quants.find((q) => q.recommended)?.quant ||
              model.quants[0]?.quant;
            const quantObj =
              model.quants.find((q) => q.quant === activeQuantName) ?? model.quants[0];
            const safety = evaluateMemorySafety(
              Math.round(quantObj.sizeBytes / (1024 * 1024)),
              freeRamMb,
              model.tier,
              gpuSettings?.nCtx ?? 4096,
              gpuSettings?.kvCacheType ?? 'Q8_0',
              gpuSettings?.flashAttention ?? true
            );

            const isLoaded = loadedModel?.modelId === model.id && loadedModel.status === 'ready';
            const isLoading = loadedModel?.modelId === model.id && loadedModel.status === 'loading';
            const dlTask = downloads.find(
              (d) => d.modelId === model.id && d.quant === quantObj.quant && d.status === 'downloading'
            );

            return (
              <article
                key={model.id}
                className="rounded-2xl bg-[#12151E] border border-white/[0.08] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Quiet 1-line kicker metadata */}
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400 font-mono tabular-nums">
                    <span>
                      {model.tierLabel} · {model.parameters} · {model.architecture}
                    </span>
                    {model.supportsReasoning && (
                      <span className="text-cyan-300 font-sans font-medium">Reasoning</span>
                    )}
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-semibold text-white">{model.name}</h3>
                    <div className="text-xs text-slate-500 font-mono truncate">{model.repoId}</div>
                    <p className="mt-2 text-xs text-slate-300 leading-relaxed">{model.summary}</p>
                  </div>

                  {/* Quantization Selector & Real-Time Memory Safety Indicator */}
                  <div className="pt-2 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <label htmlFor={`quant-${model.id}`} className="text-xs text-slate-400">
                        Quant:
                      </label>
                      <select
                        id={`quant-${model.id}`}
                        value={quantObj.quant}
                        onChange={(e) =>
                          setSelectedQuants((prev) => ({ ...prev, [model.id]: e.target.value }))
                        }
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#090A0F] border border-white/[0.1] text-xs font-mono text-white"
                      >
                        {model.quants.map((q) => (
                          <option key={q.id} value={q.quant}>
                            {q.quant} ({q.sizeGb} GB)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                        safety.level === 'smooth'
                          ? 'text-emerald-400'
                          : safety.level === 'tight'
                          ? 'text-amber-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {safety.level === 'smooth' ? (
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                      ) : safety.level === 'tight' ? (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                      )}
                      <span>{safety.label}</span>
                    </div>
                  </div>

                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                    Estimated unified RAM: {formatMbToGb(safety.estimatedTotalMb)} (incl.{' '}
                    {safety.kvCacheMb} MB KV-cache)
                  </div>
                </div>

                {/* Card Actions */}
                <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
                  {model.isDownloaded ? (
                    <>
                      <div className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{model.verifiedSha256 ? 'On Device (Verified)' : 'On Device'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void onDeleteModel(model.id)}
                          aria-label={`Delete local file for ${model.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.04] hover:bg-rose-500/15 text-slate-400 hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        {isLoaded ? (
                          <button
                            type="button"
                            onClick={() => void onUnloadModel()}
                            className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            Loaded · Unload
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => void triggerLoad(model, quantObj.quant)}
                            className="min-h-[40px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-[#05080D] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Cpu className="w-3.5 h-3.5" />
                            {isLoading ? 'Loading...' : 'Load Model'}
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="text-xs font-mono text-slate-400 tabular-nums">
                        {quantObj.sizeGb} GB download
                      </span>
                      <button
                        type="button"
                        disabled={Boolean(dlTask)}
                        onClick={() => void triggerDownload(model, quantObj.quant)}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-cyan-500 hover:text-[#05080D] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {dlTask ? 'Downloading...' : 'Download GGUF'}
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
