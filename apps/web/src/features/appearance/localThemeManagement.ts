import {
  getPresetEditableTheme,
  parseEditableTheme,
  presetNames,
  resolveTheme,
  type EditableTheme,
  type Preset,
} from '@mudra/design-tokens';
import {
  defaultPreference,
  samePreference,
  type AppearancePreference,
  type SavedTheme,
} from './appearanceModel';

export type LocalThemeState = { saved: readonly SavedTheme[]; confirmed: AppearancePreference };
export type ThemeDraft = {
  id: string | null;
  name: string;
  preset: Preset;
  editable: EditableTheme;
};
type Result = { ok: true; state: LocalThemeState } | { ok: false; error: string };
export const LOCAL_THEME_SLOTS = 3;

export function themeNameError(name: string, saved: readonly SavedTheme[], excluding?: string) {
  const trimmed = name.trim();
  const normalized = trimmed.toLowerCase();
  if (!trimmed || [...trimmed].length > 40) return 'Enter a theme name of 1–40 characters.';
  if (presetNames.some((preset) => preset.toLowerCase() === normalized))
    return 'Choose a name other than a built-in preset.';
  if (
    saved.some((theme) => theme.id !== excluding && theme.name.trim().toLowerCase() === normalized)
  )
    return 'A theme with this name already exists.';
  return '';
}

export function createThemeDraft(name: string, preset: Preset, source?: SavedTheme): ThemeDraft {
  return {
    id: null,
    name: name.trim(),
    preset: source?.preset ?? preset,
    editable: { ...(source?.editable ?? getPresetEditableTheme(preset)) },
  };
}

export function saveLocalTheme(
  current: LocalThemeState,
  draft: ThemeDraft,
  apply: boolean,
  newId: string,
): Result {
  const existing =
    draft.id === null ? undefined : current.saved.find((theme) => theme.id === draft.id);
  if (draft.id !== null && (!existing || existing.preset !== draft.preset))
    return { ok: false, error: 'The saved theme changed. Reopen the theme.' };
  if (!existing && current.saved.length >= LOCAL_THEME_SLOTS)
    return { ok: false, error: 'All three saved theme slots are in use.' };
  const nameError = themeNameError(draft.name, current.saved, existing?.id);
  if (nameError) return { ok: false, error: nameError };
  let editable: EditableTheme;
  try {
    editable = { ...parseEditableTheme(draft.editable) };
    if (
      !presetNames.includes(draft.preset) ||
      resolveTheme(draft.preset, editable).contrastFailures.length
    )
      throw new Error('Invalid theme');
  } catch {
    return { ok: false, error: 'Correct theme validation issues before saving.' };
  }
  const id = existing?.id ?? newId;
  if (!id || (!existing && current.saved.some((theme) => theme.id === id)))
    return { ok: false, error: 'Theme identity conflict.' };
  const selection = { kind: 'custom' as const, id };
  const changed =
    existing &&
    JSON.stringify(parseEditableTheme(existing.editable)) !==
      JSON.stringify(parseEditableTheme(editable));
  if (changed && samePreference(current.confirmed, selection) && !apply)
    return { ok: false, error: 'Changes to the active theme require Save & Apply.' };
  const theme: SavedTheme = { id, name: draft.name.trim(), preset: draft.preset, editable };
  return {
    ok: true,
    state: {
      saved: existing
        ? current.saved.map((row) => (row.id === id ? theme : row))
        : [...current.saved, theme],
      confirmed: apply ? selection : current.confirmed,
    },
  };
}

export function renameLocalTheme(current: LocalThemeState, id: string, name: string): Result {
  if (!current.saved.some((theme) => theme.id === id))
    return { ok: false, error: 'Theme is no longer available.' };
  const error = themeNameError(name, current.saved, id);
  return error
    ? { ok: false, error }
    : {
        ok: true,
        state: {
          ...current,
          saved: current.saved.map((theme) =>
            theme.id === id ? { ...theme, name: name.trim() } : theme,
          ),
        },
      };
}

export function deleteLocalTheme(current: LocalThemeState, id: string): Result {
  const theme = current.saved.find((row) => row.id === id);
  if (!theme) return { ok: false, error: 'Theme is no longer available.' };
  const fallback: AppearancePreference = presetNames.includes(theme.preset)
    ? { kind: 'preset', preset: theme.preset }
    : defaultPreference;
  return {
    ok: true,
    state: {
      saved: current.saved.filter((row) => row.id !== id),
      confirmed: samePreference(current.confirmed, { kind: 'custom', id })
        ? fallback
        : current.confirmed,
    },
  };
}
