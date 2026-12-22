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
  return deriveInteractiveColors(name, getPresetColors(name));
}

type CoreColors = { -readonly [Key in keyof ReturnType<typeof getPresetColors>]: string };

function deriveInteractiveColors(name: Preset, colors: CoreColors) {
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

export const editableColorKeys = Object.freeze([
  'primary',
  'secondary',
  'accentSoft',
  'canvas',
  'surface',
  'text',
  'muted',
  'controlBorder',
  'focus',
  'success',
  'warning',
  'error',
  'info',
] as const);

export const themeShadows = Object.freeze({
  None: 'none',
  Subtle: '0 2px 8px #00000014',
  Raised: '0 8px 24px #00000024',
} as const);

type EditableColor = (typeof editableColorKeys)[number];

export type EditableTheme = Record<EditableColor, string> & {
  uiFamily: 'Inter' | 'system sans-serif';
  bodyWeight: 400 | 500;
  emphasisWeight: 600 | 700;
  baseFontSize: number;
  baseRadius: number;
  density: Density;
  shadow: keyof typeof themeShadows;
};

export function getPresetEditableTheme(preset: Preset): Readonly<EditableTheme> {
  const colors = getPresetColors(preset);
  const editableColors = Object.fromEntries(
    editableColorKeys.map((key) => [key, colors[key]]),
  ) as Record<EditableColor, string>;
  return Object.freeze({
    ...editableColors,
    uiFamily: 'Inter',
    bodyWeight: 400,
    emphasisWeight: 600,
    baseFontSize: 14,
    baseRadius: 8,
    density: 'Default',
    shadow: 'Subtle',
  });
}

/** Accept only the approved editable values. This is not the persistence/API envelope. */
export function parseEditableTheme(input: unknown): Readonly<EditableTheme> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new Error('Theme values must be an object');
  }
  const values = input as Record<string, unknown>;
  const expected = Object.keys(getPresetEditableTheme('Light'));
  if (
    Object.keys(values).length !== expected.length ||
    expected.some((key) => !Object.hasOwn(values, key))
  ) {
    throw new Error('Theme must contain exactly the approved editable keys');
  }

  const colors = {} as Record<EditableColor, string>;
  for (const key of editableColorKeys) {
    const value = values[key];
    if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) {
      throw new Error(`Invalid color: ${key}`);
    }
    colors[key] = value.toUpperCase();
  }

  const { uiFamily, bodyWeight, emphasisWeight, baseFontSize, baseRadius, density, shadow } =
    values;
  if (uiFamily !== 'Inter' && uiFamily !== 'system sans-serif') {
    throw new Error('Invalid UI font family');
  }
  if (bodyWeight !== 400 && bodyWeight !== 500) throw new Error('Invalid body weight');
  if (emphasisWeight !== 600 && emphasisWeight !== 700) {
    throw new Error('Invalid emphasis weight');
  }
  if (
    typeof baseFontSize !== 'number' ||
    !Number.isInteger(baseFontSize) ||
    baseFontSize < 14 ||
    baseFontSize > 18
  ) {
    throw new Error('Invalid base font size');
  }
  if (typeof baseRadius !== 'number') throw new Error('Invalid base radius');
  getRadiusTokens(baseRadius);
  if (density !== 'Compact' && density !== 'Default' && density !== 'Comfortable') {
    throw new Error('Invalid density');
  }
  if (shadow !== 'None' && shadow !== 'Subtle' && shadow !== 'Raised') {
    throw new Error('Invalid shadow');
  }
  return Object.freeze({
    ...colors,
    uiFamily,
    bodyWeight,
    emphasisWeight,
    baseFontSize,
    baseRadius,
    density,
    shadow,
  });
}

const statusKeys = ['success', 'warning', 'error', 'info'] as const;

export function resolveThemeColors(preset: Preset, input: unknown) {
  const values = parseEditableTheme(input);
  const base = getPresetColors(preset);
  const colors: CoreColors = { ...base };
  for (const key of editableColorKeys) colors[key] = values[key];

  if (colors.primary !== base.primary) {
    colors.onPrimary =
      contrastRatio(colors.primary, '#FFFFFF') >= contrastRatio(colors.primary, '#171717')
        ? '#FFFFFF'
        : '#171717';
  }
  for (const key of statusKeys) {
    if (colors[key] !== base[key] || colors.surface !== base.surface) {
      colors[`${key}Tint`] = mixColor(colors.surface, colors[key], 0.12);
    }
  }
  return deriveInteractiveColors(preset, colors);
}

type SemanticColors = ReturnType<typeof resolveThemeColors>;
type ColorRole = keyof SemanticColors;
type ContrastCheck = readonly [ColorRole, ColorRole, number, string];

function getContrastChecks(): ContrastCheck[] {
  const checks: ContrastCheck[] = [
    ['text', 'canvas', 4.5, 'Body text'],
    ['text', 'surface', 4.5, 'Surface text'],
    ['muted', 'canvas', 4.5, 'Supporting text'],
    ['muted', 'surface', 4.5, 'Supporting text'],
    ['controlBorder', 'canvas', 3, 'Control boundary'],
    ['focus', 'canvas', 3, 'Focus ring'],
    ['text', 'accentSoft', 4.5, 'Selected and accent text'],
    ['controlBorder', 'accentSoft', 3, 'Selected boundary'],
    ['focus', 'accentSoft', 3, 'Selected focus ring'],
    ['primary', 'accentSoft', 3, 'Selected indicator'],
    ['error', 'canvas', 4.5, 'Error message'],
    ['error', 'surface', 4.5, 'Error message'],
  ];
  for (const state of ['primary', 'primaryHover', 'primaryPressed'] as const) {
    checks.push(
      ['onPrimary', state, 4.5, 'Primary button label'],
      [state, 'canvas', 3, 'Primary button boundary'],
      [state, 'surface', 3, 'Primary button boundary'],
    );
  }
  for (const state of ['surface', 'secondaryHover', 'secondaryPressed'] as const) {
    checks.push(
      ['secondary', state, 4.5, 'Secondary button label'],
      ['text', state, 4.5, 'Row text'],
      ['controlBorder', state, 3, 'Secondary button boundary'],
      ['focus', state, 3, 'Focus ring'],
    );
  }
  for (const key of statusKeys) checks.push([key, `${key}Tint`, 4.5, 'Status label']);
  return checks;
}

/** Initial approved contrast matrix; rendered component checks are still required. */
export function validateThemeContrast(colors: SemanticColors) {
  return getContrastChecks()
    .map(([foreground, background, minimum, component]) => ({
      foreground,
      background,
      minimum,
      component,
      ratio: contrastRatio(colors[foreground], colors[background]),
    }))
    .filter((check) => check.ratio < check.minimum);
}

/** An underlined link can use text color when the primary role is not readable. */
export function getLinkColor(colors: SemanticColors, background: 'canvas' | 'surface') {
  return contrastRatio(colors.primary, colors[background]) >= 4.5 ? colors.primary : colors.text;
}

/** Approved role sizes at the 14px reference scale; render in relative units. */
export function getTypographyTokens(input: unknown) {
  const values = parseEditableTheme(input);
  const scale = values.baseFontSize / 14;
  const role = (size: number, lineHeight: number, weight: number, minimum = 0) =>
    Object.freeze({
      size: Math.max(minimum, Math.round(size * scale)),
      lineHeight: Math.round(lineHeight * scale),
      weight,
    });

  return Object.freeze({
    uiFamily:
      values.uiFamily === 'Inter' ? 'Inter, system-ui, sans-serif' : 'system-ui, sans-serif',
    displayFamily: '"Archivo Black", Inter, system-ui, sans-serif',
    hero: role(48, 52, 400),
    heroMobile: role(36, 42, 400),
    pageTitle: role(32, 38, 400),
    pageTitleMobile: role(28, 34, 400),
    metric: role(56, 60, 400),
    metricMobile: role(44, 50, 400),
    sectionTitle: role(20, 28, 700),
    cardTitle: role(16, 24, values.emphasisWeight),
    body: role(14, 22, values.bodyWeight),
    longReading: role(16, 24, values.bodyWeight),
    label: role(14, 20, values.emphasisWeight),
    mobileInput: role(16, 24, values.bodyWeight, 16),
    supporting: role(13, 20, values.bodyWeight),
    metadata: role(12, 18, 500, 12),
    eyebrow: role(12, 18, 600),
  });
}

export function resolveTheme(preset: Preset, input: unknown = getPresetEditableTheme(preset)) {
  const editable = parseEditableTheme(input);
  const colors = resolveThemeColors(preset, editable);
  return Object.freeze({
    preset,
    editable,
    colors,
    typography: getTypographyTokens(editable),
    radius: getRadiusTokens(editable.baseRadius),
    density: getDensityDimensions(editable.density),
    spacing: spacingScale,
    shadow: themeShadows[editable.shadow],
    contrastFailures: Object.freeze(validateThemeContrast(colors)),
  });
}

/** Version-one wire tokens keep the public font enum separate from the UI token model. */
export type WireThemeTokens = Omit<EditableTheme, 'uiFamily'> & {
  uiFamily: 'Inter' | 'system';
};

export function parseWireThemeTokens(
  preset: Preset,
  schemaVersion: unknown,
  input: unknown,
): Readonly<WireThemeTokens> {
  if (schemaVersion !== 1 || !presetNames.includes(preset)) {
    throw new Error('Unsupported theme schema or preset');
  }
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new Error('Theme values must be an object');
  }
  const values = input as Record<string, unknown>;
  if (
    !Object.hasOwn(values, 'uiFamily') ||
    (values.uiFamily !== 'Inter' && values.uiFamily !== 'system')
  ) {
    throw new Error('Invalid wire font family');
  }
  const theme = resolveTheme(preset, {
    ...values,
    uiFamily: values.uiFamily === 'system' ? 'system sans-serif' : 'Inter',
  });
  if (theme.contrastFailures.length > 0) throw new Error('Invalid theme contrast');
  return Object.freeze({
    ...theme.editable,
    uiFamily: values.uiFamily,
  });
}
