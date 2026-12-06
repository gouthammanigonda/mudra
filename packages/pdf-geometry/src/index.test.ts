import { expect, test } from 'vitest';
import {
  containsRect,
  invertAffine,
  overlaps,
  transformPoint,
  transformRect,
  type Affine,
} from './index.js';

test('point and rectangle roundtrips across four orthogonal rotations', () => {
  const matrices: Affine[] = [
    [2, 0, 0, -2, 40, 800],
    [0, 2, 2, 0, 40, 60],
    [-2, 0, 0, 2, 800, 60],
    [0, -2, -2, 0, 800, 800],
  ];
  const rect = { x: -10, y: 30, width: 50, height: 20 };
  for (const matrix of matrices) {
    const inverse = invertAffine(matrix);
    expect(transformRect(transformRect(rect, matrix), inverse)).toEqual(rect);
    const point = transformPoint(transformPoint({ x: -10, y: 30 }, matrix), inverse);
    expect(point.x).toBeCloseTo(-10);
    expect(point.y).toBeCloseTo(30);
  }
});
test('detects positive overlap including complete overlap; touching edges excluded; bounds unchanged', () => {
  const rect = { x: 0, y: 0, width: 10, height: 10 };
  expect(overlaps(rect, { ...rect, x: 10 })).toBe(false);
  expect(overlaps(rect, { ...rect, x: 9 })).toBe(true);
  expect(overlaps(rect, rect)).toBe(true);
  expect(containsRect(rect, rect)).toBe(true);
  expect(containsRect(rect, { ...rect, x: -1 })).toBe(false);
  expect(() => invertAffine([0, 0, 0, 0, 0, 0])).toThrow();
  expect(() => transformRect({ ...rect, width: 0 }, [1, 0, 0, 1, 0, 0])).toThrow();
});
