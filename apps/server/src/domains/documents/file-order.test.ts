import { describe, expect, test } from 'vitest';
import { classifyFileOrder, fileOrderCommandSchema } from './file-order.js';

const a = '11111111-1111-4111-8111-111111111111';
const b = '22222222-2222-4222-8222-222222222222';
const c = '33333333-3333-4333-8333-333333333333';

describe('WP-0403 file order', () => {
  test('accepts an exact permutation and detects a no-op', () => {
    expect(classifyFileOrder([a, b, c], [c, a, b])).toBe('changed');
    expect(classifyFileOrder([a, b], [a, b])).toBe('unchanged');
    expect(classifyFileOrder([], [])).toBe('unchanged');
  });

  test('rejects duplicate, incomplete, extra and unrelated IDs', () => {
    for (const input of [[a, a], [a], [a, b, c], [a, c]]) {
      expect(classifyFileOrder([a, b], input)).toBe('invalid');
    }
  });

  test('validates IDs, bounds, strict shape and unsigned decimal revisions', () => {
    const input = { documentId: a, expectedRevision: '0', fileIds: [b] };
    expect(fileOrderCommandSchema.safeParse(input).success).toBe(true);
    expect(
      fileOrderCommandSchema.safeParse({ ...input, expectedRevision: '18446744073709551615' })
        .success,
    ).toBe(true);
    for (const expectedRevision of ['00', '-1', '1e1', '18446744073709551616', 1]) {
      expect(fileOrderCommandSchema.safeParse({ ...input, expectedRevision }).success).toBe(false);
    }
    for (const fileIds of [['bad'], Array(11).fill(b), [1]]) {
      expect(fileOrderCommandSchema.safeParse({ ...input, fileIds }).success).toBe(false);
    }
    expect(fileOrderCommandSchema.safeParse({ ...input, documentId: 'bad' }).success).toBe(false);
    expect(fileOrderCommandSchema.safeParse({ ...input, extra: true }).success).toBe(false);
  });
});
