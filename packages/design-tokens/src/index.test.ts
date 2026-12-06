import { expect, test } from 'vitest';
import {
  contrastRatio,
  getDensityDimensions,
  getPresetColors,
  getPresetSemanticColors,
  getRadiusTokens,
  presetNames,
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
