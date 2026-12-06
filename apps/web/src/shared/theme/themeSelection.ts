import { resolveTheme, type Preset } from '@mudra/design-tokens';

export type ThemeMode = 'public' | 'guest' | 'registered' | 'preview';
export type ThemeSelection =
  | { kind: 'preset'; preset: Preset }
  | { kind: 'system' }
  | { kind: 'custom'; preset: Preset; editable: unknown };

export type ResolvedTheme = ReturnType<typeof resolveTheme>;

export type ScopeTheme = {
  theme: ResolvedTheme;
  fallback: 'invalid-values' | 'contrast-failure' | null;
};

export function resolveScopeTheme(
  mode: ThemeMode,
  selection: ThemeSelection,
  prefersDark: boolean,
): ScopeTheme {
  if (mode === 'public' || mode === 'guest') {
    return { theme: resolveTheme('Light'), fallback: null };
  }

  try {
    const theme =
      selection.kind === 'system'
        ? resolveTheme(prefersDark ? 'Dark' : 'Light')
        : selection.kind === 'custom'
          ? resolveTheme(selection.preset, selection.editable)
          : resolveTheme(selection.preset);

    if (mode === 'registered' && theme.contrastFailures.length > 0) {
      return { theme: resolveTheme('Light'), fallback: 'contrast-failure' };
    }

    return { theme, fallback: null };
  } catch (error) {
    if (mode === 'preview') throw error;
    return { theme: resolveTheme('Light'), fallback: 'invalid-values' };
  }
}
