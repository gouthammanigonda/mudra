import { getPresetEditableTheme } from '@mudra/design-tokens';
import { expect, test } from 'vitest';
import {
  changeThemePreferenceRequest,
  createThemeRequest,
  deleteThemeRequest,
  themeIdParameter,
  updateThemeRequest,
} from './theme-requests.js';

const draft = {
  name: 'My theme',
  basePreset: 'Light',
  schemaVersion: 1,
  tokens: { ...getPresetEditableTheme('Light'), uiFamily: 'system' },
  apply: false,
};

test('create and update reject unknown fields and missing apply revision', () => {
  expect(createThemeRequest.safeParse(draft).success).toBe(true);
  expect(createThemeRequest.safeParse({ ...draft, userId: 'other' }).success).toBe(false);
  expect(createThemeRequest.safeParse({ ...draft, schemaVersion: 2 }).success).toBe(false);
  expect(createThemeRequest.safeParse({ ...draft, apply: true }).success).toBe(false);
  expect(
    createThemeRequest.safeParse({ ...draft, apply: true, expectedPreferenceRevision: '0' })
      .success,
  ).toBe(true);

  const edit = {
    expectedRevision: '1',
    name: draft.name,
    tokens: draft.tokens,
    apply: false,
  };
  expect(updateThemeRequest.safeParse(edit).success).toBe(true);
  expect(updateThemeRequest.safeParse({ ...edit, basePreset: 'Dark' }).success).toBe(false);
  expect(updateThemeRequest.safeParse({ ...edit, apply: true }).success).toBe(false);
  expect(updateThemeRequest.safeParse({ ...edit, tokens: [] }).success).toBe(false);
});

test('delete confirmation and lossless revision bounds are mandatory', () => {
  const input = { expectedRevision: '1', expectedPreferenceRevision: '0', confirmed: true };
  expect(deleteThemeRequest.safeParse(input).success).toBe(true);
  expect(deleteThemeRequest.safeParse({ ...input, confirmed: false }).success).toBe(false);
  expect(deleteThemeRequest.safeParse({ ...input, expectedRevision: 1 }).success).toBe(false);
  expect(deleteThemeRequest.safeParse({ ...input, expectedRevision: '01' }).success).toBe(false);
  expect(
    deleteThemeRequest.safeParse({ ...input, expectedRevision: '18446744073709551616' }).success,
  ).toBe(false);
});

test('preference requires exactly the selected mode fields and valid identifiers', () => {
  const id = '123e4567-e89b-42d3-a456-426614174000';
  expect(themeIdParameter.safeParse(id).success).toBe(true);
  expect(themeIdParameter.safeParse('not-a-uuid').success).toBe(false);
  const input = { expectedRevision: '0', preference: { mode: 'SYSTEM' } };
  expect(changeThemePreferenceRequest.safeParse(input).success).toBe(true);
  expect(
    changeThemePreferenceRequest.safeParse({
      ...input,
      preference: { mode: 'SYSTEM', presetId: 'Light' },
    }).success,
  ).toBe(false);
  expect(
    changeThemePreferenceRequest.safeParse({
      ...input,
      preference: { mode: 'CUSTOM', customThemeId: id },
    }).success,
  ).toBe(true);
});
