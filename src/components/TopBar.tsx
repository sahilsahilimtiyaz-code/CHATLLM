import React, { useState, useRef, useEffect } from 'react';
import {
  Check,
  ChevronDown,
  Cpu,
  HardDriveDownload,
  Menu,
  Power,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import type { LoadedModelState, ModelCatalogItem } from '../types';
import { formatMbToGb, isModelReady, resolvePreferredQuant } from '../lib/hardwareRules';

interface TopBarProps {
  loadedModel: LoadedModelState | null;
  downloadedModels: ModelCatalogItem[];
  onToggleSidebar: () => void;
  onToggleRightDrawer: () => void;
  onOpenModelHub: () => void;
  onSelectModel: (modelId: string, quant: string) => void;
  onUnloadModel: () => void;
  rightDrawerOpen: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  loadedModel,
  downloadedModels,
  onToggleSidebar,
  onToggleRightDrawer,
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
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const modelReady = isModelReady(loadedModel);
  const isLoading = loadedModel?.status === 'loading';

  return (
    <header className="sticky top-0 z-30 shrink-0 bg-[#090A0F]/90 backdrop-blur-md border-b border-white/[0.08]">
      <div className="flex items-center justify-between gap-2 px-3 sm:px-5 h-14">
        {/* Left: Navigation Drawer Toggle + Brand */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
            aria-label="Toggle navigation sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="hidden sm:inline-block font-display text-base font-semibold tracking-tight text-white whitespace-nowrap">
            PocketLLM
          </span>
        </div>

        {/* Center: Active Model Switcher + Unload */}
        <div className="relative flex items-center gap-1.5 min-w-0 max-w-xl" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setSwitcherOpen((prev) => !prev)}
            aria-expanded={switcherOpen}
            aria-label="Switch active GGUF model"
            className="min-h-[44px] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#12151E] hover:bg-[#171B26] border border-white/[0.08] text-left transition-colors min-w-0 cursor-pointer"
          >
            {modelReady && loadedModel ? (
              <>
                <Zap
                  className={`w-3.5 h-3.5 shrink-0 ${
                    loadedModel.backend === 'cpu' ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                />
                <span className="text-xs sm:text-sm font-medium text-white truncate max-w-[130px] sm:max-w-[210px]">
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
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          {modelReady && (
            <button
              type="button"
              onClick={onUnloadModel}
              title="Unload model and free RAM"
              aria-label="Unload active model and free RAM"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#12151E] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-500/30 text-slate-400 hover:text-rose-300 transition-colors shrink-0 cursor-pointer"
            >
              <Power className="w-4 h-4" />
            </button>
          )}

          {switcherOpen && (
            <div className="fixed inset-x-3 top-14 mt-1 sm:absolute sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:top-full sm:mt-2 sm:w-[360px] rounded-2xl bg-[#12151E] border border-white/[0.12] shadow-2xl p-2 z-50 animate-reply-enter">
              <div className="px-2.5 py-1.5 flex items-center justify-between text-xs text-slate-400 border-b border-white/[0.06]">
                <span>Downloaded GGUF Models</span>
                <span className="tabular-nums">{downloadedModels.length} ready</span>
              </div>

              <div className="max-h-64 overflow-y-auto py-1 space-y-1">
                {downloadedModels.length === 0 ? (
                  <p className="px-3 py-4 text-xs text-slate-400 text-center">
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
                        className={`w-full min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-cyan-500/15 text-white'
                            : 'hover:bg-white/[0.05] text-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{model.name}</div>
                          <div className="text-xs text-slate-400 font-mono tabular-nums">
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
                  <span>Active RAM: {formatMbToGb(loadedModel.ramFootprintMb)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSwitcherOpen(false);
                      onUnloadModel();
                    }}
                    className="text-rose-300 hover:text-rose-200 font-medium cursor-pointer"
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
                className="mt-1 w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] text-xs font-medium text-cyan-300 transition-colors cursor-pointer"
              >
                <HardDriveDownload className="w-3.5 h-3.5" />
                Browse Level 1–4 Model Hub
              </button>
            </div>
          )}
        </div>

        {/* Right: Inference Parameters Sheet Toggle */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleRightDrawer}
            aria-expanded={rightDrawerOpen}
            aria-label="Toggle inference parameters drawer"
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
              rightDrawerOpen
                ? 'bg-cyan-500/20 text-cyan-300'
                : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            <SlidersHorizontal className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Model Warmup Progress Strip */}
      {isLoading && loadedModel && (
        <div className="px-4 py-1.5 bg-[#12151E] border-t border-white/[0.06] flex items-center gap-3 text-xs">
          <div className="flex-1 h-1.5 bg-white/[0.08] rounded-full overflow-hidden">
            <div
              className="h-full bg-cyan-400 transition-all duration-200"
              style={{ width: `${loadedModel.progressPct ?? 25}%` }}
            />
          </div>
          <span className="text-cyan-300 font-mono whitespace-nowrap shrink-0 tabular-nums">
            {loadedModel.stage} ({loadedModel.progressPct ?? 0}%)
          </span>
        </div>
      )}
    </header>
  );
};
