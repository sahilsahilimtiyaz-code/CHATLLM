import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Download, RotateCcw, X } from 'lucide-react';
import type { Conversation, InferenceParams } from '../types';
import { getSamplingPreset } from '../lib/hardwareRules';

interface InferenceDrawerProps {
  open: boolean;
  conversation: Conversation | null;
  params: InferenceParams;
  onClose: () => void;
  onChangeParams: (next: InferenceParams) => void;
  onExport: (format: 'markdown' | 'json') => void;
}

export const InferenceDrawer: React.FC<InferenceDrawerProps> = ({
  open,
  conversation,
  params,
  onClose,
  onChangeParams,
  onExport,
}) => {
  const [justReset, setJustReset] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const updateField = <K extends keyof InferenceParams>(key: K, value: InferenceParams[K]) => {
    onChangeParams({ ...params, [key]: value });
  };

  const handleReset = () => {
    onChangeParams(getSamplingPreset('balanced'));
    setJustReset(true);
    window.setTimeout(() => setJustReset(false), 1200);
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="inference-drawer-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-40 bg-black/55 backdrop-blur-xs lg:hidden"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.aside
            key="inference-drawer-panel"
            initial={{ x: 28, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 24, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            aria-label="Per-chat inference parameters"
            className="fixed inset-y-0 right-0 z-50 w-[min(92vw,356px)] bg-[var(--bg-chrome)] border-l border-[var(--border-default)] shadow-2xl flex flex-col lg:static lg:z-auto lg:shadow-none"
          >
            <div className="px-4 h-[52px] sm:h-14 flex items-center justify-between border-b border-white/[0.06] shrink-0">
              <h2 className="font-display text-sm font-semibold text-white">Inference Parameters</h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleReset}
                  title="Reset to balanced defaults"
                  aria-label="Reset parameters to defaults"
                  className="tap-press min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                >
                  {justReset ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <RotateCcw className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close inference parameters drawer"
                  className="tap-press min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto smooth-scroll p-4 pb-safe space-y-5">
              {/* System Prompt */}
              <div>
                <label
                  htmlFor="drawer-system-prompt"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  System Prompt
                </label>
                <textarea
                  id="drawer-system-prompt"
                  rows={4}
                  value={params.systemPrompt}
                  onChange={(e) => updateField('systemPrompt', e.target.value)}
                  className="w-full rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] focus:border-cyan-500/60 focus:outline-none p-3 text-xs leading-relaxed text-slate-100 resize-y transition-colors"
                  placeholder="Define model instructions and behavior..."
                />
              </div>

              {/* Sliders */}
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="param-temp" className="text-slate-300 font-medium">
                      Temperature
                    </label>
                    <span className="font-mono tabular-nums text-cyan-300">
                      {params.temperature.toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="param-temp"
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={params.temperature}
                    onChange={(e) => updateField('temperature', Number(e.target.value))}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="param-top-p" className="text-slate-300 font-medium">
                      Top-P
                    </label>
                    <span className="font-mono tabular-nums text-cyan-300">
                      {params.topP.toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="param-top-p"
                    type="range"
                    min={0.1}
                    max={1.0}
                    step={0.05}
                    value={params.topP}
                    onChange={(e) => updateField('topP', Number(e.target.value))}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="param-top-k" className="text-slate-300 font-medium">
                      Top-K
                    </label>
                    <span className="font-mono tabular-nums text-cyan-300">{params.topK}</span>
                  </div>
                  <input
                    id="param-top-k"
                    type="range"
                    min={1}
                    max={100}
                    step={1}
                    value={params.topK}
                    onChange={(e) => updateField('topK', Number(e.target.value))}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="param-min-p" className="text-slate-300 font-medium">
                      Min-P
                    </label>
                    <span className="font-mono tabular-nums text-cyan-300">
                      {params.minP.toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="param-min-p"
                    type="range"
                    min={0}
                    max={0.3}
                    step={0.01}
                    value={params.minP}
                    onChange={(e) => updateField('minP', Number(e.target.value))}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="param-repeat" className="text-slate-300 font-medium">
                      Repeat Penalty
                    </label>
                    <span className="font-mono tabular-nums text-cyan-300">
                      {params.repeatPenalty.toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="param-repeat"
                    type="range"
                    min={1.0}
                    max={1.5}
                    step={0.02}
                    value={params.repeatPenalty}
                    onChange={(e) => updateField('repeatPenalty', Number(e.target.value))}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="param-ctx" className="text-slate-300 font-medium">
                      Context Length
                    </label>
                    <span className="font-mono tabular-nums text-cyan-300">
                      {params.contextLength.toLocaleString()}
                    </span>
                  </div>
                  <select
                    id="param-ctx"
                    value={params.contextLength}
                    onChange={(e) => updateField('contextLength', Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] text-xs font-mono text-slate-100"
                  >
                    <option value={2048}>2,048 tokens</option>
                    <option value={4096}>4,096 tokens</option>
                    <option value={8192}>8,192 tokens</option>
                    <option value={16384}>16,384 tokens</option>
                    <option value={32768}>32,768 tokens</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="param-seed" className="block text-xs font-medium text-slate-300 mb-1">
                    Seed (-1 for random)
                  </label>
                  <input
                    id="param-seed"
                    type="number"
                    value={params.seed}
                    onChange={(e) => updateField('seed', Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] text-xs font-mono tabular-nums text-slate-100"
                  />
                </div>
              </div>

              {/* Export Conversation */}
              {conversation && (
                <div className="pt-4 border-t border-white/[0.06] space-y-2.5">
                  <div className="text-xs font-medium text-slate-400">Export Offline Thread</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onExport('markdown')}
                      className="tap-press min-h-[42px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl studio-surface-interactive text-xs font-medium text-slate-200 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-cyan-300" />
                      Markdown
                    </button>
                    <button
                      type="button"
                      onClick={() => onExport('json')}
                      className="tap-press min-h-[42px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl studio-surface-interactive text-xs font-medium text-slate-200 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-cyan-300" />
                      JSON
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
