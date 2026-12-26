import { describe, expect, test } from 'vitest';
import { seedLimits } from '../runtime-config/limits.js';
import { checkUploadAcceptance, checkUploadReservation, type UploadUsage } from './upload-quota.js';

const snapshot = { revision: '1', limits: seedLimits };
const empty: UploadUsage = {
  acceptedBytes: 0,
  acceptedFiles: 0,
  acceptedPages: 0,
  reservedBytes: 0,
  reservedFiles: 0,
};

describe('upload quota arithmetic (CON-07 / CFG-T05)', () => {
  test('allows exact bytes and denies one byte over', () => {
    expect(checkUploadReservation(snapshot, empty, 25_000_000).allowed).toBe(true);
    expect(checkUploadReservation(snapshot, empty, 25_000_001).violations).toEqual(['BYTES']);
  });

  test('counts the first reservation before another tab can reserve', () => {
    const used = { ...empty, acceptedBytes: 15_000_000, acceptedFiles: 1, acceptedPages: 10 };
    expect(checkUploadReservation(snapshot, used, 8_000_000).allowed).toBe(true);
    const reserved = { ...used, reservedBytes: 8_000_000, reservedFiles: 1 };
    expect(checkUploadReservation(snapshot, reserved, 7_000_000).violations).toEqual(['BYTES']);
    expect(checkUploadReservation(snapshot, reserved, 2_000_000).allowed).toBe(true);
  });

  test('counts pending file slots and refuses drafts with no page capacity', () => {
    expect(
      checkUploadReservation(snapshot, { ...empty, acceptedFiles: 9, reservedFiles: 1 }, 1)
        .violations,
    ).toEqual(['FILES']);
    expect(checkUploadReservation(snapshot, { ...empty, acceptedPages: 50 }, 1).violations).toEqual(
      ['PAGES'],
    );
  });

  test('acceptance substitutes actual usage and does not count its own reservation twice', () => {
    const used = {
      ...empty,
      acceptedBytes: 15_000_000,
      reservedBytes: 2_000_000,
      acceptedFiles: 1,
      reservedFiles: 1,
      acceptedPages: 40,
    };
    expect(checkUploadAcceptance(snapshot, used, 8_000_000, 8_000_000, 10).allowed).toBe(true);
    expect(checkUploadAcceptance(snapshot, used, 8_000_000, 8_000_000, 11).violations).toEqual([
      'PAGES',
    ]);
    expect(checkUploadAcceptance(snapshot, used, 8_000_000, 7_000_000, 10).allowed).toBe(true);
  });

  test('rejects bytes beyond the reserved amount even if aggregate capacity is available', () => {
    expect(checkUploadAcceptance(snapshot, empty, 100, 101, 1).violations).toEqual([
      'RESERVATION_BYTES',
    ]);
  });

  test('accepts a pinned policy independently of a later synthetic lower admission policy', () => {
    const later = { revision: '2', limits: { ...seedLimits, maxPdfBytesPerRequest: 10_000_000 } };
    expect(checkUploadReservation(later, empty, 12_000_000).allowed).toBe(false);
    expect(checkUploadAcceptance(snapshot, empty, 12_000_000, 12_000_000, 1).allowed).toBe(true);
  });

  test('rejects malformed inputs and out-of-range pinned policy', () => {
    expect(() => checkUploadReservation(snapshot, empty, 0)).toThrow();
    expect(() => checkUploadReservation(snapshot, { ...empty, reservedBytes: -1 }, 1)).toThrow();
    expect(() => checkUploadReservation(snapshot, empty, 1.5)).toThrow();
    expect(() => checkUploadAcceptance(snapshot, empty, 100, 100, 0)).toThrow();
    expect(() => checkUploadReservation({ revision: '0', limits: seedLimits }, empty, 1)).toThrow();
    expect(() =>
      checkUploadReservation(
        { revision: '1', limits: { ...seedLimits, maxPdfBytesPerRequest: 25_000_001 } },
        empty,
        1,
      ),
    ).toThrow();
  });
});
