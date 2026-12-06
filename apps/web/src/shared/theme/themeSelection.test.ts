import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import { expect, test } from 'vitest';
import { resolveScopeTheme } from './themeSelection';

test('anonymous and guest modes always resolve Light', () => {
  for (const mode of ['public', 'guest'] as const) {
    for (const preset of presetNames) {
      expect(resolveScopeTheme(mode, { kind: 'preset', preset }, true).theme.preset).toBe('Light');
    }
    expect(resolveScopeTheme(mode, { kind: 'system' }, true).theme.preset).toBe('Light');
  }
});

test('system follows only Light and Dark, and registered presets stay explicit', () => {
  expect(resolveScopeTheme('registered', { kind: 'system' }, true).theme.preset).toBe('Dark');
  expect(resolveScopeTheme('registered', { kind: 'system' }, false).theme.preset).toBe('Light');
  expect(
    resolveScopeTheme('registered', { kind: 'preset', preset: 'Voltage' }, true).theme.preset,
  ).toBe('Voltage');
});

test('preview retains contrast failures while registered configuration falls back', () => {
  const selection = {
    kind: 'custom',
    preset: 'Light',
    editable: { ...getPresetEditableTheme('Light'), text: '#FFFFFF' },
  } as const;
  const preview = resolveScopeTheme('preview', selection, false);
  expect(preview.theme.contrastFailures.length).toBeGreaterThan(0);
  expect(preview.theme.colors.text).toBe('#FFFFFF');

  const active = resolveScopeTheme('registered', selection, false);
  expect(active.fallback).toBe('contrast-failure');
  expect(active.theme.colors.text).toBe(getPresetEditableTheme('Light').text);

  const invalid = { ...selection, editable: { text: 'invalid' } };
  expect(resolveScopeTheme('registered', invalid, false).fallback).toBe('invalid-values');
  expect(() => resolveScopeTheme('preview', invalid, false)).toThrow();
});
