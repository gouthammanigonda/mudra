import { ApiError, isRecord } from '../ApiError';
import { readData, requestJson } from '../apiClient';
import { decodeIdentityUser, type IdentityUser } from './identityUser';

export interface AccountSession {
  user: IdentityUser;
  session: { expiresAt: string };
  csrfToken: string;
}

export type SignOutProof = { kind: 'bootstrap' } | { kind: 'session'; token: string };

function decodeSession(body: unknown): AccountSession | null {
  const data = readData(body);
  if (data === null) return null;
  if (
    !isRecord(data) ||
    !isRecord(data.session) ||
    typeof data.session.expiresAt !== 'string' ||
    !Number.isFinite(Date.parse(data.session.expiresAt)) ||
    typeof data.csrfToken !== 'string' ||
    !/^[A-Za-z0-9_-]{43}$/.test(data.csrfToken)
  ) {
    throw new ApiError('INVALID_API_RESPONSE');
  }
  return {
    user: decodeIdentityUser(data.user),
    session: { expiresAt: data.session.expiresAt },
    csrfToken: data.csrfToken,
  };
}

// Passive bootstrap: the server returns null for an absent or inactive session.
export function getSession(signal?: AbortSignal): Promise<AccountSession | null> {
  return requestJson(
    '/api/auth/get-session',
    { csrf: { kind: 'bootstrap' }, ...(signal ? { signal } : {}) },
    decodeSession,
  );
}

// The caller chooses proof from the resolved session. Never retry with weaker proof.
export function signOut(proof: SignOutProof): Promise<void> {
  return requestJson(
    '/api/auth/sign-out',
    { method: 'POST', csrf: proof, json: {} },
    (body) => {
      const data = readData(body);
      if (!isRecord(data) || data.success !== true) {
        throw new ApiError('INVALID_API_RESPONSE');
      }
    },
  );
}
