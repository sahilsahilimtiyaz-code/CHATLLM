import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Cpu,
  ExternalLink,
  HardDriveDownload,
  Heart,
  Palette,
  Play,
  Smartphone,
} from 'lucide-react';
import type { ActiveView, GpuPerformanceSettings, HardwareProfile } from '../types';
import {
  THEME_PRESETS,
  type StoredThemePreference,
  type ThemeId,
} from '../lib/themes';

export const DEVELOPER_LINKS = [
  {
    id: 'youtube',
    platform: 'YouTube',
    handle: '@octavian-codes',
    title: 'Subscribe on YouTube',
    description:
      'Watch tutorials, local AI builds, Android engineering breakdowns, and PocketLLM updates.',
    url: 'https://youtube.com/@octavian-codes?si=sFgnNq0iy4Sy140g',
    cta: 'Open YouTube',
  },
  {
    id: 'telegram',
    platform: 'Telegram',
    handle: '@octaviancodes',
    title: 'Join Telegram Channel',
    description:
      'Get direct APK drops, early GGUF model tips, release changelogs, and community feedback.',
    url: 'https://t.me/octaviancodes',
    cta: 'Open Telegram',
  },
] as const;

interface SettingsViewProps {
  themePref: StoredThemePreference;
  activeThemeName: string;
  hardware: HardwareProfile | null;
  gpuSettings: GpuPerformanceSettings | null;
  downloadedCount: number;
  onChangeTheme: (next: StoredThemePreference) => void;
  onOpenThemePicker: () => void;
  onReplayLaunch: () => void;
  onNavigate: (view: ActiveView) => void;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
}

const YouTubeIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814ZM9.545 15.568V8.432L15.818 12l-6.273 3.568Z" />
  </svg>
);

const TelegramIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0h-.056Zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635Z" />
  </svg>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  themePref,
  activeThemeName,
  hardware,
  gpuSettings,
  downloadedCount,
  onChangeTheme,
  onOpenThemePicker,
  onReplayLaunch,
  onNavigate,
  onNotify,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyLink = async (id: string, platform: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      onNotify(`Copied ${platform} link to clipboard.`, 'success');
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2200);
    } catch {
      onNotify(`Link: ${url}`, 'info');
    }
  };

  const quickThemes: Array<{ id: ThemeId; label: string; swatch: string }> = [
    ...THEME_PRESETS.map((p) => ({ id: p.id as ThemeId, label: p.name, swatch: p.colors.accent })),
    { id: 'custom', label: 'Custom', swatch: themePref.custom.accent },
  ];

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden smooth-scroll px-4 sm:px-8 py-5 sm:py-6 pb-safe">
      <div className="max-w-4xl mx-auto space-y-6 min-w-0">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
              Settings
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-400">
              Personalize your workspace theme, jump to hardware controls, and support the developer.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 shrink-0">
            PocketLLM · Offline Local AI
          </span>
        </div>

        {/* Support the Developer */}
        <section
          aria-labelledby="support-developer-heading"
          className="rounded-2xl studio-surface overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300 shrink-0">
                <Heart className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2
                  id="support-developer-heading"
                  className="font-display text-base font-semibold text-white tracking-tight"
                >
                  Support Developer
                </h2>
                <p className="text-xs text-slate-400">
                  Built by Octavian Codes · Follow along for releases, guides, and Android builds.
                </p>
              </div>
            </div>
            <span className="text-xs font-mono text-slate-500 shrink-0">
              YouTube · Telegram
            </span>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {DEVELOPER_LINKS.map((item) => {
              const isYoutube = item.id === 'youtube';
              const isCopied = copiedId === item.id;

              return (
                <div
                  key={item.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <span
                      className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
                        isYoutube
                          ? 'bg-rose-500/12 border-rose-500/25 text-rose-400'
                          : 'bg-cyan-500/12 border-cyan-500/25 text-cyan-300'
                      }`}
                    >
                      {isYoutube ? (
                        <YouTubeIcon className="w-5 h-5" />
                      ) : (
                        <TelegramIcon className="w-5 h-5" />
                      )}
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                        <span className="text-xs font-mono text-slate-400">{item.handle}</span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed max-w-xl">
                        {item.description}
                      </p>
                      <div className="text-[11px] font-mono text-slate-500 truncate">
                        {item.url}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyLink(item.id, item.platform, item.url)}
                      aria-label={`Copy ${item.platform} link`}
                      className="tap-press min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--bg-inset)] hover:bg-[var(--bg-elevated)] border border-[var(--border-default)] text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      {isCopied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>{isCopied ? 'Copied' : 'Copy Link'}</span>
                    </button>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="tap-press min-h-[44px] px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <span>{item.cta}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Appearance & Theme */}
        <section
          aria-labelledby="appearance-settings-heading"
          className="rounded-2xl studio-surface p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="appearance-settings-heading"
                className="font-display text-sm sm:text-base font-semibold text-white"
              >
                Appearance &amp; Theme
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Active palette: <span className="font-medium text-slate-200">{activeThemeName}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onReplayLaunch}
                className="tap-press min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--bg-inset)] hover:bg-[var(--bg-elevated)] border border-[var(--border-default)] text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-cyan-300" />
                <span>Replay Intro</span>
              </button>
              <button
                type="button"
                onClick={onOpenThemePicker}
                className="tap-press min-h-[44px] px-4 py-2 rounded-xl bg-[var(--bg-inset)] hover:bg-[var(--bg-elevated)] border border-[var(--border-default)] text-xs font-semibold text-white inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Palette className="w-4 h-4 text-cyan-300" />
                <span>Open Theme Studio</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {quickThemes.map((t) => {
              const active = themePref.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    onChangeTheme({ ...themePref, id: t.id });
                    if (t.id === 'custom') {
                      onOpenThemePicker();
                    }
                  }}
                  className={`tap-press min-h-[44px] px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-cyan-500/14 border-cyan-500/40 text-white font-semibold'
                      : 'bg-[var(--bg-inset)] hover:bg-[var(--bg-elevated)] border-[var(--border-default)] text-slate-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full border border-white/25 shrink-0"
                      style={{ backgroundColor: t.swatch }}
                    />
                    <span className="truncate">{t.label}</span>
                  </span>
                  {active && <Check className="w-3.5 h-3.5 text-cyan-300 shrink-0" />}
                </button>
              );
            })}
          </div>
        </section>

        {/* Runtime & Workspace Shortcuts */}
        <section
          aria-labelledby="workspace-shortcuts-heading"
          className="rounded-2xl studio-surface overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-[var(--border-subtle)]">
            <h2
              id="workspace-shortcuts-heading"
              className="font-display text-sm sm:text-base font-semibold text-white"
            >
              Runtime &amp; Storage
            </h2>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => onNavigate('gpu')}
              className="tap-press w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Cpu className="w-4 h-4 text-cyan-300 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white">GPU &amp; Compute Studio</div>
                  <div className="text-xs text-slate-400 font-mono tabular-nums truncate">
                    {(gpuSettings?.backend ?? 'vulkan').toUpperCase()} ·{' '}
                    {gpuSettings?.kvCacheType ?? 'Q8_0'} KV-cache ·{' '}
                    {gpuSettings?.nCtx?.toLocaleString() ?? '4,096'} ctx
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('models')}
              className="tap-press w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <HardDriveDownload className="w-4 h-4 text-cyan-300 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white">Local GGUF Models</div>
                  <div className="text-xs text-slate-400 font-mono tabular-nums truncate">
                    {downloadedCount} downloaded offline · Level 1–4 catalog
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('android')}
              className="tap-press w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Smartphone className="w-4 h-4 text-cyan-300 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white">Android Native Bridge &amp; APK</div>
                  <div className="text-xs text-slate-400 font-mono tabular-nums truncate">
                    {hardware ? `${hardware.deviceModel} · ${hardware.socName}` : 'Device telemetry & build pipeline'}
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
