import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { currentPasswordSchema } from './password-policy.js';

// DEL-P01/02: pure, unmounted primitives. The caller must obtain the account
// and session from the trusted account boundary and the time from the DB,
// hold the challenge/account locks, persist attempts, and consume the proof
// with the irrevocable deletion intent. This module grants no authority.
export const deletionCodeLifetimeMs = 10 * 60 * 1000;
export const deletionCodeMaxFailures = 5;
export const deletionIssueLimits = {
  account15m: 3,
  account24h: 10,
  ip15m: 30,
  accountFailures15m: 5,
} as const;

const codeSchema = z.string().regex(/^[0-9]{8}$/);
export const deletionConfirmationRequestSchema = z.strictObject({});
export const accountDeletionRequestSchema = z.discriminatedUnion('method', [
  z.strictObject({
    method: z.literal('password'),
    currentPassword: currentPasswordSchema,
    confirmation: z.literal('DELETE'),
  }),
  z.strictObject({
    method: z.literal('emailCode'),
    code: codeSchema,
    confirmation: z.literal('DELETE'),
  }),
]);

interface DeletionScope {
  userId: string;
  sessionId: string;
}

export interface DeletionChallenge extends DeletionScope {
  challengeId: string;
  codeDigest: Buffer;
  issuedAtMs: number;
  expiresAtMs: number;
  failedAttempts: number;
}

function validScope(scope: DeletionScope) {
  return (
    typeof scope.userId === 'string' &&
    scope.userId.length > 0 &&
    scope.userId.length <= 36 &&
    typeof scope.sessionId === 'string' &&
    scope.sessionId.length > 0 &&
    scope.sessionId.length <= 36
  );
}

function validClock(nowMs: number) {
  return (
    Number.isSafeInteger(nowMs) &&
    nowMs > 0 &&
    nowMs <= Number.MAX_SAFE_INTEGER - deletionCodeLifetimeMs
  );
}

export function createDeletionCodeProof(key: Buffer) {
  if (key.length < 32) throw new Error('Invalid deletion proof key');
  const secret = Buffer.from(key);

  function digest(scope: DeletionScope, challengeId: string, code: string) {
    return createHmac('sha256', secret)
      .update(
        JSON.stringify([
          'mudra:identity-delete-code:v1',
          scope.userId,
          scope.sessionId,
          challengeId,
          code,
        ]),
      )
      .digest();
  }

  return {
    issue(scope: DeletionScope, nowMs: number): { code: string; challenge: DeletionChallenge } {
      if (!validScope(scope) || !validClock(nowMs))
        throw new Error('Invalid deletion challenge context');
      const challengeId = randomUUID();
      // randomInt is unbiased; padding keeps the full eight-digit code space.
      const code = randomInt(100_000_000).toString().padStart(8, '0');
      return {
        code,
        challenge: {
          userId: scope.userId,
          sessionId: scope.sessionId,
          challengeId,
          codeDigest: digest(scope, challengeId, code),
          issuedAtMs: nowMs,
          expiresAtMs: nowMs + deletionCodeLifetimeMs,
          failedAttempts: 0,
        },
      };
    },

    // 'matched' is NOT consumption or authorization. Only the locked deletion
    // service may use it; it must recheck eligibility and consume exactly once.
    check(
      scope: DeletionScope,
      challenge: DeletionChallenge,
      code: string,
      nowMs: number,
    ): 'matched' | 'incorrect' | 'unavailable' {
      if (
        !validScope(scope) ||
        !validClock(nowMs) ||
        !validClock(challenge.issuedAtMs) ||
        challenge.expiresAtMs !== challenge.issuedAtMs + deletionCodeLifetimeMs ||
        nowMs < challenge.issuedAtMs ||
        nowMs >= challenge.expiresAtMs ||
        challenge.userId !== scope.userId ||
        challenge.sessionId !== scope.sessionId ||
        !z.uuid().safeParse(challenge.challengeId).success ||
        !Number.isInteger(challenge.failedAttempts) ||
        challenge.failedAttempts < 0 ||
        challenge.failedAttempts >= deletionCodeMaxFailures ||
        !Buffer.isBuffer(challenge.codeDigest) ||
        challenge.codeDigest.length !== 32 ||
        !codeSchema.safeParse(code).success
      )
        return 'unavailable';
      return timingSafeEqual(challenge.codeDigest, digest(scope, challenge.challengeId, code))
        ? 'matched'
        : 'incorrect';
    },
  };
}
