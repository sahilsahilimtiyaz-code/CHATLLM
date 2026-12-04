import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Palette, RotateCcw, Sliders, Sparkles, X } from 'lucide-react';
import {
  contrastRatio,
  DEFAULT_CUSTOM_COLORS,
  inferThemeMode,
  normalizeHex,
  pickReadableForeground,
  THEME_PRESETS,
  type CustomThemeColors,
  type StoredThemePreference,
  type ThemeId,
} from '../lib/themes';

interface ThemePickerModalProps {
  open: boolean;
  preference: StoredThemePreference;
  onChangePreference: (next: StoredThemePreference) => void;
  onClose: () => void;
}

const CUSTOM_STARTERS: Array<{ label: string; colors: CustomThemeColors }> = [
  {
    label: 'Midnight Violet',
    colors: { ...DEFAULT_CUSTOM_COLORS },
  },
  {
    label: 'Emerald OLED',
    colors: {
      canvas: '#040806',
      chrome: '#09110D',
      surface: '#101C16',
      accent: '#10B981',
      text: '#ECFDF5',
    },
  },
  {
    label: 'Warm Paper',
    colors: {
      canvas: '#FAF7F2',
      chrome: '#F2ECE2',
      surface: '#EAE2D5',
      accent: '#B45309',
      text: '#1C1917',
    },
  },
  {
    label: 'Nord Frost',
    colors: {
      canvas: '#2E3440',
      chrome: '#242933',
      surface: '#3B4252',
      accent: '#88C0D0',
      text: '#ECEFF4',
    },
  },
];

const COLOR_FIELDS: Array<{ key: keyof CustomThemeColors; label: string; hint: string }> = [
  { key: 'canvas', label: 'Canvas', hint: 'Main background' },
  { key: 'chrome', label: 'Sidebar', hint: 'Navigation rail' },
  { key: 'surface', label: 'Surface', hint: 'Cards & inputs' },
  { key: 'accent', label: 'Accent', hint: 'Buttons & focus' },
  { key: 'text', label: 'Text', hint: 'Primary copy' },
];

interface SwatchPreviewProps {
  canvas: string;
  chrome: string;
  surface: string;
  accent: string;
  text: string;
}

const MiniThemePreview: React.FC<SwatchPreviewProps> = ({
  canvas,
  chrome,
  surface,
  accent,
  text,
}) => {
  const accentFg = pickReadableForeground(accent);
  const borderTint =
    inferThemeMode(canvas) === 'light' ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.11)';

  return (
    <div
      className="w-full h-16 rounded-xl overflow-hidden flex border"
      style={{ backgroundColor: canvas, borderColor: borderTint }}
      aria-hidden="true"
    >
      {/* Mini sidebar rail */}
      <div
        className="w-[28%] h-full p-1.5 flex flex-col justify-between border-r"
        style={{ backgroundColor: chrome, borderColor: borderTint }}
      >
        <div
          className="h-2.5 w-full rounded-sm flex items-center justify-center"
          style={{ backgroundColor: accent }}
        >
          <span
            className="w-3 h-[2px] rounded-full opacity-90"
            style={{ backgroundColor: accentFg }}
          />
        </div>
        <div className="space-y-1">
          <div className="h-1 w-4/5 rounded-full opacity-45" style={{ backgroundColor: text }} />
          <div className="h-1 w-3/5 rounded-full opacity-25" style={{ backgroundColor: text }} />
        </div>
      </div>

      {/* Mini chat canvas */}
      <div className="flex-1 p-2 flex flex-col justify-between">
        <div className="flex justify-end">
          <div
            className="h-3.5 w-3/5 rounded-md px-1.5 flex items-center"
            style={{ backgroundColor: surface, border: `1px solid ${borderTint}` }}
          >
            <div className="h-1 w-3/4 rounded-full opacity-75" style={{ backgroundColor: text }} />
          </div>
        </div>
        <div className="space-y-1">
          <div className="h-1 w-4/5 rounded-full opacity-70" style={{ backgroundColor: text }} />
          <div className="h-1 w-1/2 rounded-full opacity-40" style={{ backgroundColor: text }} />
        </div>
        <div className="flex items-center gap-1">
          <div
            className="flex-1 h-2.5 rounded-sm"
            style={{ backgroundColor: surface, border: `1px solid ${borderTint}` }}
          />
          <div className="w-3.5 h-2.5 rounded-sm" style={{ backgroundColor: accent }} />
        </div>
      </div>
    </div>
  );
};

export const ThemePickerModal: React.FC<ThemePickerModalProps> = ({
  open,
  preference,
  onChangePreference,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const selectTheme = (id: ThemeId) => {
    onChangePreference({ ...preference, id });
  };

  const updateCustomColor = (key: keyof CustomThemeColors, value: string) => {
    onChangePreference({
      id: 'custom',
      custom: {
        ...preference.custom,
        [key]: value,
      },
    });
  };

  const commitCustomHex = (key: keyof CustomThemeColors, raw: string) => {
    const normalized = normalizeHex(raw, preference.custom[key]);
    updateCustomColor(key, normalized);
  };

  const textContrast = contrastRatio(preference.custom.text, preference.custom.canvas);
  const buttonFg = pickReadableForeground(preference.custom.accent);
  const buttonContrast = contrastRatio(buttonFg, preference.custom.accent);
  const customMode = inferThemeMode(preference.custom.canvas);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="theme-studio-title"
        >
          {/* Scrim */}
          <motion.div
            key="theme-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            aria-hidden="true"
          />

          {/* Modal Sheet */}
          <motion.div
            key="theme-sheet"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-2xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-[0_28px_80px_-16px_rgba(0,0,0,0.85)] overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-chrome)] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300 shrink-0">
                  <Palette className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="theme-studio-title"
                    className="font-display text-base font-semibold tracking-tight text-white truncate"
                  >
                    Theme Studio
                  </h2>
                  <p className="text-xs text-slate-400 truncate">
                    Switch workspace palettes or build your own custom theme.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Theme Studio"
                className="tap-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto smooth-scroll p-4 sm:p-5 space-y-5">
              {/* 6 Theme Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {THEME_PRESETS.map((preset) => {
                  const isActive = preference.id === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => selectTheme(preset.id)}
                      aria-pressed={isActive}
                      className={`tap-press group relative text-left p-2.5 rounded-2xl border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[var(--bg-elevated)] border-cyan-400 shadow-[0_0_0_1px_var(--accent)]'
                          : 'bg-[var(--bg-chrome)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <MiniThemePreview
                        canvas={preset.colors.canvas}
                        chrome={preset.colors.chrome}
                        surface={preset.colors.surface}
                        accent={preset.colors.accent}
                        text={preset.colors.textPrimary}
                      />
                      <div className="mt-2.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            {preset.name}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {preset.subtitle}
                          </div>
                        </div>
                        {isActive && (
                          <span className="w-5 h-5 rounded-full bg-cyan-400 text-[var(--accent-fg)] flex items-center justify-center shrink-0 mt-0.5">
                            <Check className="w-3 h-3 stroke-[2.75]" />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}

                {/* Custom Theme Card */}
                <button
                  type="button"
                  onClick={() => selectTheme('custom')}
                  aria-pressed={preference.id === 'custom'}
                  className={`tap-press group relative text-left p-2.5 rounded-2xl border transition-all cursor-pointer ${
                    preference.id === 'custom'
                      ? 'bg-[var(--bg-elevated)] border-cyan-400 shadow-[0_0_0_1px_var(--accent)]'
                      : 'bg-[var(--bg-chrome)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <MiniThemePreview
                    canvas={preference.custom.canvas}
                    chrome={preference.custom.chrome}
                    surface={preference.custom.surface}
                    accent={preference.custom.accent}
                    text={preference.custom.text}
                  />
                  <div className="mt-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white flex items-center gap-1.5 truncate">
                        <Sliders className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                        <span>Custom</span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        Your palette · live preview
                      </div>
                    </div>
                    {preference.id === 'custom' && (
                      <span className="w-5 h-5 rounded-full bg-cyan-400 text-[var(--accent-fg)] flex items-center justify-center shrink-0 mt-0.5">
                        <Check className="w-3 h-3 stroke-[2.75]" />
                      </span>
                    )}
                  </div>
                </button>
              </div>

              {/* Custom Builder Panel */}
              <AnimatePresence initial={false}>
                {preference.id === 'custom' && (
                  <motion.section
                    key="custom-builder"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    aria-label="Custom theme color builder"
                    className="rounded-2xl bg-[var(--bg-chrome)] border border-[var(--border-default)] p-4 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-cyan-300" />
                        <h3 className="text-sm font-semibold text-white">Custom Palette Builder</h3>
                        <span className="text-[11px] font-mono text-slate-400 capitalize">
                          · {customMode} mode
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onChangePreference({
                            id: 'custom',
                            custom: { ...DEFAULT_CUSTOM_COLORS },
                          })
                        }
                        className="tap-press min-h-[36px] px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-[var(--border-default)] text-xs font-medium text-slate-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset Custom
                      </button>
                    </div>

                    {/* Quick Starters */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-medium text-slate-400 mr-1">Starters:</span>
                      {CUSTOM_STARTERS.map((starter) => (
                        <button
                          key={starter.label}
                          type="button"
                          onClick={() =>
                            onChangePreference({
                              id: 'custom',
                              custom: { ...starter.colors },
                            })
                          }
                          className="tap-press min-h-[34px] px-2.5 py-1 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-[var(--border-default)] text-xs text-slate-200 inline-flex items-center gap-2 cursor-pointer"
                        >
                          <span className="inline-flex items-center -space-x-1">
                            <span
                              className="w-3 h-3 rounded-full border border-white/20"
                              style={{ backgroundColor: starter.colors.canvas }}
                            />
                            <span
                              className="w-3 h-3 rounded-full border border-white/20"
                              style={{ backgroundColor: starter.colors.accent }}
                            />
                          </span>
                          <span>{starter.label}</span>
                        </button>
                      ))}
                    </div>

                    {/* 5 Color Pickers */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {COLOR_FIELDS.map((field) => {
                        const hexVal = preference.custom[field.key];
                        const safeColorValue = normalizeHex(
                          hexVal,
                          DEFAULT_CUSTOM_COLORS[field.key]
                        );
                        return (
                          <div
                            key={field.key}
                            className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center gap-2.5"
                          >
                            <label
                              className="relative w-9 h-9 rounded-lg border border-[var(--border-strong)] overflow-hidden shrink-0 cursor-pointer"
                              style={{ backgroundColor: safeColorValue }}
                              aria-label={`${field.label} color picker`}
                            >
                              <input
                                type="color"
                                value={safeColorValue}
                                onChange={(e) => updateCustomColor(field.key, e.target.value.toUpperCase())}
                                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                              />
                            </label>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-1">
                                <span className="text-xs font-semibold text-white">
                                  {field.label}
                                </span>
                                <span className="text-[10px] text-slate-500 truncate">
                                  {field.hint}
                                </span>
                              </div>
                              <input
                                type="text"
                                aria-label={`${field.label} hex color`}
                                value={hexVal}
                                onChange={(e) => updateCustomColor(field.key, e.target.value)}
                                onBlur={(e) => commitCustomHex(field.key, e.target.value)}
                                maxLength={7}
                                className="mt-1 w-full bg-transparent border-b border-[var(--border-subtle)] focus:border-cyan-400 focus:outline-none text-xs font-mono text-slate-200 uppercase"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Contrast Readout */}
                    <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 font-mono tabular-nums">
                      <span>
                        Text contrast{' '}
                        <strong
                          className={
                            textContrast >= 4.5 ? 'text-emerald-400' : 'text-amber-400'
                          }
                        >
                          {textContrast.toFixed(1)}:1
                        </strong>{' '}
                        · Button contrast{' '}
                        <strong
                          className={
                            buttonContrast >= 4.5 ? 'text-emerald-400' : 'text-amber-400'
                          }
                        >
                          {buttonContrast.toFixed(1)}:1
                        </strong>
                      </span>
                      <span className="text-[11px] font-sans text-slate-500">
                        Saved automatically
                      </span>
                    </div>
                  </motion.section>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
