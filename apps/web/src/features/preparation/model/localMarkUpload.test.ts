import { expect, test } from 'vitest';
import {
  hasVisibleMark,
  inspectMarkImage as inspectWithPolicy,
  MARK_UPLOAD_MAX_BYTES,
  markUploadLimitLabel,
} from './localMarkUpload';

const inspectMarkImage = (bytes: Uint8Array) => inspectWithPolicy(bytes, MARK_UPLOAD_MAX_BYTES);

// Synthetic header-only fixtures exercise pre-decode admission, not decoding.
function pngHeader(width: number, height: number, size = 33) {
  const bytes = new Uint8Array(size);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  view.setUint32(12, 0x49484452);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

test('recognizes actual PNG and JPEG dimensions before decoding', () => {
  expect(inspectMarkImage(pngHeader(480, 150))).toEqual({
    mime: 'image/png',
    width: 480,
    height: 150,
  });
  const jpeg = new Uint8Array([255, 216, 255, 192, 0, 11, 8, 0, 150, 1, 224, 1, 1, 17, 0]);
  expect(inspectMarkImage(jpeg)).toEqual({ mime: 'image/jpeg', width: 480, height: 150 });
});

test('rejects oversized, unsupported and truncated headers before decoding', () => {
  expect(inspectMarkImage(pngHeader(480, 150, MARK_UPLOAD_MAX_BYTES)).width).toBe(480);
  expect(() => inspectMarkImage(pngHeader(480, 150, MARK_UPLOAD_MAX_BYTES + 1))).toThrow(/2 MB/);
  expect(() => inspectMarkImage(pngHeader(0, 150))).toThrow(/dimensions/);
  expect(() => inspectMarkImage(pngHeader(2048, 2048))).toThrow(/dimensions/);
  expect(() => inspectMarkImage(pngHeader(2049, 1))).toThrow(/dimensions/);
  expect(() => inspectMarkImage(new Uint8Array([255, 216, 255, 192, 0, 11]))).toThrow(/JPEG/);
  expect(() => inspectMarkImage(new TextEncoder().encode('<svg/>'))).toThrow(/PNG or JPEG/);
});

test('blank transparent, white and uniform images do not count as a mark', () => {
  const pixels = (values: number[]) => new Uint8ClampedArray(values);
  expect(hasVisibleMark(pixels([0, 0, 0, 0, 0, 0, 0, 0]))).toBe(false);
  expect(hasVisibleMark(pixels([255, 255, 255, 255, 255, 255, 255, 255]))).toBe(false);
  expect(hasVisibleMark(pixels([0, 0, 0, 255, 0, 0, 0, 255]))).toBe(false);
  expect(hasVisibleMark(pixels([255, 255, 255, 255, 23, 74, 153, 255]))).toBe(true);
  expect(hasVisibleMark(pixels([0, 0, 0, 0, 23, 74, 153, 255]))).toBe(true);
});

test('mark upload uses the injected inclusive effective limit and fails closed without policy', () => {
  expect(inspectWithPolicy(pngHeader(20, 20, 128), 128).width).toBe(20);
  expect(() => inspectWithPolicy(pngHeader(20, 20, 129), 128)).toThrow('128 bytes');
  for (const invalid of [null, 0, NaN, MARK_UPLOAD_MAX_BYTES + 1]) {
    expect(() => inspectWithPolicy(pngHeader(20, 20), invalid)).toThrow(
      'configuration unavailable',
    );
  }
  expect(markUploadLimitLabel(2_000_000)).toBe('2 MB');
});
