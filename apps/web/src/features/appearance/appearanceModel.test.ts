import { expect, test } from 'vitest';
import { getPresetEditableTheme } from '@mudra/design-tokens';
import {
  defaultPreference,
  preferenceName,
  preferenceSelection,
  samePreference,
  type SavedTheme,
} from './appearanceModel';

test('system is a preference, saved custom lookup uses its identity and missing theme falls back', () => {
  const theme: SavedTheme = {
    id: 'one',
    name: 'Example',
    preset: 'Dark',
    editable: { ...getPresetEditableTheme('Dark') },
  };
  expect(preferenceSelection({ kind: 'system' }, [])).toEqual({ kind: 'system' });
  expect(preferenceSelection({ kind: 'custom', id: 'one' }, [theme])).toEqual({
    kind: 'custom',
    preset: 'Dark',
    editable: theme.editable,
  });
  expect(preferenceSelection({ kind: 'custom', id: 'missing' }, [theme])).toEqual(
    defaultPreference,
  );
  expect(preferenceName({ kind: 'custom', id: 'missing' }, [theme])).toBe('Light (fallback)');
  expect(samePreference({ kind: 'preset', preset: 'Dark' }, { kind: 'custom', id: 'one' })).toBe(
    false,
  );
});
test('invalid custom themes never become application selection', () => {
  const theme: SavedTheme = {
    id: 'one',
    name: 'Invalid',
    preset: 'Light',
    editable: { ...getPresetEditableTheme('Light'), text: '#FFFFFF' },
  };
  expect(preferenceSelection({ kind: 'custom', id: 'one' }, [theme])).toEqual(defaultPreference);
});
