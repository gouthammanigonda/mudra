import { expect, test } from 'vitest';
import {
  applyLocalMark,
  emptyMatchingFields,
  inspectMarkImage,
  nonblankPixels,
  type LocalMark,
} from './localMarks';
import { emptyDraft, type LocalField } from './localDraft';

const field: LocalField = {
  id: 'a',
  pageId: 'pdf:1',
  type: 'Signature',
  recipientId: 'owner',
  label: 'Signature',
  required: true,
  x: 1,
  y: 1,
  width: 20,
  height: 10,
  radioGroup: '',
  placeholder: '',
};
const draft = {
  ...emptyDraft(),
  fields: [
    field,
    { ...field, id: 'b' },
    { ...field, id: 'c', type: 'Initials' as const },
    { ...field, id: 'd', recipientId: 'other' },
  ],
};
const mark: LocalMark = {
  kind: 'Signature',
  mode: 'type',
  image: 'data:image/png;base64,fixture',
  text: 'Alex',
  style: 'Allura',
  ink: 'black',
};
test('bulk applies only empty same-signer same-type fields and retains earlier applied marks', () => {
  const old = applyLocalMark(draft, 'owner', {}, 'a', mark, false);
  const replacement = { ...mark, text: 'New' };
  expect(emptyMatchingFields(draft, 'owner', 'Signature', old).map((row) => row.id)).toEqual(['b']);
  const next = applyLocalMark(draft, 'owner', old, 'a', replacement, true);
  expect(next).toEqual({ a: mark, b: replacement });
  expect(applyLocalMark(draft, 'owner', next, 'd', mark, false)).toBe(next);
  expect(applyLocalMark(draft, 'owner', next, 'c', mark, false)).toBe(next);
});
test('image admission rejects unsafe headers and invisible or uniform marks', () => {
  const png = new Uint8Array(33);
  png.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  const view = new DataView(png.buffer);
  view.setUint32(16, 100);
  view.setUint32(20, 50);
  expect(inspectMarkImage(png)).toEqual({ mime: 'image/png', width: 100, height: 50 });
  view.setUint32(16, 5000);
  expect(() => inspectMarkImage(png)).toThrow();
  expect(() => inspectMarkImage(new Uint8Array([1, 2, 3]))).toThrow();
  expect(nonblankPixels(new Uint8ClampedArray([0, 0, 0, 0, 255, 255, 255, 255]))).toBe(false);
  expect(nonblankPixels(new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]))).toBe(true);
});
