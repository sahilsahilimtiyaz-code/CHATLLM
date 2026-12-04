import React, { useState } from 'react';
import { Activity, Play } from 'lucide-react';
import type { BenchmarkResult, GpuPerformanceSettings, LoadedModelState } from '../types';
import { formatMbToGb, isModelReady } from '../lib/hardwareRules';

interface BenchmarksViewProps {
  benchmarks: BenchmarkResult[];
  loadedModel: LoadedModelState | null;
  gpuSettings: GpuPerformanceSettings | null;
  onRunBenchmark: () => Promise<void>;
}

export const BenchmarksView: React.FC<BenchmarksViewProps> = ({
  benchmarks,
  loadedModel,
  gpuSettings,
  onRunBenchmark,
}) => {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const modelReady = isModelReady(loadedModel);

  const handleRun = async () => {
    setRunning(true);
    setError(null);
    try {
      await onRunBenchmark();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Benchmark failed');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden smooth-scroll px-4 sm:px-8 py-5 sm:py-6 pb-safe">
      <div className="max-w-5xl mx-auto space-y-5 sm:space-y-6 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
              Hardware Benchmark Suite
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-400">
              Measure prompt prefill (pp512), token decode (tg128), TTFT, and thermal delta on your active GGUF setup.
            </p>
          </div>
          <button
            type="button"
            disabled={running || !modelReady}
            onClick={handleRun}
            className="tap-press min-h-[44px] px-5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-white/[0.08] disabled:text-slate-500 text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            {running ? 'Running pp512 + tg128...' : 'Run Benchmark'}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="px-4 py-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-200"
          >
            {error}
          </div>
        )}

        {/* Active Configuration Summary */}
        <div className="rounded-2xl studio-surface p-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono tabular-nums text-slate-300">
          <span className="inline-flex items-center gap-1.5 text-white font-sans font-semibold">
            <Activity className="w-4 h-4 text-cyan-400" />
            Active Target:
          </span>
          <span>
            {modelReady && loadedModel
              ? `${loadedModel.name} (${loadedModel.quant})`
              : loadedModel?.status === 'loading'
                ? `Loading ${loadedModel.name}...`
                : 'No model loaded'}
          </span>
          <span>Backend: {(gpuSettings?.backend ?? 'vulkan').toUpperCase()}</span>
          <span>GPU Layers: {loadedModel?.nGpuLayers ?? gpuSettings?.nGpuLayers ?? 0}</span>
          <span>KV: {gpuSettings?.kvCacheType ?? 'Q8_0'}</span>
          <span>Flash Attn: {gpuSettings?.flashAttention ? 'On' : 'Off'}</span>
        </div>

        {/* Benchmark Results Table */}
        <section className="rounded-2xl studio-surface overflow-hidden">
          {benchmarks.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm text-slate-300">No benchmark runs recorded yet.</p>
              <p className="text-xs text-slate-500">
                Click &ldquo;Run Benchmark&rdquo; above to log pp512 / tg128 throughput in SQLite.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto smooth-scroll">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-slate-400 bg-white/[0.02]">
                    <th className="py-3 px-4 font-medium">Model &amp; Quant</th>
                    <th className="py-3 px-4 font-medium">Backend / KV</th>
                    <th className="py-3 px-4 font-medium text-right">Prefill</th>
                    <th className="py-3 px-4 font-medium text-right">Decode</th>
                    <th className="py-3 px-4 font-medium text-right">TTFT</th>
                    <th className="py-3 px-4 font-medium text-right">Peak RAM</th>
                    <th className="py-3 px-4 font-medium text-right">End Temp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] font-mono tabular-nums">
                  {benchmarks.map((b) => (
                    <tr key={b.id} className="hover:bg-white/[0.025] transition-colors">
                      <td className="py-3 px-4 font-sans">
                        <div className="font-medium text-white">{b.modelName}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {b.quant} · {b.nGpuLayers} layers
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-300">
                        {b.backend.toUpperCase()} · {b.kvCacheType}
                        {b.flashAttention ? ' · FA' : ''}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-200">{b.promptTokPerSec} tok/s</td>
                      <td className="py-3 px-4 text-right text-cyan-300 font-semibold">
                        {b.decodeTokPerSec} tok/s
                      </td>
                      <td className="py-3 px-4 text-right text-slate-300">{b.ttftMs} ms</td>
                      <td className="py-3 px-4 text-right text-slate-300">
                        {formatMbToGb(b.peakRamMb)}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-300">{b.endTempC}°C</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
