import { describe, expect, test } from 'vitest';
import { fileRemovalInput, planFileRemoval } from './file-removal.js';

const a = '11111111-1111-4111-8111-111111111111';
const b = '22222222-2222-4222-8222-222222222222';
const c = '33333333-3333-4333-8333-333333333333';

describe('WP-0403 file removal', () => {
  test('validates canonical IDs, strict shape, revision bounds and boolean confirmation', () => {
    const valid = { documentId: a, fileId: b, expectedRevision: '0', confirmFieldRemoval: true };
    expect(fileRemovalInput.safeParse(valid).success).toBe(true);
    expect(fileRemovalInput.safeParse({ ...valid, confirmFieldRemoval: false }).success).toBe(true);
    expect(
      fileRemovalInput.safeParse({ ...valid, expectedRevision: '18446744073709551615' }).success,
    ).toBe(true);
    for (const expectedRevision of ['00', '-1', '18446744073709551616', 1]) {
      expect(fileRemovalInput.safeParse({ ...valid, expectedRevision }).success).toBe(false);
    }
    expect(fileRemovalInput.safeParse({ ...valid, documentId: 'bad' }).success).toBe(false);
    expect(
      fileRemovalInput.safeParse({
        ...valid,
        fileId: 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA',
      }).success,
    ).toBe(false);
    expect(fileRemovalInput.safeParse({ ...valid, confirmFieldRemoval: 'true' }).success).toBe(
      false,
    );
    expect(fileRemovalInput.safeParse({ ...valid, extra: true }).success).toBe(false);
  });

  test('compacts only suffix positions in ascending order', () => {
    const files = [
      { id: a, position: 0 },
      { id: b, position: 1 },
      { id: c, position: 2 },
    ];
    expect(planFileRemoval(files, a)).toEqual({
      removed: { id: a, position: 0 },
      shifts: [
        { id: b, from: 1, to: 0 },
        { id: c, from: 2, to: 1 },
      ],
    });
    expect(planFileRemoval(files, c)).toEqual({
      removed: { id: c, position: 2 },
      shifts: [],
    });
    expect(planFileRemoval(files, '44444444-4444-4444-8444-444444444444')).toBeNull();
  });

  test('rejects non-contiguous positions or duplicate IDs', () => {
    expect(() =>
      planFileRemoval(
        [
          { id: a, position: 0 },
          { id: b, position: 2 },
        ],
        a,
      ),
    ).toThrow('Document positions require reconciliation');
    expect(() =>
      planFileRemoval(
        [
          { id: a, position: 0 },
          { id: a, position: 1 },
        ],
        a,
      ),
    ).toThrow('Document positions require reconciliation');
  });
});
