import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  Cpu,
  HardDriveDownload,
  Menu,
  Palette,
  Power,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import type { LoadedModelState, ModelCatalogItem } from '../types';
import { formatMbToGb, isModelReady, resolvePreferredQuant } from '../lib/hardwareRules';

interface TopBarProps {
  loadedModel: LoadedModelState | null;
  downloadedModels: ModelCatalogItem[];
  activeThemeName: string;
  onToggleSidebar: () => void;
  onToggleRightDrawer: () => void;
  onOpenThemePicker: () => void;
  onOpenModelHub: () => void;
  onSelectModel: (modelId: string, quant: string) => void;
  onUnloadModel: () => void;
  rightDrawerOpen: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  loadedModel,
  downloadedModels,
  activeThemeName,
  onToggleSidebar,
  onToggleRightDrawer,
  onOpenThemePicker,
  onOpenModelHub,
  onSelectModel,
  onUnloadModel,
  rightDrawerOpen,
}) => {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const modelReady = isModelReady(loadedModel);
  const isLoading = loadedModel?.status === 'loading';

  return (
    <header className="sticky top-0 z-30 shrink-0 studio-chrome-glass backdrop-blur-xl border-b border-[var(--border-subtle)]">
      <div className="flex items-center justify-between gap-2 px-2.5 sm:px-5 h-[52px] sm:h-14">
        {/* Left: Navigation Drawer Toggle + Precision Emblem */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="tap-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/[0.06] cursor-pointer"
            aria-label="Toggle navigation sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="hidden sm:flex items-center gap-2.5 select-none">
            <span className="w-7 h-7 rounded-lg overflow-hidden bg-[var(--bg-canvas)] border border-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/1796384405765_4ee70815.png"
                alt="PocketLLM logo"
                className="w-full h-full object-cover scale-[1.08]"
              />
            </span>
            <span className="font-display text-[15px] font-semibold tracking-tight text-white whitespace-nowrap">
              PocketLLM
            </span>
          </div>
        </div>

        {/* Center: Active Model Switcher + Unload */}
        <div className="relative flex items-center gap-1.5 min-w-0 max-w-xl" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setSwitcherOpen((prev) => !prev)}
            aria-expanded={switcherOpen}
            aria-label="Switch active GGUF model"
            className={`tap-press min-h-[44px] flex items-center gap-2 px-3 py-1.5 rounded-xl border text-left min-w-0 cursor-pointer transition-colors ${
              switcherOpen
                ? 'bg-[var(--bg-elevated)] border-cyan-500/35 shadow-[inset_0_1px_0_var(--specular-edge)]'
                : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border-[var(--border-default)] shadow-[inset_0_1px_0_var(--specular-edge)]'
            }`}
          >
            {modelReady && loadedModel ? (
              <>
                <Zap
                  className={`w-3.5 h-3.5 shrink-0 ${
                    loadedModel.backend === 'cpu' ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                />
                <span className="text-xs sm:text-sm font-medium text-white truncate max-w-[132px] sm:max-w-[210px]">
                  {loadedModel.name}
                </span>
                <span className="hidden sm:inline-block text-xs font-mono text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                  L{loadedModel.tier} · {loadedModel.quant} ·{' '}
                  {loadedModel.backend.toUpperCase()}
                </span>
              </>
            ) : isLoading && loadedModel ? (
              <>
                <Cpu className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="text-xs sm:text-sm font-medium text-cyan-300 truncate max-w-[150px] sm:max-w-[220px]">
                  Loading {loadedModel.name}...
                </span>
              </>
            ) : (
              <>
                <Cpu className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-xs sm:text-sm font-medium text-slate-300 whitespace-nowrap">
                  No Model Loaded
                </span>
              </>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${
                switcherOpen ? 'rotate-180 text-cyan-300' : ''
              }`}
            />
          </button>

          {modelReady && (
            <button
              type="button"
              onClick={onUnloadModel}
              title="Unload model and free RAM"
              aria-label="Unload active model and free RAM"
              className="tap-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[var(--bg-surface)] hover:bg-rose-500/15 border border-[var(--border-default)] hover:border-rose-500/35 text-slate-400 hover:text-rose-300 shrink-0 cursor-pointer"
            >
              <Power className="w-4 h-4" />
            </button>
          )}

          <AnimatePresence>
            {switcherOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -5, scale: 0.98 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="fixed inset-x-3 top-[56px] sm:absolute sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:top-full sm:mt-2 sm:w-[370px] rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-[0_24px_60px_-15px_rgba(0,0,0,0.7),inset_0_1px_0_var(--specular-edge)] p-2 z-50"
              >
                <div className="px-2.5 py-2 flex items-center justify-between text-xs text-slate-400 border-b border-white/[0.06]">
                  <span className="font-medium text-slate-300">Downloaded GGUF Models</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {downloadedModels.length} ready
                  </span>
                </div>

                <div className="max-h-64 overflow-y-auto smooth-scroll py-1 space-y-0.5">
                  {downloadedModels.length === 0 ? (
                    <p className="px-3 py-5 text-xs text-slate-400 text-center leading-relaxed">
                      No models downloaded yet. Open Model Hub to download or import a .gguf file.
                    </p>
                  ) : (
                    downloadedModels.map((model) => {
                      const quant = resolvePreferredQuant(model);
                      const isActive = modelReady && loadedModel?.modelId === model.id;
                      return (
                        <button
                          key={model.id}
                          type="button"
                          onClick={() => {
                            setSwitcherOpen(false);
                            if (!isActive) {
                              onSelectModel(model.id, quant);
                            }
                          }}
                          className={`tap-press w-full min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left cursor-pointer ${
                            isActive
                              ? 'bg-cyan-500/15 text-white border border-cyan-500/25'
                              : 'hover:bg-white/[0.05] text-slate-200 border border-transparent'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium truncate">{model.name}</div>
                            <div className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                              Level {model.tier} · {model.parameters} · {quant}
                            </div>
                          </div>
                          {isActive ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 shrink-0">
                              <Check className="w-3.5 h-3.5" />
                              Loaded
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-cyan-300 shrink-0">
                              Load
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {modelReady && loadedModel && (
                  <div className="px-2.5 py-2 border-t border-white/[0.06] flex items-center justify-between gap-2 text-xs text-slate-400 tabular-nums">
                    <span className="font-mono">
                      Active RAM · {formatMbToGb(loadedModel.ramFootprintMb)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSwitcherOpen(false);
                        onUnloadModel();
                      }}
                      className="tap-press text-rose-300 hover:text-rose-200 font-medium cursor-pointer"
                    >
                      Unload model
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSwitcherOpen(false);
                    onOpenModelHub();
                  }}
                  className="tap-press mt-1 w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] text-xs font-medium text-cyan-300 cursor-pointer"
                >
                  <HardDriveDownload className="w-3.5 h-3.5" />
                  Browse Level 1–4 Model Hub
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right: Theme Studio + Inference Parameters Sheet Toggle */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenThemePicker}
            title={`Theme: ${activeThemeName}`}
            aria-label="Open Theme Studio"
            className="tap-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/[0.06] border border-transparent cursor-pointer"
          >
            <Palette className="w-[19px] h-[19px]" />
          </button>
          <button
            type="button"
            onClick={onToggleRightDrawer}
            aria-expanded={rightDrawerOpen}
            aria-label="Toggle inference parameters drawer"
            className={`tap-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl cursor-pointer ${
              rightDrawerOpen
                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                : 'text-slate-300 hover:text-white hover:bg-white/[0.06] border border-transparent'
            }`}
          >
            <SlidersHorizontal className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Model Warmup Progress Strip */}
      <AnimatePresence>
        {isLoading && loadedModel && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden border-t border-[var(--border-subtle)] bg-[var(--bg-chrome)]"
          >
            <div className="px-4 py-1.5 flex items-center gap-3 text-xs">
              <div className="flex-1 h-1.5 bg-white/[0.07] rounded-full overflow-hidden">
                <div
                  className="relative h-full bg-cyan-400 rounded-full transition-all duration-200 progress-shimmer overflow-hidden"
                  style={{ width: `${loadedModel.progressPct ?? 25}%` }}
                />
              </div>
              <span className="text-cyan-300 font-mono whitespace-nowrap shrink-0 tabular-nums">
                {loadedModel.stage} · {loadedModel.progressPct ?? 0}%
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
