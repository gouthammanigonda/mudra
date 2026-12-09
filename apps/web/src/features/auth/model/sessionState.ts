import type { AccountSession } from '../../../api/auth';

export type SessionState =
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'anonymous' }
  | { kind: 'unverified'; account: AccountSession }
  | { kind: 'verified'; account: AccountSession };

export function resolveSessionState(account: AccountSession | null): SessionState {
  if (account === null) return { kind: 'anonymous' };
  // Verification is server-resolved; this is UX state, not an authorization decision.
  return account.user.emailVerified
    ? { kind: 'verified', account }
    : { kind: 'unverified', account };
}
