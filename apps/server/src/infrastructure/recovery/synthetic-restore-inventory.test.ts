import { createHash } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import type { RecoveryRecord } from './recovery-ledger.js';
import { verifySyntheticRestoreInventory } from './synthetic-restore-inventory.js';

const backup = { id: 'synthetic-backup', capturedAt: '2026-12-16T00:00:00.000Z' };
const cutover = '2026-12-17T00:00:00.000Z';
const boundary = 'synthetic-writers-fenced';
const intent = {
  kind: 'account-deletion',
  accountId: 'synthetic-account',
  intentId: '11111111-1111-4111-8111-111111111111',
  preparedAt: '2026-12-16T12:00:00.000Z',
} as const;
const purge = {
  kind: 'document-purge',
  documentId: '22222222-2222-4222-8222-222222222222',
  generation: '1',
  preparedAt: intent.preparedAt,
} as const;

function object(key: string, record: RecoveryRecord) {
  return { key, bytes: Buffer.from(JSON.stringify(record)) };
}

function fixture() {
  const first = object(`v1/account-deletion/${intent.intentId}.json`, intent);
  const second = object(`v1/document-purge/${purge.documentId}/1.json`, purge);
  const expected = [first, second].map(({ key, bytes }) => ({
    key,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  }));
  const evidence = {
    backup: { ...backup },
    cutover,
    boundary,
    intervals: [{ from: backup.capturedAt, through: cutover }],
    expected,
  };
  const pages = [
    { boundary, cursor: null, nextCursor: 'page-2', objects: [first] },
    { boundary, cursor: 'page-2', nextCursor: null, objects: [second] },
  ];
  return { evidence, pages };
}

function verify({ evidence, pages }: ReturnType<typeof fixture>) {
  return verifySyntheticRestoreInventory(backup, cutover, evidence, pages);
}

describe('REC-C01–04 synthetic restore inventory', () => {
  test('requires exact coverage and validates both record kinds across pages', () => {
    expect(verify(fixture())).toEqual([intent, purge]);
  });

  test('rejects an unknown or mismatched backup or cutover', () => {
    const { evidence, pages } = fixture();
    for (const id of ['unknown', '']) {
      expect(() =>
        verifySyntheticRestoreInventory({ ...backup, id }, cutover, evidence, pages),
      ).toThrow('unverified');
    }
    expect(() =>
      verifySyntheticRestoreInventory(backup, backup.capturedAt, evidence, pages),
    ).toThrow('unverified');
  });

  test('rejects gaps or truncated coverage', () => {
    const f = fixture();
    f.evidence.intervals = [
      { from: backup.capturedAt, through: '2026-12-16T06:00:00.000Z' },
      { from: '2026-12-16T07:00:00.000Z', through: cutover },
    ];
    expect(() => verify(f)).toThrow('unverified');
    f.evidence.intervals.pop();
    expect(() => verify(f)).toThrow('unverified');
  });

  test('does not infer completeness from a listing or an empty response', () => {
    const f = fixture();
    expect(() => verifySyntheticRestoreInventory(backup, cutover, {}, f.pages)).toThrow();
    f.pages[1]!.objects = [];
    expect(() => verify(f)).toThrow('unverified');
  });

  test('rejects missing, repeated or incorrectly ordered pages', () => {
    const f = fixture();
    expect(() => verify({ ...f, pages: f.pages.slice(0, 1) })).toThrow();
    expect(() => verify({ ...f, pages: [...f.pages].reverse() })).toThrow();
    expect(() => verify({ ...f, pages: [...f.pages, f.pages[1]!] })).toThrow();
  });

  test('rejects a changed writer boundary during enumeration', () => {
    const f = fixture();
    f.pages[1]!.boundary = 'different-boundary';
    expect(() => verify(f)).toThrow('unverified');
  });

  test('rejects changed bodies, unexpected keys and duplicate objects', () => {
    const f = fixture();
    f.pages[0]!.objects[0]!.bytes = Buffer.from('{}');
    expect(() => verify(f)).toThrow('unverified');
    const g = fixture();
    g.pages[0]!.objects[0]!.key = 'unknown.json';
    expect(() => verify(g)).toThrow('unverified');
    const h = fixture();
    h.pages[1]!.objects.push(h.pages[0]!.objects[0]!);
    expect(() => verify(h)).toThrow('unverified');
  });

  test('rejects invalid records even when their fixture digest matches', () => {
    for (const bytes of [
      Buffer.from(JSON.stringify(intent, null, 2)),
      Buffer.from(JSON.stringify({ ...intent, intentId: purge.documentId })),
      Buffer.from(JSON.stringify({ ...intent, email: 'synthetic@example.invalid' })),
      Buffer.from([255]),
      Buffer.alloc(1025),
    ]) {
      const f = fixture();
      f.pages[0]!.objects[0]!.bytes = bytes;
      f.evidence.expected[0]!.sha256 = createHash('sha256').update(bytes).digest('hex');
      expect(() => verify(f)).toThrow('unverified');
    }
  });

  test('rejects duplicate expected entries and records after cutover', () => {
    const f = fixture();
    f.evidence.expected.push(f.evidence.expected[0]!);
    expect(() => verify(f)).toThrow('unverified');
    const g = fixture();
    const bytes = Buffer.from(
      JSON.stringify({ ...intent, preparedAt: '2026-12-18T00:00:00.000Z' }),
    );
    g.pages[0]!.objects[0]!.bytes = bytes;
    g.evidence.expected[0]!.sha256 = createHash('sha256').update(bytes).digest('hex');
    expect(() => verify(g)).toThrow('unverified');
  });
});
