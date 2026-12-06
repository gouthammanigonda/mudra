// Exact built-in color values from design-reference/design-system.html.
// Initial subset only; custom theme derivation and full validation follow WP-0407.
const palettes = {
  "Light": {
    "canvas": "#FAF4ED",
    "surface": "#FFFFFF",
    "text": "#28211F",
    "muted": "#705A50",
    "primary": "#A34630",
    "onPrimary": "#FFFFFF",
    "accentSoft": "#EAD6CC",
    "controlBorder": "#78665C",
    "focus": "#176B52",
    "success": "#176B52",
    "successTint": "#E6F5ED",
    "warning": "#805000",
    "warningTint": "#FFF1CD",
    "error": "#A32435",
    "errorTint": "#FDE8EA",
    "info": "#2658A3",
    "infoTint": "#E8F0FF",
    "secondary": "#705A50"
  },
  "Dark": {
    "canvas": "#19171C",
    "surface": "#28242C",
    "text": "#FAF4ED",
    "muted": "#C5BBC9",
    "primary": "#FF987D",
    "onPrimary": "#281B18",
    "accentSoft": "#47343D",
    "controlBorder": "#998C9D",
    "focus": "#FFBFAE",
    "success": "#8EE5BA",
    "successTint": "#204237",
    "warning": "#FFD185",
    "warningTint": "#49391F",
    "error": "#FFA6B1",
    "errorTint": "#492932",
    "info": "#A9C9FF",
    "infoTint": "#263B58",
    "secondary": "#C5BBC9"
  },
  "Voltage": {
    "canvas": "#F1F3E5",
    "surface": "#FFFFFF",
    "text": "#22291C",
    "muted": "#566047",
    "primary": "#344D14",
    "onPrimary": "#FFFFFF",
    "accentSoft": "#D8F478",
    "controlBorder": "#68764F",
    "focus": "#344D14",
    "success": "#176B52",
    "successTint": "#E6F5ED",
    "warning": "#805000",
    "warningTint": "#FFF1CD",
    "error": "#A32435",
    "errorTint": "#FDE8EA",
    "info": "#2658A3",
    "infoTint": "#E8F0FF",
    "secondary": "#566047"
  },
  "Ultraviolet": {
    "canvas": "#F1EDFF",
    "surface": "#FFFFFF",
    "text": "#28213D",
    "muted": "#615477",
    "primary": "#6541C2",
    "onPrimary": "#FFFFFF",
    "accentSoft": "#DED2FF",
    "controlBorder": "#786B91",
    "focus": "#6541C2",
    "success": "#176B52",
    "successTint": "#E6F5ED",
    "warning": "#805000",
    "warningTint": "#FFF1CD",
    "error": "#A32435",
    "errorTint": "#FDE8EA",
    "info": "#2658A3",
    "infoTint": "#E8F0FF",
    "secondary": "#615477"
  },
  "Afterglow": {
    "canvas": "#102B34",
    "surface": "#193C46",
    "text": "#F6F7ED",
    "muted": "#B8D2D3",
    "primary": "#79E2D1",
    "onPrimary": "#102B34",
    "accentSoft": "#315760",
    "controlBorder": "#8DAFB4",
    "focus": "#79E2D1",
    "success": "#8EE5BA",
    "successTint": "#204237",
    "warning": "#FFD185",
    "warningTint": "#49391F",
    "error": "#FFA6B1",
    "errorTint": "#492932",
    "info": "#A9C9FF",
    "infoTint": "#263B58",
    "secondary": "#B8D2D3"
  }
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
