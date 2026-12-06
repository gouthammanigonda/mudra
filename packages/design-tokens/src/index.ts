// Exact built-in color values from design-reference/design-system.html.
// Shared pure token foundation; custom theme and full component validation are separate slices.
const palettes = {
  Light: {
    canvas: '#FAF4ED',
    surface: '#FFFFFF',
    text: '#28211F',
    muted: '#705A50',
    primary: '#A34630',
    onPrimary: '#FFFFFF',
    accentSoft: '#EAD6CC',
    controlBorder: '#78665C',
    focus: '#176B52',
    success: '#176B52',
    successTint: '#E6F5ED',
    warning: '#805000',
    warningTint: '#FFF1CD',
    error: '#A32435',
    errorTint: '#FDE8EA',
    info: '#2658A3',
    infoTint: '#E8F0FF',
    secondary: '#705A50',
  },
  Dark: {
    canvas: '#19171C',
    surface: '#28242C',
    text: '#FAF4ED',
    muted: '#C5BBC9',
    primary: '#FF987D',
    onPrimary: '#281B18',
    accentSoft: '#47343D',
    controlBorder: '#998C9D',
    focus: '#FFBFAE',
    success: '#8EE5BA',
    successTint: '#204237',
    warning: '#FFD185',
    warningTint: '#49391F',
    error: '#FFA6B1',
    errorTint: '#492932',
    info: '#A9C9FF',
    infoTint: '#263B58',
    secondary: '#C5BBC9',
  },
  Voltage: {
    canvas: '#F1F3E5',
    surface: '#FFFFFF',
    text: '#22291C',
    muted: '#566047',
    primary: '#344D14',
    onPrimary: '#FFFFFF',
    accentSoft: '#D8F478',
    controlBorder: '#68764F',
    focus: '#344D14',
    success: '#176B52',
    successTint: '#E6F5ED',
    warning: '#805000',
    warningTint: '#FFF1CD',
    error: '#A32435',
    errorTint: '#FDE8EA',
    info: '#2658A3',
    infoTint: '#E8F0FF',
    secondary: '#566047',
  },
  Ultraviolet: {
    canvas: '#F1EDFF',
    surface: '#FFFFFF',
    text: '#28213D',
    muted: '#615477',
    primary: '#6541C2',
    onPrimary: '#FFFFFF',
    accentSoft: '#DED2FF',
    controlBorder: '#786B91',
    focus: '#6541C2',
    success: '#176B52',
    successTint: '#E6F5ED',
    warning: '#805000',
    warningTint: '#FFF1CD',
    error: '#A32435',
    errorTint: '#FDE8EA',
    info: '#2658A3',
    infoTint: '#E8F0FF',
    secondary: '#615477',
  },
  Afterglow: {
    canvas: '#102B34',
    surface: '#193C46',
    text: '#F6F7ED',
    muted: '#B8D2D3',
    primary: '#79E2D1',
    onPrimary: '#102B34',
    accentSoft: '#315760',
    controlBorder: '#8DAFB4',
    focus: '#79E2D1',
    success: '#8EE5BA',
    successTint: '#204237',
    warning: '#FFD185',
    warningTint: '#49391F',
    error: '#FFA6B1',
    errorTint: '#492932',
    info: '#A9C9FF',
    infoTint: '#263B58',
    secondary: '#B8D2D3',
  },
} as const;

export type Preset = keyof typeof palettes;
export const presetNames = Object.freeze(Object.keys(palettes) as Preset[]);

export function getPresetColors(name: Preset) {
  return Object.freeze({ ...palettes[name] });
}

function luminance(hex: string): number {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) throw new Error('Expected opaque six-digit hex color');
  const channels = [1, 3, 5].map((i) => {
    const value = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
}

export function contrastRatio(first: string, second: string): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Rounded 8-bit sRGB interpolation, matching the canonical HTML reference. */
function mixColor(first: string, second: string, fraction: number): string {
  const channels = [1, 3, 5].map((offset) => {
    const a = Number.parseInt(first.slice(offset, offset + 2), 16);
    const b = Number.parseInt(second.slice(offset, offset + 2), 16);
    return Math.round(a * (1 - fraction) + b * fraction)
      .toString(16)
      .padStart(2, '0');
  });
  return `#${channels.join('').toUpperCase()}`;
}

/** Built-in semantic colors, including approved interactive state derivations. */
export function getPresetSemanticColors(name: Preset) {
  const colors = getPresetColors(name);
  const darkBase = name === 'Dark' || name === 'Afterglow';
  const primaryTarget = darkBase ? colors.onPrimary : colors.text;

  return Object.freeze({
    ...colors,
    primaryHover: mixColor(colors.primary, primaryTarget, 0.08),
    primaryPressed: mixColor(colors.primary, primaryTarget, 0.16),
    secondaryHover: mixColor(colors.surface, colors.text, 0.06),
    secondaryPressed: mixColor(colors.surface, colors.text, 0.12),
    separator: mixColor(colors.surface, colors.controlBorder, 0.2),
  });
}

const densityDimensions = {
  Compact: { controlMinHeight: 32, rowMinHeight: 40, controlPadding: 8 },
  Default: { controlMinHeight: 40, rowMinHeight: 48, controlPadding: 12 },
  Comfortable: { controlMinHeight: 48, rowMinHeight: 56, controlPadding: 16 },
} as const;

export type Density = keyof typeof densityDimensions;

export function getDensityDimensions(density: Density) {
  return Object.freeze({ ...densityDimensions[density] });
}

export const spacingScale = Object.freeze([0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64]);

/** Approved radius derivation; reject invalid inputs rather than clamping them. */
export function getRadiusTokens(baseRadius = 8) {
  if (!Number.isInteger(baseRadius) || baseRadius < 4 || baseRadius > 16 || baseRadius % 2 !== 0) {
    throw new Error('Base radius must be an even integer between 4 and 16');
  }

  return Object.freeze({
    control: baseRadius,
    card: Math.min(baseRadius + 4, 24),
    major: Math.min(baseRadius + 8, 24),
    small: Math.max(baseRadius - 4, 0),
  });
}
