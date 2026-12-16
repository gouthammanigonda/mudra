import { resolveTheme, type EditableTheme, type Preset } from '@mudra/design-tokens';
import type { ThemeSelection } from '../../shared/theme/themeSelection';

/** Feature-local presentation types, not API request/response contracts. */
export type SavedTheme = Readonly<{
  id: string;
  name: string;
  preset: Preset;
  editable: EditableTheme;
}>;
export type AppearancePreference =
  | { kind: 'preset'; preset: Preset }
  | { kind: 'system' }
  | { kind: 'custom'; id: string };

export const defaultPreference: AppearancePreference = { kind: 'preset', preset: 'Light' };

export function samePreference(a: AppearancePreference, b: AppearancePreference) {
  return (
    (a.kind === 'system' && b.kind === 'system') ||
    (a.kind === 'preset' && b.kind === 'preset' && a.preset === b.preset) ||
    (a.kind === 'custom' && b.kind === 'custom' && a.id === b.id)
  );
}

export function validSavedTheme(theme: SavedTheme) {
  try {
    return resolveTheme(theme.preset, theme.editable).contrastFailures.length === 0;
  } catch {
    return false;
  }
}

export function preferenceSelection(
  preference: AppearancePreference,
  saved: readonly SavedTheme[],
): ThemeSelection {
  if (preference.kind !== 'custom') return preference;
  const theme = saved.find((row) => row.id === preference.id);
  if (!theme || !validSavedTheme(theme)) return { kind: 'preset', preset: 'Light' };
  return { kind: 'custom', preset: theme.preset, editable: theme.editable };
}

export function preferenceName(preference: AppearancePreference, saved: readonly SavedTheme[]) {
  if (preference.kind === 'system') return 'System';
  if (preference.kind === 'preset') return preference.preset;
  const theme = saved.find((row) => row.id === preference.id);
  return theme && validSavedTheme(theme) ? theme.name : 'Light (fallback)';
}
