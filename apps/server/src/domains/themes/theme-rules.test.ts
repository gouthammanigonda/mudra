import { expect, test } from 'vitest';
import { getPresetEditableTheme } from '@mudra/design-tokens';
import {
  defaultThemePreference,
  normalizeThemeName,
  planPreferenceChange,
  planThemeCreation,
  planThemeDeletion,
  planThemeUpdate,
  readThemeRevision,
} from './theme-rules.js';

const tokens = { ...getPresetEditableTheme('Light'), uiFamily: 'system' };
const draft = {
  id: 'synthetic-theme',
  name: 'My theme',
  basePreset: 'Light' as const,
  schemaVersion: 1,
  tokens,
  apply: false,
};

test('virtual preference and identical selection do not advance revisions', () => {
  const current = defaultThemePreference();
  expect(current).toEqual({ mode: 'PRESET', presetId: 'Light', revision: '0' });
  expect(planPreferenceChange([], current, '0', { mode: 'PRESET', presetId: 'Light' })).toBe(
    current,
  );
  expect(planPreferenceChange([], current, '0', { mode: 'SYSTEM' })).toEqual({
    mode: 'SYSTEM',
    revision: '1',
  });
  expect(() =>
    planPreferenceChange([], current, '0', { mode: 'CUSTOM', customThemeId: 'other' }),
  ).toThrow('Theme unavailable');
});

test('names normalize without changing the trimmed display, and revisions are lossless', () => {
  expect(normalizeThemeName('  Cafe\u0301  ')).toEqual({ name: 'Cafe\u0301', normalized: 'café' });
  expect(() => normalizeThemeName(' sYsTeM ')).toThrow('Reserved theme name');
  expect(() => normalizeThemeName('x'.repeat(41))).toThrow('Invalid theme name');
  expect(() => normalizeThemeName('\ud800')).toThrow('Invalid theme name');
  expect(normalizeThemeName('🌱'.repeat(40)).name).toBe('🌱'.repeat(40));
  expect(readThemeRevision('18446744073709551615')).toBe(18446744073709551615n);
  for (const invalid of ['01', '-1', '18446744073709551616', 1]) {
    expect(() => readThemeRevision(invalid)).toThrow('Invalid revision');
  }
});

test('creation validates names, token format and capacity; applying checks preference revision', () => {
  const current = defaultThemePreference();
  const result = planThemeCreation([], current, draft);
  expect(result.theme.revision).toBe('1');
  expect(result.theme.tokens.uiFamily).toBe('system');
  expect(result.preference).toBe(current);
  expect(() => planThemeCreation([result.theme], current, { ...draft, name: 'MY THEME' })).toThrow(
    'Theme name already exists',
  );
  const themes = [
    result.theme,
    { ...result.theme, name: 'Two' },
    { ...result.theme, name: 'Three' },
  ];
  expect(() => planThemeCreation(themes, current, { ...draft, name: 'Four' })).toThrow(
    'Theme limit reached',
  );
  expect(() => planThemeCreation([], current, { ...draft, schemaVersion: 2 })).toThrow(
    'Invalid theme tokens or contrast',
  );
  expect(() => planThemeCreation([], current, { ...draft, apply: true })).toThrow(
    'Invalid revision',
  );
  const applied = planThemeCreation([], current, {
    ...draft,
    apply: true,
    expectedPreferenceRevision: '0',
  });
  expect(applied.preference).toEqual({ mode: 'CUSTOM', customThemeId: draft.id, revision: '1' });
});

test('active rename, token changes, stale writes and deletion preserve both revisions', () => {
  const created = planThemeCreation([], defaultThemePreference(), {
    ...draft,
    apply: true,
    expectedPreferenceRevision: '0',
  });
  const input = {
    expectedRevision: '1',
    expectedPreferenceRevision: '1',
    name: created.theme.name,
    tokens: created.theme.tokens,
    apply: false,
  };
  const noOp = planThemeUpdate([created.theme], created.preference, draft.id, input);
  expect(noOp.theme).toBe(created.theme);
  expect(noOp.preference).toBe(created.preference);
  const renamed = planThemeUpdate([created.theme], created.preference, draft.id, {
    ...input,
    name: 'Renamed',
  });
  expect(renamed.theme.revision).toBe('2');
  expect(renamed.preference.revision).toBe('1');
  expect(() => planThemeUpdate([renamed.theme], renamed.preference, draft.id, input)).toThrow(
    'Revision conflict',
  );
  const changed = { ...input, tokens: { ...tokens, baseRadius: 10 } };
  expect(() => planThemeUpdate([created.theme], created.preference, draft.id, changed)).toThrow(
    'Active token changes require apply',
  );
  const applied = planThemeUpdate([created.theme], created.preference, draft.id, {
    ...changed,
    apply: true,
  });
  expect(applied.theme.revision).toBe('2');
  expect(applied.preference.revision).toBe('2');
  expect(
    planThemeDeletion([applied.theme], applied.preference, draft.id, {
      expectedRevision: '2',
      expectedPreferenceRevision: '2',
      confirmed: true,
    }),
  ).toEqual({ mode: 'PRESET', presetId: 'Light', revision: '3' });
});
