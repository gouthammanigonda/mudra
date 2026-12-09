import { expect, test } from 'vitest';
import type { AccountSession } from '../../api/auth';
import type { SessionState } from '../../features/auth';
import { decideRouteAccess, type RouteAccess, type RouteDecision } from './routeAccess';

const account: AccountSession = {
  user: { id: 'synthetic', name: 'Test', email: 'test@example.invalid', emailVerified: false },
  session: { expiresAt: '2026-12-16T00:00:00.000Z' },
  csrfToken: 'a'.repeat(43),
};

const states: SessionState[] = [
  { kind: 'loading' },
  { kind: 'unavailable' },
  { kind: 'anonymous' },
  { kind: 'unverified', account },
  { kind: 'verified', account: { ...account, user: { ...account.user, emailVerified: true } } },
];

const allow: RouteDecision = { kind: 'allow' };
const signIn: RouteDecision = { kind: 'redirect', to: '/sign-in' };
const verify: RouteDecision = { kind: 'redirect', to: '/verify-email' };
const dashboard: RouteDecision = { kind: 'redirect', to: '/dashboard' };

const cases: [RouteAccess, RouteDecision[]][] = [
  ['entry', [{ kind: 'loading' }, { kind: 'unavailable' }, allow, verify, dashboard]],
  ['account', [{ kind: 'loading' }, { kind: 'unavailable' }, signIn, allow, allow]],
  ['verified', [{ kind: 'loading' }, { kind: 'unavailable' }, signIn, verify, allow]],
];

test.each(cases)('%s route access handles all five session states', (access, expected) => {
  expect(states.map((state) => decideRouteAccess(access, state))).toEqual(expected);
});
