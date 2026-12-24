import { describe, expect, test } from 'vitest';
import { parseByteRangeHeader } from './pdf-range.js';

describe('WP-0403 PDF byte range parser', () => {
  test('returns full when Range header is absent', () => {
    expect(parseByteRangeHeader(undefined, 100)).toEqual({ kind: 'full' });
  });

  test('parses valid explicit, open-ended and suffix single byte ranges', () => {
    expect(parseByteRangeHeader('bytes=0-9', 100)).toEqual({
      kind: 'partial',
      start: 0,
      end: 9,
      length: 10,
    });
    expect(parseByteRangeHeader('bytes=50-500', 100)).toEqual({
      kind: 'partial',
      start: 50,
      end: 99,
      length: 50,
    });
    expect(parseByteRangeHeader('bytes=90-', 100)).toEqual({
      kind: 'partial',
      start: 90,
      end: 99,
      length: 10,
    });
    expect(parseByteRangeHeader('bytes=-10', 100)).toEqual({
      kind: 'partial',
      start: 90,
      end: 99,
      length: 10,
    });
    expect(parseByteRangeHeader('bytes=-500', 100)).toEqual({
      kind: 'partial',
      start: 0,
      end: 99,
      length: 100,
    });
  });

  test('rejects multi-range, non-byte units, inverted, empty and out-of-bounds ranges', () => {
    for (const header of [
      '',
      'bytes=-',
      'bytes=0-1, 2-3',
      'items=0-5',
      'bytes=100-110',
      'bytes=10-5',
      'bytes=-0',
      'bytes=abc-def',
      'bytes=0-10 extra',
    ]) {
      expect(parseByteRangeHeader(header, 100)).toEqual({ kind: 'unsatisfiable' });
    }
    expect(parseByteRangeHeader('bytes=0-0', 0)).toEqual({ kind: 'unsatisfiable' });
  });
});
