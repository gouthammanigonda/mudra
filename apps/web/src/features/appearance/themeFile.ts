import { parseEditableTheme, presetNames, resolveTheme, type Preset } from '@mudra/design-tokens';
import { validSavedTheme, type SavedTheme } from './appearanceModel';
import type { ThemeDraft } from './localThemeManagement';

// Isolated preview file format, not a finalized interoperability or server schema.
export const LOCAL_THEME_FILE_VERSION = 1;
export const THEME_FILE_MAX_BYTES = 100_000;
const keys = ['schemaVersion', 'name', 'basePreset', 'tokens'] as const;

export function parseThemeFile(bytes: Uint8Array): ThemeDraft {
  if (!bytes.length || bytes.length > THEME_FILE_MAX_BYTES) {
    throw new Error('Choose a JSON file no larger than 100,000 bytes.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new Error('The file is not valid UTF-8 JSON.');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Expected a theme configuration object.');
  }
  const value = parsed as Record<string, unknown>;
  if (Object.keys(value).length !== keys.length || keys.some((key) => !Object.hasOwn(value, key))) {
    throw new Error('Theme file must contain only schemaVersion, name, basePreset and tokens.');
  }
  if (value.schemaVersion !== LOCAL_THEME_FILE_VERSION)
    throw new Error('Unsupported theme file version.');
  if (typeof value.name !== 'string' || !value.name.trim() || [...value.name.trim()].length > 40) {
    throw new Error('Theme name must contain 1–40 characters.');
  }
  if (typeof value.basePreset !== 'string' || !presetNames.includes(value.basePreset as Preset)) {
    throw new Error('Unknown base preset.');
  }
  let editable;
  try {
    editable = { ...parseEditableTheme(value.tokens) };
  } catch {
    throw new Error('Theme tokens contain unknown keys or invalid values.');
  }
  // Contrast is validated in Studio, not at structural admission. Inaccessible drafts may preview only.
  return { id: null, name: value.name.trim(), preset: value.basePreset as Preset, editable };
}

export function encodeThemeFile(theme: SavedTheme): string {
  if (!validSavedTheme(theme) || !theme.name.trim() || [...theme.name.trim()].length > 40) {
    throw new Error('Only valid saved themes can be exported.');
  }
  return (
    JSON.stringify(
      {
        schemaVersion: LOCAL_THEME_FILE_VERSION,
        name: theme.name.trim(),
        basePreset: theme.preset,
        tokens: parseEditableTheme(theme.editable),
      },
      null,
      2,
    ) + '\n'
  );
}

export async function readThemeFile(file: File): Promise<ThemeDraft> {
  if (!/\.json$/i.test(file.name) || (file.type && file.type !== 'application/json')) {
    throw new Error('Choose a JSON theme file.');
  }
  if (!file.size || file.size > THEME_FILE_MAX_BYTES) {
    throw new Error('Choose a JSON file no larger than 100,000 bytes.');
  }
  return parseThemeFile(new Uint8Array(await file.arrayBuffer()));
}

export function downloadThemeFile(theme: SavedTheme) {
  const content = encodeThemeFile(theme);
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download =
    (theme.name
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'mudra-theme') + '.json';
  try {
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

export function importedContrastFailures(draft: ThemeDraft) {
  return resolveTheme(draft.preset, draft.editable).contrastFailures.length;
}
