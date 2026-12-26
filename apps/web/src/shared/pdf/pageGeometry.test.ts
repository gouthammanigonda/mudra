import { expect, test } from 'vitest';
import { fromViewPercent, pageGeometry, toViewPercent, quantize } from './pageGeometry';

test('native rectangles project through rotations and negative crop origins', () => {
  const box = [-20, -30, 280, 370];
  const matrices = [
    { transform: [1, 0, 0, -1, 20, 370], width: 300, height: 400 },
    { transform: [0, 1, 1, 0, 30, 20], width: 400, height: 300 },
    { transform: [-1, 0, 0, 1, 280, 30], width: 300, height: 400 },
    { transform: [0, -1, -1, 0, 370, 280], width: 400, height: 300 },
  ];
  const native = { x: -10, y: 20, width: 80, height: 40 };
  for (const matrix of matrices) {
    const geometry = pageGeometry(box, matrix.transform, matrix.width, matrix.height);
    expect(fromViewPercent(toViewPercent(native, geometry), geometry)).toEqual(native);
    expect(fromViewPercent({ x: -1, y: 5, width: 10, height: 10 }, geometry)).toBeNull();
  }
});

test('quantization, cross-page projection and UserUnit scale preserve the contract', () => {
  const source = pageGeometry([0, 0, 300, 400], [2, 0, 0, -2, 0, 800], 600, 800);
  const target = pageGeometry([-10, 0, 390, 200], [0, 1, 1, 0, 0, 10], 200, 400);
  const view = { x: 10, y: 20, width: 30, height: 15 };
  const original = fromViewPercent(view, source);
  expect(original).not.toBeNull();
  const moved = fromViewPercent(toViewPercent(original!, source), target);
  expect(moved).not.toBeNull();
  const projected = toViewPercent(moved!, target);
  expect(projected.x).toBeCloseTo(view.x, 6);
  expect(projected.y).toBeCloseTo(view.y, 6);
  expect(quantize(-1.0000005)).toBe(-1.000001);
  expect(fromViewPercent({ ...view, width: 0 }, source)).toBeNull();
});
