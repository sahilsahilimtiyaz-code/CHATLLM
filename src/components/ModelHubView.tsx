import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Download,
  FileUp,
  HardDrive,
  MessageSquare,
  Pause,
  Play,
  Power,
  RotateCcw,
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
  isModelReady,
  partitionCatalogModels,
  recommendTierForHardware,
  resolvePreferredQuant,
  validateGgufHeader,
} from '../lib/hardwareRules';
import { openAndroidSafGgufPicker } from '../lib/androidBridge';

interface LoadResult {
  ok: boolean;
  error?: string;
}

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
  onLoadModel: (modelId: string, quant: string, overrideOom?: boolean) => Promise<LoadResult>;
  onLoadAndChat: (modelId: string, quant: string, overrideOom?: boolean) => Promise<LoadResult>;
  onOpenChat: () => void;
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
  onLoadAndChat,
  onOpenChat,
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
    action: 'download' | 'load' | 'load_chat';
    modelId: string;
    modelName: string;
    quant: string;
    estimatedMb: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const freeRamMb = hardware?.freeRamMb ?? 4096;
  const recommendedTier = hardware ? recommendTierForHardware(hardware) : 2;
  const readyLoaded = isModelReady(loadedModel);

  const { downloaded: downloadedModels } = useMemo(
    () => partitionCatalogModels(models),
    [models]
  );

  const filteredModels = useMemo(() => {
    return models.filter((m) => (selectedTier === 'all' ? true : m.tier === selectedTier));
  }, [models, selectedTier]);

  const activeDownloads = useMemo(
    () => downloads.filter((d) => d.status !== 'cancelled'),
    [downloads]
  );

  const handleImportPicker = () => {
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
        text: `Imported ${file.name} (GGUF v${check.version} verified). Tap Load Model below to chat offline.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to import local .gguf file.',
      });
    }
  };

  const evaluateSafetyFor = (model: ModelCatalogItem | undefined, quant: string) => {
    if (!model) {
      return evaluateMemorySafety(
        1800,
        freeRamMb,
        2,
        gpuSettings?.nCtx ?? 4096,
        gpuSettings?.kvCacheType ?? 'Q8_0',
        gpuSettings?.flashAttention ?? true
      );
    }
    const qObj = model.quants.find((q) => q.quant === quant) ?? model.quants[0];
    return evaluateMemorySafety(
      Math.round((qObj?.sizeBytes ?? 1500 * 1024 * 1024) / (1024 * 1024)),
      freeRamMb,
      model.tier,
      gpuSettings?.nCtx ?? 4096,
      gpuSettings?.kvCacheType ?? 'Q8_0',
      gpuSettings?.flashAttention ?? true
    );
  };

  const triggerLoad = async (
    modelId: string,
    modelName: string,
    quant: string,
    overrideOom = false,
    openChat = false
  ) => {
    const model = models.find((m) => m.id === modelId);
    const safety = evaluateSafetyFor(model, quant);
    if (safety.requiresOverride && !overrideOom) {
      setOomPrompt({
        action: openChat ? 'load_chat' : 'load',
        modelId,
        modelName,
        quant,
        estimatedMb: safety.estimatedTotalMb,
      });
      return;
    }

    try {
      setStatusMessage(null);
      const res = openChat
        ? await onLoadAndChat(modelId, quant, overrideOom)
        : await onLoadModel(modelId, quant, overrideOom);

      if (!res.ok) {
        setStatusMessage({
          type: 'error',
          text:
            res.error ||
            `Could not load ${modelName} (${quant}). Check free RAM or GGUF integrity.`,
        });
      } else if (!openChat) {
        setStatusMessage({
          type: 'ok',
          text: `${modelName} (${quant}) loaded into RAM and ready for offline chat.`,
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load model.',
      });
    }
  };

  const triggerDownload = async (model: ModelCatalogItem, quant: string, overrideOom = false) => {
    const safety = evaluateSafetyFor(model, quant);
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

  const handleResetFilters = () => {
    setSelectedTier('all');
    if (searchText) {
      setSearchText('');
      onSearchModels('');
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
    <div className="flex-1 overflow-y-auto overflow-x-hidden smooth-scroll px-4 sm:px-8 py-5 sm:py-6 pb-safe">
      <div className="max-w-6xl mx-auto space-y-5 sm:space-y-6 min-w-0">
        {/* Header & Local GGUF Import */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
              Tiered Local Model Hub
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-400">
              Hardware-matched .gguf models organized by device RAM tier. Recommended:{' '}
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
              className="tap-press min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl studio-surface-interactive text-sm font-medium text-white whitespace-nowrap cursor-pointer"
            >
              <FileUp className="w-4 h-4 text-cyan-400" />
              Import .gguf File
            </button>
          </div>
        </div>

        {/* Hardware Profiler Strip */}
        {hardware && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl studio-surface p-3.5 sm:p-4 min-w-0">
              <div className="text-[11px] sm:text-xs text-slate-400">Available Free RAM</div>
              <div className="mt-1 font-mono text-sm sm:text-lg font-semibold text-white tabular-nums whitespace-nowrap">
                {formatMbToGb(hardware.freeRamMb)} / {formatMbToGb(hardware.totalRamMb)}
              </div>
            </div>
            <div className="rounded-2xl studio-surface p-3.5 sm:p-4 min-w-0">
              <div className="text-[11px] sm:text-xs text-slate-400">GPU Accelerator</div>
              <div className="mt-1 text-xs sm:text-sm font-semibold text-white truncate">
                {hardware.gpuRenderer}
              </div>
            </div>
            <div className="rounded-2xl studio-surface p-3.5 sm:p-4 min-w-0">
              <div className="text-[11px] sm:text-xs text-slate-400">Flash Storage Free</div>
              <div className="mt-1 font-mono text-base sm:text-lg font-semibold text-white tabular-nums">
                {hardware.storageFreeGb} GB
              </div>
            </div>
            <div className="rounded-2xl studio-surface p-3.5 sm:p-4 min-w-0">
              <div className="text-[11px] sm:text-xs text-slate-400">Thermal &amp; Architecture</div>
              <div className="mt-1 font-mono text-xs sm:text-sm font-semibold text-white tabular-nums truncate">
                {hardware.batteryTempC}°C · {hardware.cpuArch}
              </div>
            </div>
          </div>
        )}

        <AnimatePresence>
          {statusMessage && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              role="status"
              className={`flex items-start justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
                statusMessage.type === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              }`}
            >
              <span className="leading-relaxed break-words">{statusMessage.text}</span>
              <button
                type="button"
                onClick={() => setStatusMessage(null)}
                aria-label="Dismiss notice"
                className="tap-press min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg hover:bg-white/[0.08] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* OOM Safety Override Dialog */}
        <AnimatePresence>
          {oomPrompt && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.99 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="oom-dialog-title"
              className="rounded-2xl bg-[var(--bg-elevated)] border border-rose-500/40 shadow-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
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
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOomPrompt(null)}
                  className="tap-press min-h-[44px] px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-xs font-medium text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const p = oomPrompt;
                    setOomPrompt(null);
                    if (p.action === 'load') {
                      void triggerLoad(p.modelId, p.modelName, p.quant, true, false);
                    } else if (p.action === 'load_chat') {
                      void triggerLoad(p.modelId, p.modelName, p.quant, true, true);
                    } else {
                      void onStartDownload(p.modelId, p.quant, true);
                    }
                  }}
                  className="tap-press min-h-[44px] px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold cursor-pointer"
                >
                  Override Safety Lock &amp; Proceed
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Downloaded on Device — Single-Elevation Hairline Shelf */}
        {downloadedModels.length > 0 && (
          <section
            aria-label="Downloaded models on device"
            className="rounded-2xl studio-surface border-cyan-500/20 overflow-hidden"
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.06] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <HardDrive className="w-4 h-4 text-cyan-400 shrink-0" />
                <h2 className="font-display text-sm sm:text-base font-semibold text-white truncate">
                  Downloaded on Device
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
                {downloadedModels.length} ready offline
              </span>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {downloadedModels.map((model) => {
                const quant = resolvePreferredQuant(model, selectedQuants[model.id]);
                const qObj = model.quants.find((q) => q.quant === quant) ?? model.quants[0];
                const safety = evaluateSafetyFor(model, quant);
                const isThisLoaded = readyLoaded && loadedModel?.modelId === model.id;
                const isThisLoading =
                  loadedModel?.status === 'loading' && loadedModel.modelId === model.id;

                return (
                  <div
                    key={`local-${model.id}`}
                    className={`px-4 sm:px-5 py-3.5 transition-colors ${
                      isThisLoaded ? 'bg-emerald-500/[0.045]' : ''
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-semibold text-white truncate">
                            {model.name}
                          </span>
                          {isThisLoaded && (
                            <span className="text-xs font-medium text-emerald-400 shrink-0">
                              · Active in RAM
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono text-slate-400 tabular-nums">
                          <span>
                            L{model.tier} · {model.parameters}
                          </span>
                          <span className="text-cyan-300">{quant}</span>
                          {qObj && <span>{qObj.sizeGb} GB</span>}
                          <span
                            className={
                              safety.level === 'smooth'
                                ? 'text-emerald-400'
                                : safety.level === 'tight'
                                  ? 'text-amber-400'
                                  : 'text-rose-400'
                            }
                          >
                            {safety.label}
                          </span>
                        </div>
                        {isThisLoading && loadedModel && (
                          <div className="pt-1.5 space-y-1">
                            <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                              <div
                                className="relative h-full bg-cyan-400 rounded-full transition-all duration-200 progress-shimmer overflow-hidden"
                                style={{ width: `${loadedModel.progressPct ?? 25}%` }}
                              />
                            </div>
                            <div className="text-[11px] font-mono text-cyan-300 tabular-nums">
                              {loadedModel.stage} ({loadedModel.progressPct ?? 0}%)
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Direct Load & Chat Action Controls */}
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
                        {isThisLoaded ? (
                          <>
                            <button
                              type="button"
                              onClick={onOpenChat}
                              className="tap-press min-h-[44px] px-3.5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              Open Chat
                            </button>
                            <button
                              type="button"
                              onClick={() => void onUnloadModel()}
                              className="tap-press min-h-[44px] px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-500/35 text-slate-200 hover:text-rose-300 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Power className="w-3.5 h-3.5" />
                              Unload
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={isThisLoading}
                              onClick={() => void triggerLoad(model.id, model.name, quant, false, false)}
                              className="tap-press min-h-[44px] px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.09] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                            >
                              <Cpu className="w-3.5 h-3.5 text-cyan-300" />
                              {isThisLoading ? 'Loading...' : 'Load Model'}
                            </button>
                            <button
                              type="button"
                              disabled={isThisLoading}
                              onClick={() => void triggerLoad(model.id, model.name, quant, false, true)}
                              className="tap-press min-h-[44px] px-3.5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                            >
                              <span>Load &amp; Chat</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => void onDeleteModel(model.id)}
                          aria-label={`Delete downloaded ${model.name}`}
                          className="tap-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/[0.04] hover:bg-rose-500/15 text-slate-400 hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Active & Recent Downloads Manager */}
        {activeDownloads.length > 0 && (
          <section className="rounded-2xl studio-surface overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.06] flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-white">
                Resumable Download Manager
              </h2>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {activeDownloads.length} transfers
              </span>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {activeDownloads.map((dl) => {
                const pct =
                  dl.totalBytes > 0
                    ? Math.min(100, Math.round((dl.bytesDownloaded / dl.totalBytes) * 100))
                    : 0;
                const isDlLoaded = readyLoaded && loadedModel?.modelId === dl.modelId;
                const isDlLoading =
                  loadedModel?.status === 'loading' && loadedModel.modelId === dl.modelId;

                return (
                  <div key={dl.id} className="px-4 sm:px-5 py-3.5 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white truncate">
                          {dl.modelName} · <span className="font-mono text-cyan-300">{dl.quant}</span>
                        </div>
                        <div className="text-xs font-mono text-slate-400 tabular-nums break-words mt-0.5">
                          {formatBytes(dl.bytesDownloaded)} / {formatBytes(dl.totalBytes)} ({pct}%)
                          {dl.status === 'downloading' &&
                            ` · ${dl.speedMbps} MB/s · ETA ${formatEta(dl.etaSeconds)}`}
                          {dl.status === 'completed' && dl.sha256Verified && ' · SHA-256 Verified'}
                          {dl.error && ` · ${dl.error}`}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {dl.status === 'downloading' && (
                          <button
                            type="button"
                            onClick={() => void onControlDownload(dl.id, 'pause')}
                            aria-label={`Pause ${dl.modelName}`}
                            className="tap-press min-h-[40px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs text-slate-200 inline-flex items-center gap-1 cursor-pointer"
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
                            className="tap-press min-h-[40px] px-3 rounded-xl bg-cyan-500/18 hover:bg-cyan-500/28 text-xs text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            Resume
                          </button>
                        )}
                        {dl.status === 'completed' &&
                          (isDlLoaded ? (
                            <button
                              type="button"
                              onClick={onOpenChat}
                              className="tap-press min-h-[40px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              Loaded · Open Chat
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={isDlLoading}
                                onClick={() =>
                                  void triggerLoad(dl.modelId, dl.modelName, dl.quant, false, false)
                                }
                                className="tap-press min-h-[40px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Cpu className="w-3.5 h-3.5 text-cyan-300" />
                                {isDlLoading ? 'Loading...' : 'Load Model'}
                              </button>
                              <button
                                type="button"
                                disabled={isDlLoading}
                                onClick={() =>
                                  void triggerLoad(dl.modelId, dl.modelName, dl.quant, false, true)
                                }
                                className="tap-press min-h-[40px] px-3 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                Load &amp; Chat
                              </button>
                            </>
                          ))}
                        {dl.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => void onControlDownload(dl.id, 'cancel')}
                            aria-label={`Cancel ${dl.modelName}`}
                            className="tap-press min-h-[40px] px-2.5 rounded-xl bg-white/[0.05] hover:bg-rose-500/20 text-xs text-slate-400 hover:text-rose-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                      <div
                        className={`relative h-full rounded-full transition-all duration-200 overflow-hidden ${
                          dl.status === 'failed'
                            ? 'bg-rose-500'
                            : dl.status === 'completed'
                              ? 'bg-emerald-400'
                              : 'bg-cyan-400 progress-shimmer'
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

        {/* Filter Bar with Animated Sliding Pill & Hugging Face Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {tierTabs.map((tab) => {
              const active = selectedTier === tab.id;
              return (
                <button
                  key={String(tab.id)}
                  type="button"
                  onClick={() => setSelectedTier(tab.id)}
                  className={`tap-press relative min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-[var(--accent-fg)] font-semibold'
                      : 'text-slate-300 hover:text-white bg-[var(--bg-surface)] border border-[var(--border-subtle)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="hub-tier-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                      className="absolute inset-0 rounded-xl bg-cyan-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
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
            <div className="relative flex-1 min-w-0">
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
                className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] focus:border-cyan-500/60 focus:outline-none text-xs text-white placeholder:text-slate-500 transition-colors"
              />
            </div>
            <button
              type="submit"
              className="tap-press min-h-[44px] px-3.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Search HF
            </button>
          </form>
        </div>

        {hfWarning && hfSource === 'curated_offline' && (
          <div className="text-xs text-slate-400">{hfWarning}</div>
        )}

        {/* Tiered Model Cards Grid or Clean Empty Filter State */}
        {filteredModels.length === 0 ? (
          <div className="rounded-2xl studio-surface p-8 text-center space-y-3">
            <p className="text-sm font-medium text-white">No models match this filter</p>
            <p className="text-xs text-slate-400">
              Try switching to All Levels or clearing your Hugging Face search query.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="tap-press min-h-[40px] px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredModels.map((model) => {
              const activeQuantName = resolvePreferredQuant(model, selectedQuants[model.id]);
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

              const isLoaded = readyLoaded && loadedModel?.modelId === model.id;
              const isLoading =
                loadedModel?.modelId === model.id && loadedModel.status === 'loading';
              const dlTask = downloads.find(
                (d) =>
                  d.modelId === model.id && d.quant === quantObj.quant && d.status === 'downloading'
              );

              return (
                <article
                  key={model.id}
                  className="rounded-2xl studio-surface p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0 hover:border-white/[0.13] transition-colors"
                >
                  <div className="space-y-3 min-w-0">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-400 font-mono tabular-nums">
                      <span className="truncate">
                        {model.tierLabel} · {model.parameters} · {model.architecture}
                      </span>
                      {model.supportsReasoning && (
                        <span className="text-cyan-300 font-sans font-medium shrink-0">
                          Reasoning
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-semibold text-white truncate">
                        {model.name}
                      </h3>
                      <div className="text-xs text-slate-500 font-mono truncate mt-0.5">
                        {model.repoId}
                      </div>
                      <p className="mt-2 text-xs text-slate-300 leading-relaxed">{model.summary}</p>
                    </div>

                    {/* Quantization Selector & Real-Time Memory Safety Indicator */}
                    <div className="pt-2.5 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <label htmlFor={`quant-${model.id}`} className="text-xs text-slate-400 shrink-0">
                          Quant:
                        </label>
                        <select
                          id={`quant-${model.id}`}
                          value={quantObj.quant}
                          onChange={(e) =>
                            setSelectedQuants((prev) => ({ ...prev, [model.id]: e.target.value }))
                          }
                          className="min-h-[40px] max-w-full px-2.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-default)] text-xs font-mono text-white"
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
                  <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                    {model.isDownloaded ? (
                      <>
                        <div className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{model.verifiedSha256 ? 'On Device (Verified)' : 'On Device'}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void onDeleteModel(model.id)}
                            aria-label={`Delete local file for ${model.name}`}
                            className="tap-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/[0.04] hover:bg-rose-500/15 text-slate-400 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                          {isLoaded ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void onUnloadModel()}
                                className="tap-press min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-500/14 border border-emerald-500/30 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Zap className="w-3.5 h-3.5" />
                                Loaded · Unload
                              </button>
                              <button
                                type="button"
                                onClick={onOpenChat}
                                className="tap-press min-h-[44px] px-3.5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                Open Chat
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() =>
                                  void triggerLoad(model.id, model.name, quantObj.quant, false, false)
                                }
                                className="tap-press min-h-[44px] px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Cpu className="w-3.5 h-3.5 text-cyan-300" />
                                {isLoading ? 'Loading...' : 'Load Model'}
                              </button>
                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() =>
                                  void triggerLoad(model.id, model.name, quantObj.quant, false, true)
                                }
                                className="tap-press min-h-[44px] px-3.5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                Load &amp; Chat
                              </button>
                            </>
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
                          className="tap-press min-h-[44px] px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-cyan-400 hover:text-[var(--accent-fg)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
        )}
      </div>
    </div>
  );
};
