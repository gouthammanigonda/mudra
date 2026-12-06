// DOC-018 CON-06: native absolute coordinates, CSS viewport affine transforms.
// No rounding, persistence serialization or PDF renderer assumptions in this layer.
export type Point = Readonly<{ x: number; y: number }>;
export type Rect = Readonly<{ x: number; y: number; width: number; height: number }>;
export type Affine = readonly [number, number, number, number, number, number];

function requireFinite(values: readonly number[]) {
  if (!values.every(Number.isFinite)) throw new Error('Non-finite geometry');
}

export function transformPoint(point: Point, matrix: Affine): Point {
  requireFinite([point.x, point.y, ...matrix]);
  const [a, b, c, d, e, f] = matrix;
  const result = { x: a * point.x + c * point.y + e, y: b * point.x + d * point.y + f };
  requireFinite([result.x, result.y]);
  return result;
}

export function invertAffine(matrix: Affine): Affine {
  requireFinite(matrix);
  const [a, b, c, d, e, f] = matrix;
  const determinant = a * d - b * c;
  if (!Number.isFinite(determinant) || determinant === 0) throw new Error('Singular transform');
  const inverse: Affine = [
    d / determinant,
    -b / determinant,
    -c / determinant,
    a / determinant,
    (c * f - d * e) / determinant,
    (b * e - a * f) / determinant,
  ];
  requireFinite(inverse);
  return inverse;
}

function validateRect(rect: Rect) {
  requireFinite([
    rect.x,
    rect.y,
    rect.width,
    rect.height,
    rect.x + rect.width,
    rect.y + rect.height,
  ]);
  if (rect.width <= 0 || rect.height <= 0) throw new Error('Invalid rectangle size');
}

export function transformRect(rect: Rect, matrix: Affine): Rect {
  validateRect(rect);
  const points = [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.width, y: rect.y },
    { x: rect.x, y: rect.y + rect.height },
    { x: rect.x + rect.width, y: rect.y + rect.height },
  ].map((point) => transformPoint(point, matrix));
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const result = { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
  validateRect(result);
  return result;
}

export function overlaps(first: Rect, second: Rect): boolean {
  validateRect(first);
  validateRect(second);
  return (
    Math.min(first.x + first.width, second.x + second.width) > Math.max(first.x, second.x) &&
    Math.min(first.y + first.height, second.y + second.height) > Math.max(first.y, second.y)
  );
}

export function containsRect(bounds: Rect, rect: Rect): boolean {
  validateRect(bounds);
  validateRect(rect);
  return (
    rect.x >= bounds.x &&
    rect.y >= bounds.y &&
    rect.x + rect.width <= bounds.x + bounds.width &&
    rect.y + rect.height <= bounds.y + bounds.height
  );
}
