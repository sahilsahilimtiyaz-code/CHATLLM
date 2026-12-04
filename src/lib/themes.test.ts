import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CUSTOM_COLORS,
  THEME_PRESETS,
  contrastRatio,
  inferThemeMode,
  normalizeHex,
  pickReadableForeground,
  resolveThemeTokens,
} from './themes';

test('includes all requested preset themes with readable contrast', () => {
  const ids = THEME_PRESETS.map((p) => p.id);
  assert.deepEqual(ids, ['black-blue', 'github', 'claude', 'telegram', 'white-black']);

  for (const preset of THEME_PRESETS) {
    const resolved = resolveThemeTokens({ id: preset.id, custom: DEFAULT_CUSTOM_COLORS });
    const textContrast = contrastRatio(
      resolved.cssVars['--text-primary'],
      resolved.cssVars['--bg-canvas']
    );
    assert.ok(
      textContrast >= 7,
      `Expected high text contrast for ${preset.id}, got ${textContrast.toFixed(2)}`
    );

    const btnContrast = contrastRatio(
      resolved.cssVars['--accent-fg'],
      resolved.cssVars['--accent']
    );
    assert.ok(
      btnContrast >= 4.5,
      `Expected >= 4.5 button contrast for ${preset.id}, got ${btnContrast.toFixed(2)}`
    );
  }
});

test('white-black resolves as light mode with crisp dark button text inversion', () => {
  const resolved = resolveThemeTokens({ id: 'white-black', custom: DEFAULT_CUSTOM_COLORS });
  assert.equal(resolved.mode, 'light');
  assert.equal(resolved.cssVars['--bg-canvas'], '#FFFFFF');
  assert.equal(resolved.cssVars['--accent'], '#111111');
  assert.equal(resolved.cssVars['--accent-fg'], '#FFFFFF');
});

test('custom theme automatically infers light vs dark mode and readable foregrounds', () => {
  const darkCustom = resolveThemeTokens({
    id: 'custom',
    custom: {
      canvas: '#0A0F14',
      chrome: '#0E151C',
      surface: '#141E28',
      accent: '#34D399',
      text: '#ECFDF5',
    },
  });
  assert.equal(darkCustom.mode, 'dark');
  assert.equal(darkCustom.cssVars['--accent-fg'], '#05080D');

  const lightCustom = resolveThemeTokens({
    id: 'custom',
    custom: {
      canvas: '#FAF8F5',
      chrome: '#F1EDE6',
      surface: '#EAE4DA',
      accent: '#1D4ED8',
      text: '#1C1917',
    },
  });
  assert.equal(lightCustom.mode, 'light');
  assert.equal(lightCustom.cssVars['--accent-fg'], '#FFFFFF');
});

test('normalizeHex and inferThemeMode handle shorthand and invalid values safely', () => {
  assert.equal(normalizeHex('#abc', '#000000'), '#AABBCC');
  assert.equal(normalizeHex('not-a-hex', '#123456'), '#123456');
  assert.equal(inferThemeMode('#FFFFFF'), 'light');
  assert.equal(inferThemeMode('#0D1117'), 'dark');
  assert.equal(pickReadableForeground('#22D3EE'), '#05080D');
  assert.equal(pickReadableForeground('#111111'), '#FFFFFF');
});
