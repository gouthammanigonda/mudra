import { getPresetEditableTheme, presetNames, resolveTheme } from '@mudra/design-tokens';
import { expect, test } from 'vitest';
import { getThemeVariables } from './themeVariables';

test('scoped variables map all preset colors without a separate palette', () => {
  for (const preset of presetNames) {
    const theme = resolveTheme(preset);
    const variables = getThemeVariables(theme);
    expect(variables['--primary']).toBe(theme.colors.primary);
    expect(variables['--on-primary']).toBe(theme.colors.onPrimary);
    expect(variables['--button-bg']).toBe('var(--primary)');
    expect(variables['--type-body-size']).toBe('0.875rem');
    expect(Object.isFrozen(variables)).toBe(true);
  }
});

test('custom dimensions stay isolated from the base theme', () => {
  const base = resolveTheme('Light');
  const custom = resolveTheme('Light', {
    ...getPresetEditableTheme('Light'),
    baseRadius: 16,
    baseFontSize: 18,
    density: 'Comfortable',
  });
  expect(getThemeVariables(custom)['--radius']).toBe('1rem');
  expect(getThemeVariables(custom)['--control']).toBe('3rem');
  expect(getThemeVariables(custom)['--type-body-size']).toBe('1.125rem');
  expect(getThemeVariables(base)['--radius']).toBe('0.5rem');
});
