import { describe, expect, it } from 'vitest';
import {
  accountDeletionRequestSchema,
  createDeletionCodeProof,
  deletionCodeLifetimeMs,
  deletionCodeMaxFailures,
  deletionConfirmationRequestSchema,
} from './deletion-confirmation.js';

const scope = { userId: 'fixture-user', sessionId: 'fixture-session' };
const now = Date.UTC(2026, 11, 16);
const key = Buffer.alloc(32, 19);

describe('DEL-P01/02 unmounted confirmation primitives', () => {
  it('accepts only strict, explicit confirmation requests', () => {
    expect(deletionConfirmationRequestSchema.safeParse({}).success).toBe(true);
    expect(
      deletionConfirmationRequestSchema.safeParse({ email: 'fixture@example.invalid' }).success,
    ).toBe(false);
    for (const body of [
      { method: 'password', currentPassword: 'existing', confirmation: 'DELETE' },
      { method: 'emailCode', code: '00001234', confirmation: 'DELETE' },
    ])
      expect(accountDeletionRequestSchema.safeParse(body).success).toBe(true);
    for (const body of [
      { method: 'password', currentPassword: '', confirmation: 'DELETE' },
      { method: 'password', currentPassword: 'x'.repeat(129), confirmation: 'DELETE' },
      { method: 'emailCode', code: '1234567', confirmation: 'DELETE' },
      { method: 'emailCode', code: 12345678, confirmation: 'DELETE' },
      { method: 'emailCode', code: '１２３４５６７８', confirmation: 'DELETE' },
      { method: 'emailCode', code: '00001234', confirmation: 'delete' },
      { method: 'emailCode', code: '00001234', confirmation: 'DELETE', userId: 'other' },
      { method: 'google', confirmation: 'DELETE' },
    ])
      expect(accountDeletionRequestSchema.safeParse(body).success).toBe(false);
  });

  it('issues eight digits and retains only a keyed digest in the challenge', () => {
    const proof = createDeletionCodeProof(key);
    const { code, challenge } = proof.issue(scope, now);
    expect(code).toMatch(/^[0-9]{8}$/);
    expect(challenge.codeDigest).toHaveLength(32);
    expect(challenge).not.toHaveProperty('code');
    expect(challenge.expiresAtMs).toBe(now + deletionCodeLifetimeMs);
    expect(proof.check(scope, challenge, code, now)).toBe('matched');
    const wrong = (code[0] === '0' ? '1' : '0') + code.slice(1);
    expect(proof.check(scope, challenge, wrong, now)).toBe('incorrect');
  });

  it('binds proof to exact account, session, challenge and key', () => {
    const proof = createDeletionCodeProof(key);
    const first = proof.issue(scope, now);
    const second = proof.issue(scope, now);
    expect(proof.check({ ...scope, userId: 'other' }, first.challenge, first.code, now)).toBe(
      'unavailable',
    );
    expect(
      proof.check(
        { ...scope, userId: scope.userId.toUpperCase() },
        first.challenge,
        first.code,
        now,
      ),
    ).toBe('unavailable');
    expect(proof.check({ ...scope, sessionId: 'other' }, first.challenge, first.code, now)).toBe(
      'unavailable',
    );
    expect(
      proof.check(
        scope,
        { ...first.challenge, challengeId: second.challenge.challengeId },
        first.code,
        now,
      ),
    ).toBe('incorrect');
    expect(
      createDeletionCodeProof(Buffer.alloc(32, 20)).check(scope, first.challenge, first.code, now),
    ).toBe('incorrect');
  });

  it('rejects at the exact deadline, before issuance, and at five failures', () => {
    const proof = createDeletionCodeProof(key);
    const { challenge, code } = proof.issue(scope, now);
    expect(proof.check(scope, challenge, code, challenge.expiresAtMs - 1)).toBe('matched');
    expect(proof.check(scope, challenge, code, challenge.expiresAtMs)).toBe('unavailable');
    expect(proof.check(scope, challenge, code, now - 1)).toBe('unavailable');
    expect(
      proof.check(scope, { ...challenge, failedAttempts: deletionCodeMaxFailures }, code, now),
    ).toBe('unavailable');
    expect(
      proof.check(scope, { ...challenge, failedAttempts: deletionCodeMaxFailures - 1 }, code, now),
    ).toBe('matched');
  });

  it('fails closed for malformed state, clocks and short keys', () => {
    expect(() => createDeletionCodeProof(Buffer.alloc(31))).toThrow();
    const proof = createDeletionCodeProof(key);
    expect(() => proof.issue({ ...scope, userId: '' }, now)).toThrow();
    expect(() => proof.issue(scope, NaN)).toThrow();
    const { challenge, code } = proof.issue(scope, now);
    expect(proof.check(scope, { ...challenge, codeDigest: Buffer.alloc(31) }, code, now)).toBe(
      'unavailable',
    );
    expect(
      proof.check(scope, { ...challenge, expiresAtMs: challenge.expiresAtMs + 1 }, code, now),
    ).toBe('unavailable');
    expect(proof.check(scope, { ...challenge, failedAttempts: -1 }, code, now)).toBe('unavailable');
    expect(proof.check(scope, challenge, 'bad', now)).toBe('unavailable');
  });
});
