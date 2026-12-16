import { describe, expect, test } from 'vitest';
import {
  verifyPageGeometry,
  type NativePageObservation,
  type RenderedPageObservation,
} from './page-geometry.js';

const native: NativePageObservation = {
  media: [-30, -20, 370, 580],
  crop: [-50, 0, 340, 500],
  rotation: 90,
  userUnit: 2,
};
const view: RenderedPageObservation = {
  visible: [-30, 0, 340, 500],
  rotation: 90,
  userUnit: 2,
};

describe('CON-06 native page geometry agreement', () => {
  test('preserves negative origins and intersects crop with media without rebasing', () => {
    expect(verifyPageGeometry([native], [view], 50)).toEqual({
      kind: 'verified',
      pageCount: 1,
    });
  });

  test('accepts mixed pages with each orthogonal rotation and positive UserUnit', () => {
    const pages = [0, 90, 180, 270].map((rotation, index) => ({
      ...native,
      rotation,
      userUnit: index + 1,
    }));
    const views = pages.map(({ rotation, userUnit }) => ({ ...view, rotation, userUnit }));
    expect(verifyPageGeometry(pages, views, 4)).toEqual({ kind: 'verified', pageCount: 4 });
  });

  test('rejects empty and over-limit documents without silently truncating', () => {
    expect(verifyPageGeometry([], [], 50)).toEqual({ kind: 'rejected', reason: 'PAGE_COUNT' });
    expect(verifyPageGeometry([native, native], [view, view], 1)).toEqual({
      kind: 'rejected',
      reason: 'PAGE_COUNT',
    });
    expect(verifyPageGeometry([native], [view, view], 1)).toEqual({
      kind: 'rejected',
      reason: 'PAGE_COUNT',
    });
  });

  test('rejects parser disagreement about count, crop, rotation and UserUnit', () => {
    const rejected = { kind: 'rejected', reason: 'PARSER_DISAGREEMENT' };
    expect(verifyPageGeometry([native], [], 50)).toEqual(rejected);
    expect(verifyPageGeometry([native], [{ ...view, visible: [0, 0, 370, 500] }], 50)).toEqual(
      rejected,
    );
    expect(verifyPageGeometry([native], [{ ...view, rotation: 0 }], 50)).toEqual(rejected);
    expect(verifyPageGeometry([native], [{ ...view, userUnit: 1 }], 50)).toEqual(rejected);
  });

  test('rejects nonfinite, reversed, empty and disjoint boxes', () => {
    const rejected = { kind: 'rejected', reason: 'INVALID_GEOMETRY' };
    for (const crop of [
      [0, 0, Infinity, 10],
      [10, 0, 0, 10],
      [0, 0, 0, 10],
      [400, 600, 500, 700],
    ] as const) {
      expect(verifyPageGeometry([{ ...native, crop }], [view], 50)).toEqual(rejected);
    }
  });

  test('rejects unsupported rotation and invalid UserUnit', () => {
    const rejected = { kind: 'rejected', reason: 'INVALID_GEOMETRY' };
    expect(verifyPageGeometry([{ ...native, rotation: 45 }], [view], 50)).toEqual(rejected);
    expect(verifyPageGeometry([{ ...native, userUnit: 0 }], [view], 50)).toEqual(rejected);
    expect(verifyPageGeometry([native], [{ ...view, userUnit: NaN }], 50)).toEqual(rejected);
  });

  test('uses the caller-supplied positive page limit', () => {
    expect(() => verifyPageGeometry([native], [view], 0)).toThrow(RangeError);
    expect(() => verifyPageGeometry([native], [view], Infinity)).toThrow(RangeError);
  });
});
