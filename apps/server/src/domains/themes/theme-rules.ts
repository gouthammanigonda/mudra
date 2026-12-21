import {
  parseWireThemeTokens,
  presetNames,
  type Preset,
  type WireThemeTokens,
} from '@mudra/design-tokens';

type Failure = 'validation' | 'conflict' | 'unavailable';

export class ThemeRuleError extends Error {
  constructor(
    readonly kind: Failure,
    message: string,
  ) {
    super(message);
  }
}

export type PreferenceChoice =
  | { mode: 'SYSTEM' }
  | { mode: 'PRESET'; presetId: Preset }
  | { mode: 'CUSTOM'; customThemeId: string };

export type Preference = PreferenceChoice & { revision: string };
export type CustomTheme = {
  id: string;
  name: string;
  basePreset: Preset;
  schemaVersion: 1;
  revision: string;
  tokens: Readonly<WireThemeTokens>;
};

const maxRevision = 18446744073709551615n;
const reservedNames = new Set([...presetNames, 'System'].map((name) => name.toLowerCase()));

export function readThemeRevision(value: unknown): bigint {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]{0,19})$/.test(value)) {
    throw new ThemeRuleError('validation', 'Invalid revision');
  }
  const revision = BigInt(value);
  if (revision > maxRevision) throw new ThemeRuleError('validation', 'Invalid revision');
  return revision;
}

function requireRevision(current: string, expected: unknown): void {
  if (readThemeRevision(current) !== readThemeRevision(expected)) {
    throw new ThemeRuleError('conflict', 'Revision conflict');
  }
}

function nextRevision(current: string): string {
  const revision = readThemeRevision(current);
  if (revision === maxRevision) throw new ThemeRuleError('conflict', 'Revision exhausted');
  return String(revision + 1n);
}

export function normalizeThemeName(value: unknown) {
  if (typeof value !== 'string') throw new ThemeRuleError('validation', 'Invalid theme name');
  const name = value.trim();
  // MySQL utf8mb4 cannot losslessly represent unpaired UTF-16 surrogates.
  if (/[\uD800-\uDFFF]/u.test(name)) throw new ThemeRuleError('validation', 'Invalid theme name');
  const normalized = name.normalize('NFC').toLowerCase().normalize('NFC');
  if (!name || [...name].length > 40 || [...normalized].length > 40) {
    throw new ThemeRuleError('validation', 'Invalid theme name');
  }
  if (reservedNames.has(normalized)) {
    throw new ThemeRuleError('validation', 'Reserved theme name');
  }
  return { name, normalized };
}

export function defaultThemePreference(): Preference {
  return { mode: 'PRESET', presetId: 'Light', revision: '0' };
}

function sameChoice(current: PreferenceChoice, next: PreferenceChoice): boolean {
  if (current.mode === 'SYSTEM') return next.mode === 'SYSTEM';
  if (current.mode === 'PRESET') {
    return next.mode === 'PRESET' && current.presetId === next.presetId;
  }
  return next.mode === 'CUSTOM' && current.customThemeId === next.customThemeId;
}

function sameTokens(a: Readonly<WireThemeTokens>, b: Readonly<WireThemeTokens>): boolean {
  return (Object.keys(a) as (keyof WireThemeTokens)[]).every((key) => a[key] === b[key]);
}

function validatedTokens(base: Preset, version: unknown, tokens: unknown) {
  try {
    return parseWireThemeTokens(base, version, tokens);
  } catch {
    throw new ThemeRuleError('validation', 'Invalid theme tokens or contrast');
  }
}

function availableTheme(themes: readonly CustomTheme[], id: string): CustomTheme {
  const theme = themes.find((candidate) => candidate.id === id);
  if (!theme) throw new ThemeRuleError('unavailable', 'Theme unavailable');
  return theme;
}

function uniqueName(themes: readonly CustomTheme[], normalized: string, except?: string): void {
  if (
    themes.some(
      (theme) => theme.id !== except && normalizeThemeName(theme.name).normalized === normalized,
    )
  ) {
    throw new ThemeRuleError('conflict', 'Theme name already exists');
  }
}

// Callers must obtain an authorized, account-locked snapshot before using these pure rules.
export function planPreferenceChange(
  themes: readonly CustomTheme[],
  current: Preference,
  expectedRevision: string,
  choice: PreferenceChoice,
): Preference {
  requireRevision(current.revision, expectedRevision);
  if (choice.mode === 'CUSTOM') {
    const theme = availableTheme(themes, choice.customThemeId);
    validatedTokens(theme.basePreset, theme.schemaVersion, theme.tokens);
  }
  if (choice.mode === 'PRESET' && !presetNames.includes(choice.presetId)) {
    throw new ThemeRuleError('validation', 'Invalid preset');
  }
  if (sameChoice(current, choice)) return current;
  return { ...choice, revision: nextRevision(current.revision) };
}

export function planThemeCreation(
  themes: readonly CustomTheme[],
  preference: Preference,
  input: {
    id: string;
    name: string;
    basePreset: Preset;
    schemaVersion: number;
    tokens: unknown;
    apply: boolean;
    expectedPreferenceRevision?: string;
  },
) {
  const { name, normalized } = normalizeThemeName(input.name);
  const tokens = validatedTokens(input.basePreset, input.schemaVersion, input.tokens);
  uniqueName(themes, normalized);
  if (themes.length >= 3) throw new ThemeRuleError('conflict', 'Theme limit reached');
  const theme: CustomTheme = {
    id: input.id,
    name,
    basePreset: input.basePreset,
    schemaVersion: 1,
    revision: '1',
    tokens,
  };
  const nextPreference = input.apply
    ? planPreferenceChange([...themes, theme], preference, input.expectedPreferenceRevision ?? '', {
        mode: 'CUSTOM',
        customThemeId: theme.id,
      })
    : preference;
  return { theme, preference: nextPreference };
}

export function planThemeUpdate(
  themes: readonly CustomTheme[],
  preference: Preference,
  id: string,
  input: {
    expectedRevision: string;
    name: string;
    tokens: unknown;
    apply: boolean;
    expectedPreferenceRevision?: string;
  },
) {
  const current = availableTheme(themes, id);
  requireRevision(current.revision, input.expectedRevision);
  const { name, normalized } = normalizeThemeName(input.name);
  const tokens = validatedTokens(current.basePreset, current.schemaVersion, input.tokens);
  uniqueName(themes, normalized, id);
  const active = preference.mode === 'CUSTOM' && preference.customThemeId === id;
  if (active || input.apply) {
    requireRevision(preference.revision, input.expectedPreferenceRevision);
  }
  const changedTokens = !sameTokens(current.tokens, tokens);
  if (active && changedTokens && !input.apply) {
    throw new ThemeRuleError('validation', 'Active token changes require apply');
  }
  const theme =
    changedTokens || name !== current.name
      ? { ...current, name, tokens, revision: nextRevision(current.revision) }
      : current;
  const nextPreference =
    input.apply && (!active || changedTokens)
      ? { mode: 'CUSTOM' as const, customThemeId: id, revision: nextRevision(preference.revision) }
      : preference;
  return { theme, preference: nextPreference };
}

export function planThemeDeletion(
  themes: readonly CustomTheme[],
  preference: Preference,
  id: string,
  input: { expectedRevision: string; expectedPreferenceRevision: string; confirmed: true },
): Preference {
  const theme = availableTheme(themes, id);
  if (input.confirmed !== true) throw new ThemeRuleError('validation', 'Confirmation required');
  requireRevision(theme.revision, input.expectedRevision);
  requireRevision(preference.revision, input.expectedPreferenceRevision);
  if (preference.mode !== 'CUSTOM' || preference.customThemeId !== id) return preference;
  const presetId = presetNames.includes(theme.basePreset) ? theme.basePreset : 'Light';
  return { mode: 'PRESET', presetId, revision: nextRevision(preference.revision) };
}
