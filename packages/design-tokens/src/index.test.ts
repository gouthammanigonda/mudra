import { expect, test } from 'vitest';
import { contrastRatio, getPresetColors, presetNames } from './index.js';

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
