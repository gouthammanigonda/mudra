import { expect, test } from 'vitest';
import { duplicateFieldBatch, moveFieldBatch } from './fieldBatch';
import { type LocalField, type LocalFile } from './localDraft';

const files: LocalFile[] = [{ id: 'a', name: 'a.pdf', bytes: 100, pages: 2 }];
const first: LocalField = {
  id: 'one',
  pageId: 'a:1',
  type: 'Signature',
  recipientId: 'signer',
  label: 'Signature',
  required: true,
  x: 10,
  y: 20,
  width: 30,
  height: 10,
  radioGroup: '',
  placeholder: '',
};
const second: LocalField = { ...first, id: 'two', pageId: 'a:2', x: 60 };

test('batch nudge preserves identity and rejects every edit if any rectangle leaves its page', () => {
  const result = moveFieldBatch([first, second], files, { dx: 2, dy: 2 });
  expect(result?.map((field) => [field.id, field.x, field.y])).toEqual([
    ['one', 12, 18],
    ['two', 62, 18],
  ]);
  expect(moveFieldBatch([first, second], files, { dx: 20, dy: 0 })).toBeNull();
  expect(first.x).toBe(10);
  expect(second.x).toBe(60);
});

test('duplicate batch preserves configuration but generates distinct identities', () => {
  let number = 0;
  const result = duplicateFieldBatch([first, second], files, () => 'copy-' + ++number);
  expect(result?.map((field) => [field.id, field.pageId, field.recipientId])).toEqual([
    ['copy-1', 'a:1', 'signer'],
    ['copy-2', 'a:2', 'signer'],
  ]);
  expect(result?.[0]?.x).toBe(13);
  expect(duplicateFieldBatch([first, second], files, () => 'new', 'missing:1')).toBeNull();
});
