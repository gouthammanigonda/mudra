import { expect, test } from 'vitest';
import { getPresetEditableTheme } from '@mudra/design-tokens';
import { encodeThemeFile, parseThemeFile, THEME_FILE_MAX_BYTES } from './themeFile';
import { saveLocalTheme } from './localThemeManagement';

const theme = {
  id: 'private-test-id',
  name: 'Example',
  preset: 'Voltage' as const,
  editable: { ...getPresetEditableTheme('Voltage') },
};
const encode = (value: string) => new TextEncoder().encode(value);
test('versioned export contains only allowlisted data and round trips as a new draft', () => {
  const json = encodeThemeFile(theme);
  expect(Object.keys(JSON.parse(json))).toEqual(['schemaVersion', 'name', 'basePreset', 'tokens']);
  expect(json).not.toContain(theme.id);
  expect(parseThemeFile(encode(json))).toEqual({
    id: null,
    name: theme.name,
    preset: theme.preset,
    editable: theme.editable,
  });
  const boundary = json.padEnd(THEME_FILE_MAX_BYTES, ' ');
  expect(parseThemeFile(encode(boundary)).name).toBe(theme.name);
  expect(() => parseThemeFile(encode(boundary + ' '))).toThrow('100,000 bytes');
});
test('invalid UTF-8, versions, unknown keys and unsafe token values are rejected', () => {
  const base = JSON.parse(encodeThemeFile(theme));
  for (const value of [
    null,
    [],
    { ...base, schemaVersion: 2 },
    { ...base, schemaVersion: 0 },
    { ...base, accountId: 'secret' },
    { ...base, basePreset: 'System' },
    { ...base, tokens: { ...base.tokens, css: 'body{}' } },
    { ...base, tokens: { ...base.tokens, primary: 'url(example)' } },
    { ...base, tokens: { ...base.tokens, baseFontSize: 99 } },
  ]) {
    expect(() => parseThemeFile(encode(JSON.stringify(value)))).toThrow();
  }
  expect(() => parseThemeFile(Uint8Array.of(255, 254))).toThrow('UTF-8 JSON');
  expect(() => parseThemeFile(encode('{"schemaVersion":1'))).toThrow('UTF-8 JSON');
});
test('inaccessible colors can preview but cannot be saved, collisions cannot overwrite', () => {
  const base = JSON.parse(encodeThemeFile(theme));
  const bad = parseThemeFile(
    encode(JSON.stringify({ ...base, tokens: { ...base.tokens, text: '#FFFFFF' } })),
  );
  expect(bad.id).toBeNull();
  const current = {
    saved: [theme],
    confirmed: { kind: 'preset' as const, preset: 'Light' as const },
  };
  expect(saveLocalTheme(current, { ...bad, name: 'Other' }, true, 'new').ok).toBe(false);
  expect(
    saveLocalTheme(current, parseThemeFile(encode(encodeThemeFile(theme))), false, 'new').ok,
  ).toBe(false);
});
