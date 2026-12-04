export type ThemeId =
  | 'black-blue'
  | 'github'
  | 'claude'
  | 'telegram'
  | 'white-black'
  | 'custom';

export type ThemeMode = 'dark' | 'light';

export interface CustomThemeColors {
  canvas: string;
  chrome: string;
  surface: string;
  accent: string;
  text: string;
}

export interface ThemePreset {
  id: Exclude<ThemeId, 'custom'>;
  name: string;
  subtitle: string;
  mode: ThemeMode;
  colors: {
    canvas: string;
    chrome: string;
    surface: string;
    elevated: string;
    inset: string;
    codeHeader: string;
    accent: string;
    accentHover: string;
    accentText: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    textFaint: string;
  };
}

export interface StoredThemePreference {
  id: ThemeId;
  custom: CustomThemeColors;
}

export const THEME_STORAGE_KEY = 'pocketllm_theme_v1';

export const DEFAULT_CUSTOM_COLORS: CustomThemeColors = {
  canvas: '#0C0A14',
  chrome: '#120F1E',
  surface: '#1A162B',
  accent: '#A855F7',
  text: '#F3F0FF',
};

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'black-blue',
    name: 'Black & Blue',
    subtitle: 'Obsidian studio · electric cyan',
    mode: 'dark',
    colors: {
      canvas: '#07080D',
      chrome: '#0B0D14',
      surface: '#10131C',
      elevated: '#161B28',
      inset: '#0A0C12',
      codeHeader: '#121622',
      accent: '#22D3EE',
      accentHover: '#67E8F9',
      accentText: '#67E8F9',
      textPrimary: '#F1F5F9',
      textSecondary: '#CBD5E1',
      textMuted: '#94A3B8',
      textFaint: '#64748B',
    },
  },
  {
    id: 'github',
    name: 'GitHub',
    subtitle: 'Carbon slate · GitHub blue',
    mode: 'dark',
    colors: {
      canvas: '#0D1117',
      chrome: '#010409',
      surface: '#161B22',
      elevated: '#21262D',
      inset: '#0D1117',
      codeHeader: '#161B22',
      accent: '#2F81F7',
      accentHover: '#58A6FF',
      accentText: '#58A6FF',
      textPrimary: '#E6EDF3',
      textSecondary: '#C9D1D9',
      textMuted: '#8B949E',
      textFaint: '#6E7681',
    },
  },
  {
    id: 'claude',
    name: 'Claude',
    subtitle: 'Warm charcoal · terracotta clay',
    mode: 'dark',
    colors: {
      canvas: '#1A1816',
      chrome: '#141210',
      surface: '#24211D',
      elevated: '#2E2A24',
      inset: '#171513',
      codeHeader: '#2B2722',
      accent: '#D97757',
      accentHover: '#E58D6E',
      accentText: '#E89B7E',
      textPrimary: '#F5F1EB',
      textSecondary: '#D8D1C7',
      textMuted: '#A89F93',
      textFaint: '#7D756A',
    },
  },
  {
    id: 'telegram',
    name: 'Telegram',
    subtitle: 'Night navy · sky azure',
    mode: 'dark',
    colors: {
      canvas: '#0E1621',
      chrome: '#17212B',
      surface: '#1C2836',
      elevated: '#243447',
      inset: '#101A26',
      codeHeader: '#1F2E3F',
      accent: '#5288C1',
      accentHover: '#6AB2F2',
      accentText: '#7CC2FF',
      textPrimary: '#F5F7FA',
      textSecondary: '#D2DCE6',
      textMuted: '#8FA2B5',
      textFaint: '#63788C',
    },
  },
  {
    id: 'white-black',
    name: 'White & Black',
    subtitle: 'Swiss paper · pure monochrome',
    mode: 'light',
    colors: {
      canvas: '#FFFFFF',
      chrome: '#F7F7F8',
      surface: '#F3F4F6',
      elevated: '#E9EBEE',
      inset: '#FFFFFF',
      codeHeader: '#ECEEF2',
      accent: '#111111',
      accentHover: '#2B2B2B',
      accentText: '#0A0A0A',
      textPrimary: '#0A0A0A',
      textSecondary: '#27272A',
      textMuted: '#52525B',
      textFaint: '#71717A',
    },
  },
];

export function normalizeHex(value: string, fallback: string): string {
  const cleaned = value.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((c) => c + c)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const safe = normalizeHex(hex, '#07080D').slice(1);
  return {
    r: parseInt(safe.slice(0, 2), 16),
    g: parseInt(safe.slice(2, 4), 16),
    b: parseInt(safe.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, ratioB));
  return rgbToHex(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t
  );
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function inferThemeMode(canvasHex: string): ThemeMode {
  return relativeLuminance(canvasHex) > 0.35 ? 'light' : 'dark';
}

export function pickReadableForeground(bgHex: string): string {
  const darkContrast = contrastRatio(bgHex, '#05080D');
  const lightContrast = contrastRatio(bgHex, '#FFFFFF');
  return darkContrast >= lightContrast ? '#05080D' : '#FFFFFF';
}

export interface ResolvedThemeTokens {
  id: ThemeId;
  name: string;
  mode: ThemeMode;
  cssVars: Record<string, string>;
  themeColor: string;
}

export function resolveThemeTokens(pref: StoredThemePreference): ResolvedThemeTokens {
  const preset = THEME_PRESETS.find((t) => t.id === pref.id);

  if (preset) {
    const mode = preset.mode;
    const isLight = mode === 'light';
    const c = preset.colors;
    const accentFg = pickReadableForeground(c.accent);
    const { r: ar, g: ag, b: ab } = hexToRgb(c.accent);

    return {
      id: preset.id,
      name: preset.name,
      mode,
      themeColor: c.canvas,
      cssVars: {
        '--bg-canvas': c.canvas,
        '--bg-chrome': c.chrome,
        '--bg-surface': c.surface,
        '--bg-elevated': c.elevated,
        '--bg-inset': c.inset,
        '--bg-code-header': c.codeHeader,
        '--bg-hover': isLight ? 'rgba(15, 23, 42, 0.055)' : 'rgba(255, 255, 255, 0.055)',
        '--bg-active': isLight ? 'rgba(15, 23, 42, 0.09)' : 'rgba(255, 255, 255, 0.09)',
        '--border-subtle': isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.065)',
        '--border-default': isLight ? 'rgba(15, 23, 42, 0.13)' : 'rgba(255, 255, 255, 0.09)',
        '--border-strong': isLight ? 'rgba(15, 23, 42, 0.22)' : 'rgba(255, 255, 255, 0.16)',
        '--specular-edge': isLight ? 'rgba(255, 255, 255, 0.7)' : 'rgba(255, 255, 255, 0.05)',
        '--text-primary': c.textPrimary,
        '--text-secondary': c.textSecondary,
        '--text-muted': c.textMuted,
        '--text-faint': c.textFaint,
        '--accent': c.accent,
        '--accent-hover': c.accentHover,
        '--accent-text': c.accentText,
        '--accent-fg': accentFg,
        '--accent-rgb': `${ar}, ${ag}, ${ab}`,
        '--accent-soft': `rgba(${ar}, ${ag}, ${ab}, ${isLight ? 0.1 : 0.16})`,
        '--accent-border': `rgba(${ar}, ${ag}, ${ab}, ${isLight ? 0.26 : 0.34})`,
        '--ambient-glow': isLight
          ? `rgba(${ar}, ${ag}, ${ab}, 0.03)`
          : `rgba(${ar}, ${ag}, ${ab}, 0.065)`,
      },
    };
  }

  // Custom theme synthesis with automatic light/dark adaptation & contrast safety
  const canvas = normalizeHex(pref.custom.canvas, DEFAULT_CUSTOM_COLORS.canvas);
  const chrome = normalizeHex(pref.custom.chrome, DEFAULT_CUSTOM_COLORS.chrome);
  const surface = normalizeHex(pref.custom.surface, DEFAULT_CUSTOM_COLORS.surface);
  const accent = normalizeHex(pref.custom.accent, DEFAULT_CUSTOM_COLORS.accent);
  const textPrimary = normalizeHex(pref.custom.text, DEFAULT_CUSTOM_COLORS.text);

  const mode = inferThemeMode(canvas);
  const isLight = mode === 'light';
  const elevated = isLight ? mixHex(surface, '#000000', 0.06) : mixHex(surface, '#FFFFFF', 0.07);
  const inset = isLight ? mixHex(canvas, '#FFFFFF', 0.5) : mixHex(canvas, '#000000', 0.18);
  const codeHeader = isLight ? mixHex(surface, '#000000', 0.04) : mixHex(surface, '#FFFFFF', 0.04);
  const accentHover = isLight ? mixHex(accent, '#000000', 0.14) : mixHex(accent, '#FFFFFF', 0.16);
  const accentText =
    contrastRatio(accent, surface) >= 3.4
      ? accent
      : isLight
        ? mixHex(accent, '#000000', 0.35)
        : mixHex(accent, '#FFFFFF', 0.35);
  const accentFg = pickReadableForeground(accent);

  const textSecondary = mixHex(textPrimary, canvas, 0.18);
  const textMuted = mixHex(textPrimary, canvas, 0.42);
  const textFaint = mixHex(textPrimary, canvas, 0.58);
  const { r: ar, g: ag, b: ab } = hexToRgb(accent);

  return {
    id: 'custom',
    name: 'Custom',
    mode,
    themeColor: canvas,
    cssVars: {
      '--bg-canvas': canvas,
      '--bg-chrome': chrome,
      '--bg-surface': surface,
      '--bg-elevated': elevated,
      '--bg-inset': inset,
      '--bg-code-header': codeHeader,
      '--bg-hover': isLight ? 'rgba(15, 23, 42, 0.055)' : 'rgba(255, 255, 255, 0.055)',
      '--bg-active': isLight ? 'rgba(15, 23, 42, 0.09)' : 'rgba(255, 255, 255, 0.09)',
      '--border-subtle': isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.07)',
      '--border-default': isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.1)',
      '--border-strong': isLight ? 'rgba(15, 23, 42, 0.24)' : 'rgba(255, 255, 255, 0.17)',
      '--specular-edge': isLight ? 'rgba(255, 255, 255, 0.7)' : 'rgba(255, 255, 255, 0.05)',
      '--text-primary': textPrimary,
      '--text-secondary': textSecondary,
      '--text-muted': textMuted,
      '--text-faint': textFaint,
      '--accent': accent,
      '--accent-hover': accentHover,
      '--accent-text': accentText,
      '--accent-fg': accentFg,
      '--accent-rgb': `${ar}, ${ag}, ${ab}`,
      '--accent-soft': `rgba(${ar}, ${ag}, ${ab}, ${isLight ? 0.12 : 0.16})`,
      '--accent-border': `rgba(${ar}, ${ag}, ${ab}, ${isLight ? 0.28 : 0.36})`,
      '--ambient-glow': isLight
        ? `rgba(${ar}, ${ag}, ${ab}, 0.035)`
        : `rgba(${ar}, ${ag}, ${ab}, 0.07)`,
    },
  };
}

export function loadStoredTheme(): StoredThemePreference {
  const fallback: StoredThemePreference = {
    id: 'black-blue',
    custom: { ...DEFAULT_CUSTOM_COLORS },
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredThemePreference>;
    const validIds: ThemeId[] = [
      'black-blue',
      'github',
      'claude',
      'telegram',
      'white-black',
      'custom',
    ];
    const id = validIds.includes(parsed.id as ThemeId) ? (parsed.id as ThemeId) : 'black-blue';
    const custom: CustomThemeColors = {
      canvas: normalizeHex(parsed.custom?.canvas ?? '', DEFAULT_CUSTOM_COLORS.canvas),
      chrome: normalizeHex(parsed.custom?.chrome ?? '', DEFAULT_CUSTOM_COLORS.chrome),
      surface: normalizeHex(parsed.custom?.surface ?? '', DEFAULT_CUSTOM_COLORS.surface),
      accent: normalizeHex(parsed.custom?.accent ?? '', DEFAULT_CUSTOM_COLORS.accent),
      text: normalizeHex(parsed.custom?.text ?? '', DEFAULT_CUSTOM_COLORS.text),
    };
    return { id, custom };
  } catch {
    return fallback;
  }
}

export function saveStoredTheme(pref: StoredThemePreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(pref));
  } catch {
    // ignore storage restrictions (e.g. Android WebView without domStorage)
  }
}

export function applyThemeToDocument(pref: StoredThemePreference): ResolvedThemeTokens {
  const resolved = resolveThemeTokens(pref);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.theme = resolved.id;
    root.dataset.themeMode = resolved.mode;
    root.classList.toggle('dark', resolved.mode === 'dark');
    root.classList.toggle('light', resolved.mode === 'light');
    root.style.colorScheme = resolved.mode;

    for (const [key, val] of Object.entries(resolved.cssVars)) {
      root.style.setProperty(key, val);
    }

    const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.content = resolved.themeColor;
    }
  }
  return resolved;
}
