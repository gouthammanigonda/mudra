import { getLinkColor, type resolveTheme } from '@mudra/design-tokens';

type ResolvedTheme = ReturnType<typeof resolveTheme>;

const kebab = (name: string) => name.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
const rem = (size: number) => `${size / 16}rem`;

/** Scope-ready variables; no document mutation or raw custom CSS. */
export function getThemeVariables(theme: ResolvedTheme): Readonly<Record<string, string>> {
  const variables: Record<string, string> = {};
  for (const [role, color] of Object.entries(theme.colors)) {
    variables[`--${kebab(role)}`] = color;
  }
  for (const [role, value] of Object.entries(theme.typography)) {
    if (typeof value === 'string') continue;
    const prefix = `--type-${kebab(role)}`;
    variables[`${prefix}-size`] = rem(value.size);
    variables[`${prefix}-line-height`] = rem(value.lineHeight);
    variables[`${prefix}-weight`] = String(value.weight);
  }
  for (const size of theme.spacing) variables[`--space-${size}`] = rem(size);

  return Object.freeze({
    ...variables,
    '--ui': theme.typography.uiFamily,
    '--display': theme.typography.displayFamily,
    '--radius': rem(theme.radius.control),
    '--card-radius': rem(theme.radius.card),
    '--major-radius': rem(theme.radius.major),
    '--small-radius': rem(theme.radius.small),
    '--control': rem(theme.density.controlMinHeight),
    '--row': rem(theme.density.rowMinHeight),
    '--control-padding': rem(theme.density.controlPadding),
    '--shadow': theme.shadow,
    '--link-canvas': getLinkColor(theme.colors, 'canvas'),
    '--link-surface': getLinkColor(theme.colors, 'surface'),
    '--button-bg': 'var(--primary)',
    '--button-fg': 'var(--on-primary)',
    '--input-border': 'var(--control-border)',
    '--input-bg': 'var(--surface)',
    '--card-bg': 'var(--surface)',
  });
}
