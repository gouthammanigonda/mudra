import { expect, test } from 'vitest';
import type { AccountSession } from '../../../api/auth';
import { resolveSessionState } from './sessionState';

const account: AccountSession = {
  user: { id: 'synthetic', name: 'Test', email: 'test@example.invalid', emailVerified: false },
  session: { expiresAt: '2026-12-16T00:00:00.000Z' },
  csrfToken: 'a'.repeat(43),
};

test('only a null server session resolves as anonymous', () => {
  expect(resolveSessionState(null)).toEqual({ kind: 'anonymous' });
});

test('unverified identity is restricted separately from verified identity', () => {
  expect(resolveSessionState(account)).toEqual({ kind: 'unverified', account });
  const verified = { ...account, user: { ...account.user, emailVerified: true } };
  expect(resolveSessionState(verified)).toEqual({ kind: 'verified', account: verified });
});
