import { expect, test } from 'vitest';
import { getPresetEditableTheme } from '@mudra/design-tokens';
import {
  createThemeDraft,
  saveLocalTheme,
  renameLocalTheme,
  deleteLocalTheme,
  themeNameError,
  type LocalThemeState,
} from './localThemeManagement';
const initial: LocalThemeState = { saved: [], confirmed: { kind: 'preset', preset: 'Light' } };
test('name and slot rules protect local theme creation and duplication', () => {
  expect(themeNameError(' dark ', [])).toContain('built-in');
  expect(themeNameError('a'.repeat(41), [])).toContain('1–40');
  const first = saveLocalTheme(initial, createThemeDraft(' Example ', 'Dark'), false, '1');
  if (!first.ok) throw new Error(first.error);
  expect(first.state.confirmed).toEqual(initial.confirmed);
  expect(first.state.saved[0]?.name).toBe('Example');
  expect(themeNameError('example', first.state.saved)).toContain('exists');
  const source = first.state.saved[0]!;
  const duplicate = saveLocalTheme(
    first.state,
    createThemeDraft('Copy', 'Light', source),
    false,
    '2',
  );
  if (!duplicate.ok) throw new Error(duplicate.error);
  expect(duplicate.state.saved[1]?.editable).toEqual(source.editable);
  expect(duplicate.state.saved[1]?.preset).toBe('Dark');
  const third = saveLocalTheme(duplicate.state, createThemeDraft('Third', 'Light'), false, '3');
  if (!third.ok) throw new Error(third.error);
  expect(saveLocalTheme(third.state, createThemeDraft('Fourth', 'Light'), false, '4').ok).toBe(
    false,
  );
});
test('active token edits require atomic save and apply; rename and delete preserve intended preference', () => {
  const first = saveLocalTheme(initial, createThemeDraft('Example', 'Dark'), true, '1');
  if (!first.ok) throw new Error(first.error);
  const draft = {
    ...first.state.saved[0]!,
    editable: { ...getPresetEditableTheme('Dark'), baseRadius: 12 },
  };
  expect(saveLocalTheme(first.state, draft, false, 'unused').ok).toBe(false);
  const updated = saveLocalTheme(first.state, draft, true, 'unused');
  if (!updated.ok) throw new Error(updated.error);
  const renamed = renameLocalTheme(updated.state, '1', 'New name');
  if (!renamed.ok) throw new Error(renamed.error);
  expect(renamed.state.confirmed).toEqual({ kind: 'custom', id: '1' });
  const removed = deleteLocalTheme(renamed.state, '1');
  if (!removed.ok) throw new Error(removed.error);
  expect(removed.state).toEqual({ saved: [], confirmed: { kind: 'preset', preset: 'Dark' } });
});
