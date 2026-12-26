import {
  containsRect,
  invertAffine,
  transformRect,
  type Affine,
  type Rect,
} from '@mudra/pdf-geometry';

/** CON-06: native absolute PDF coordinates; projection uses scale-one CSS viewport. */
export type PageGeometry = Readonly<{
  bounds: Rect;
  transform: Affine;
  width: number;
  height: number;
}>;

export function pageGeometry(
  view: readonly number[],
  transform: readonly number[],
  width: number,
  height: number,
): PageGeometry {
  const [x, y, right, top] = view;
  if (
    x === undefined ||
    y === undefined ||
    right === undefined ||
    top === undefined ||
    transform.length !== 6 ||
    ![x, y, right, top, width, height, ...transform].every(Number.isFinite) ||
    right <= x ||
    top <= y ||
    width <= 0 ||
    height <= 0
  )
    throw new Error('Invalid PDF geometry');
  const matrix = [...transform] as unknown as Affine;
  invertAffine(matrix);
  return { bounds: { x, y, width: right - x, height: top - y }, transform: matrix, width, height };
}

/** Normalized CSS projection is derived, never persisted. */
export function toViewPercent(rect: Rect, page: PageGeometry): Rect {
  const view = transformRect(rect, page.transform);
  return {
    x: (view.x / page.width) * 100,
    y: (view.y / page.height) * 100,
    width: (view.width / page.width) * 100,
    height: (view.height / page.height) * 100,
  };
}

export function quantize(value: number) {
  return (Math.sign(value) * Math.round(Math.abs(value) * 1_000_000)) / 1_000_000;
}

/** Reject out-of-bounds committed rectangles instead of silently changing the intended placement. */
export function fromViewPercent(view: Rect, page: PageGeometry): Rect | null {
  try {
    const rect = transformRect(
      {
        x: (view.x * page.width) / 100,
        y: (view.y * page.height) / 100,
        width: (view.width * page.width) / 100,
        height: (view.height * page.height) / 100,
      },
      invertAffine(page.transform),
    );
    const committed = {
      x: quantize(rect.x),
      y: quantize(rect.y),
      width: quantize(rect.width),
      height: quantize(rect.height),
    };
    return containsRect(page.bounds, committed) ? committed : null;
  } catch {
    return null;
  }
}

export const samplePageGeometry = pageGeometry([0, 0, 100, 100], [1, 0, 0, -1, 0, 100], 100, 100);
