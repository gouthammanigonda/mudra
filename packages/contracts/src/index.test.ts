import { expect, test } from 'vitest';
import { errorSchema, healthSchema, revisionSchema } from './index.js';

test('revision stays an exact unsigned decimal string', () => {
  for (const value of ['0', '9007199254740993', '18446744073709551615']) {
    expect(revisionSchema.safeParse(value).success).toBe(true);
  }
  for (const value of ['01', '-1', '1.2', '18446744073709551616', 'invalid', 1]) {
    expect(revisionSchema.safeParse(value).success).toBe(false);
  }
});
test('health and errors reject unexpected data', () => {
  expect(healthSchema.safeParse({ status: 'OK' }).success).toBe(true);
  expect(healthSchema.safeParse({ status: 'OK', detail: 'private' }).success).toBe(false);
  const error = { code: 'TEMPORARY_UNAVAILABLE', message: 'Unavailable', requestId: 'synthetic' };
  expect(errorSchema.safeParse({ error }).success).toBe(true);
  expect(errorSchema.safeParse({ error: { ...error, stack: 'private' } }).success).toBe(false);
});
