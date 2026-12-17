import { expect, test } from 'vitest';
import {
  contrastRatio,
  editableColorKeys,
  getDensityDimensions,
  getLinkColor,
  getPresetColors,
  getPresetEditableTheme,
  getPresetSemanticColors,
  getRadiusTokens,
  parseEditableTheme,
  parseWireThemeTokens,
  presetNames,
  resolveTheme,
  spacingScale,
} from './index.js';

test('five immutable canonical palettes', () => {
  expect(presetNames).toEqual(['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']);
  expect(getPresetColors('Light').primary).toBe('#A34630');
  expect(Object.isFrozen(getPresetColors('Dark'))).toBe(true);
});
test('core text pairs meet normal text contrast', () => {
  for (const name of presetNames) {
    const colors = getPresetColors(name);
    expect(contrastRatio(colors.text, colors.canvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.text, colors.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.primary, colors.onPrimary)).toBeGreaterThanOrEqual(4.5);
  }
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21);
  expect(() => contrastRatio('red', '#FFFFFF')).toThrow();
});

test('canonical interactive state derivations preserve approved preset values', () => {
  const light = getPresetSemanticColors('Light');
  const dark = getPresetSemanticColors('Dark');
  expect(light.primaryHover).toBe('#99432F');
  expect(light.primaryPressed).toBe('#8F402D');
  expect(dark.primaryHover).toBe('#EE8E75');
  expect(light.secondaryHover).toBe('#F2F2F2');
  for (const name of presetNames) {
    const colors = getPresetSemanticColors(name);
    expect(colors.primary).toBe(getPresetColors(name).primary);
    expect(colors.onPrimary).toBe(getPresetColors(name).onPrimary);
    expect(Object.isFrozen(colors)).toBe(true);
    expect(getPresetSemanticColors(name)).toEqual(colors);
  }
});

test('approved sizing tokens and rejection of invalid radii', () => {
  expect(spacingScale).toEqual([0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64]);
  expect(getDensityDimensions('Compact')).toEqual({
    controlMinHeight: 32,
    rowMinHeight: 40,
    controlPadding: 8,
  });
  expect(getDensityDimensions('Default')).toEqual({
    controlMinHeight: 40,
    rowMinHeight: 48,
    controlPadding: 12,
  });
  expect(getDensityDimensions('Comfortable')).toEqual({
    controlMinHeight: 48,
    rowMinHeight: 56,
    controlPadding: 16,
  });
  expect(getRadiusTokens()).toEqual({ control: 8, card: 12, major: 16, small: 4 });
  expect(getRadiusTokens(4)).toEqual({ control: 4, card: 8, major: 12, small: 0 });
  expect(getRadiusTokens(16)).toEqual({ control: 16, card: 20, major: 24, small: 12 });
  for (const value of [3, 5, 8.5, 18, NaN, Infinity]) {
    expect(() => getRadiusTokens(value)).toThrow();
  }
});

test('all five defaults preserve canonical colors and pass the initial contrast matrix', () => {
  for (const preset of presetNames) {
    const theme = resolveTheme(preset);
    expect(theme.colors).toEqual(getPresetSemanticColors(preset));
    expect(theme.contrastFailures).toEqual([]);
    expect(Object.keys(theme.editable)).toHaveLength(20);
    expect(theme.typography.body).toEqual({ size: 14, lineHeight: 22, weight: 400 });
  }
  expect(editableColorKeys).toHaveLength(13);
});

test('custom colors are normalized and invalid or unapproved input is rejected', () => {
  const base = getPresetEditableTheme('Light');
  const custom = parseEditableTheme({ ...base, primary: '#abcdef' });
  expect(custom.primary).toBe('#ABCDEF');
  expect(base.primary).toBe('#A34630');
  expect(Object.isFrozen(custom)).toBe(true);
  for (const input of [
    { ...base, primary: '#fff' },
    { ...base, primary: '#12345678' },
    { ...base, primary: 'var(--unsafe)' },
    { ...base, onPrimary: '#FFFFFF' },
    { ...base, uiFamily: 'Other' },
    { ...base, bodyWeight: 600 },
    { ...base, emphasisWeight: 400 },
    { ...base, baseFontSize: 14.5 },
    { ...base, baseFontSize: 19 },
    { ...base, baseRadius: 7 },
    { ...base, density: 'Tiny' },
    { ...base, shadow: 'custom' },
    {},
    null,
    [],
  ]) {
    expect(() => parseEditableTheme(input)).toThrow();
  }
});

test('custom foreground and status tints are derived without changing the base', () => {
  const base = getPresetEditableTheme('Light');
  const theme = resolveTheme('Light', { ...base, primary: '#000000', success: '#000000' });
  expect(theme.colors.onPrimary).toBe('#FFFFFF');
  expect(theme.colors.successTint).toBe('#E0E0E0');
  expect(theme.colors.warningTint).toBe(getPresetColors('Light').warningTint);
  expect(resolveTheme('Light').colors).toEqual(getPresetSemanticColors('Light'));
  const unreadable = resolveTheme('Light', { ...base, primary: '#FFFFFF', text: '#FFFFFF' });
  expect(unreadable.colors.onPrimary).toBe('#171717');
  expect(unreadable.contrastFailures.some((failure) => failure.component === 'Body text')).toBe(
    true,
  );
  const mutedPrimary = resolveTheme('Light', { ...base, primary: '#BBBBBB' });
  expect(getLinkColor(mutedPrimary.colors, 'surface')).toBe(base.text);
});

test('custom typography and density preserve fixed role weights and layout bounds', () => {
  const theme = resolveTheme('Dark', {
    ...getPresetEditableTheme('Dark'),
    baseFontSize: 18,
    baseRadius: 16,
    density: 'Comfortable',
    uiFamily: 'system sans-serif',
    bodyWeight: 500,
    emphasisWeight: 700,
    shadow: 'Raised',
  });
  expect(theme.typography.body).toEqual({ size: 18, lineHeight: 28, weight: 500 });
  expect(theme.typography.cardTitle.weight).toBe(700);
  expect(theme.typography.hero.weight).toBe(400);
  expect(theme.typography.metadata.weight).toBe(500);
  expect(theme.typography.mobileInput.size).toBe(21);
  expect(theme.radius.major).toBe(24);
  expect(theme.density.controlMinHeight).toBe(48);
  expect(theme.shadow).toBe('0 8px 24px #00000024');
});

test('editable theme rejects missing, replaced, and inherited required keys', () => {
  const base = getPresetEditableTheme('Light');
  const incomplete = Object.fromEntries(Object.entries(base).filter(([key]) => key !== 'focus'));
  expect(() => parseEditableTheme(incomplete)).toThrow();
  expect(() => parseEditableTheme({ ...incomplete, extraColor: base.focus })).toThrow();
  expect(() =>
    parseEditableTheme(Object.assign(Object.create({ focus: base.focus }), incomplete)),
  ).toThrow();
});

test('readable text does not excuse an inaccessible interactive state', () => {
  const base = getPresetEditableTheme('Light');
  const theme = resolveTheme('Light', { ...base, focus: base.canvas });
  expect(contrastRatio(theme.colors.text, theme.colors.canvas)).toBeGreaterThanOrEqual(4.5);
  expect(theme.contrastFailures).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        foreground: 'focus',
        background: 'canvas',
        minimum: 3,
        component: 'Focus ring',
      }),
    ]),
  );
});

test('normalized custom colors do not mutate the input or canonical preset', () => {
  const base = getPresetEditableTheme('Light');
  const input = { ...base, primary: base.primary.toLowerCase() };
  const resolved = resolveTheme('Light', input);
  expect(resolved.editable.primary).toBe(base.primary);
  expect(input.primary).toBe(base.primary.toLowerCase());
  expect(getPresetEditableTheme('Light')).toEqual(base);
});

test('version-one wire tokens map the font enum and reject invalid versions and contrast', () => {
  const base = getPresetEditableTheme('Light');
  const tokens = { ...base, uiFamily: 'system', primary: base.primary.toLowerCase() };
  expect(parseWireThemeTokens('Light', 1, tokens)).toEqual({
    ...base,
    uiFamily: 'system',
  });
  expect(parseWireThemeTokens('Light', 1, base)).toEqual(base);
  for (const input of [
    { ...tokens, uiFamily: 'system sans-serif' },
    { ...tokens, extra: true },
    { ...tokens, focus: base.canvas },
  ]) {
    expect(() => parseWireThemeTokens('Light', 1, input)).toThrow();
  }
  expect(() => parseWireThemeTokens('Light', 2, tokens)).toThrow();
});
