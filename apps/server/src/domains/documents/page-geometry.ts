type Box = readonly [number, number, number, number];

export type NativePageObservation = Readonly<{
  media: Box;
  crop: Box;
  rotation: number;
  userUnit: number;
}>;

export type RenderedPageObservation = Readonly<{
  visible: Box;
  rotation: number;
  userUnit: number;
}>;

type PageGeometryResult =
  | Readonly<{ kind: 'verified'; pageCount: number }>
  | Readonly<{
      kind: 'rejected';
      reason: 'PAGE_COUNT' | 'INVALID_GEOMETRY' | 'PARSER_DISAGREEMENT';
    }>;

// Boxes contain native absolute corner coordinates, not x/y/width/height.
// Precision, persistence quantization and operational geometry limits remain separate.
function validBox(box: Box): boolean {
  const [left, bottom, right, top] = box;
  return (
    box.length === 4 &&
    box.every(Number.isFinite) &&
    right > left &&
    top > bottom &&
    Number.isFinite(right - left) &&
    Number.isFinite(top - bottom)
  );
}

function validOrientation(rotation: number, userUnit: number): boolean {
  return [0, 90, 180, 270].includes(rotation) && Number.isFinite(userUnit) && userUnit > 0;
}

function intersection(media: Box, crop: Box): Box {
  return [
    Math.max(media[0], crop[0]),
    Math.max(media[1], crop[1]),
    Math.min(media[2], crop[2]),
    Math.min(media[3], crop[3]),
  ];
}

// The caller obtains effective observations in an isolated parser process.
// This pure gate never fixes boxes, invents geometry, or accepts a PDF by itself.
export function verifyPageGeometry(
  native: readonly NativePageObservation[],
  rendered: readonly RenderedPageObservation[],
  maxPages: number,
): PageGeometryResult {
  if (!Number.isSafeInteger(maxPages) || maxPages < 1) {
    throw new RangeError('Invalid page limit');
  }
  if (native.length < 1 || native.length > maxPages || rendered.length > maxPages) {
    return { kind: 'rejected', reason: 'PAGE_COUNT' };
  }
  if (native.length !== rendered.length) {
    return { kind: 'rejected', reason: 'PARSER_DISAGREEMENT' };
  }
  for (let i = 0; i < native.length; i++) {
    const page = native[i];
    const view = rendered[i];
    if (
      !page ||
      !view ||
      !validBox(page.media) ||
      !validBox(page.crop) ||
      !validBox(view.visible) ||
      !validOrientation(page.rotation, page.userUnit) ||
      !validOrientation(view.rotation, view.userUnit)
    ) {
      return { kind: 'rejected', reason: 'INVALID_GEOMETRY' };
    }
    const visible = intersection(page.media, page.crop);
    if (!validBox(visible)) return { kind: 'rejected', reason: 'INVALID_GEOMETRY' };
    if (
      !visible.every((value, index) => value === view.visible[index]) ||
      page.rotation !== view.rotation ||
      page.userUnit !== view.userUnit
    ) {
      return { kind: 'rejected', reason: 'PARSER_DISAGREEMENT' };
    }
  }
  return { kind: 'verified', pageCount: native.length };
}
