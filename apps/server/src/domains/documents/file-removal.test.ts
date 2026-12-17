import { describe, expect, it } from 'vitest';
import { fileRemovalInput, planFileRemoval } from './file-removal.js';

const documentId = '12345678-1234-4123-8123-123456789abc';
const fileId = '12345678-1234-4123-8123-123456789abd';
const input = { documentId, fileId, expectedRevision: '5', confirmFieldRemoval: false };
const files = ['a', 'b', 'c'].map((id, position) => ({ id, position }));

describe('file removal input', () => {
  it('requires a bounded unsigned revision and explicit confirmation flag', () => {
    expect(fileRemovalInput.safeParse(input).success).toBe(true);
    expect(
      fileRemovalInput.safeParse({ ...input, expectedRevision: '18446744073709551615' }).success,
    ).toBe(true);
    for (const expectedRevision of ['01', '-1', 'x', '18446744073709551616', 5]) {
      expect(fileRemovalInput.safeParse({ ...input, expectedRevision }).success).toBe(false);
    }
    expect(fileRemovalInput.safeParse({ ...input, confirmFieldRemoval: undefined }).success).toBe(
      false,
    );
    expect(fileRemovalInput.safeParse({ ...input, fileId: 'unrelated' }).success).toBe(false);
    expect(fileRemovalInput.safeParse({ ...input, extra: true }).success).toBe(false);
  });
});

describe('file removal positions', () => {
  it('preserves remaining identities and shifts only the suffix', () => {
    expect(planFileRemoval(files, 'b')).toEqual({
      removed: { id: 'b', position: 1 },
      shifts: [{ id: 'c', from: 2, to: 1 }],
    });
    expect(planFileRemoval(files, 'a')?.shifts).toEqual([
      { id: 'b', from: 1, to: 0 },
      { id: 'c', from: 2, to: 1 },
    ]);
    expect(planFileRemoval(files, 'c')?.shifts).toEqual([]);
    expect(planFileRemoval(files.slice(0, 1), 'a')?.shifts).toEqual([]);
    expect(planFileRemoval(files, 'unrelated')).toBeNull();
  });

  it('refuses inconsistent positions and duplicate identities', () => {
    expect(() => planFileRemoval([{ id: 'a', position: 1 }], 'a')).toThrow();
    expect(() =>
      planFileRemoval(
        [
          { id: 'a', position: 0 },
          { id: 'a', position: 1 },
        ],
        'a',
      ),
    ).toThrow();
  });
});
