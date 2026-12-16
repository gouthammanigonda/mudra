import { isIP } from 'node:net';
import { deletionIssueLimits } from './deletion-confirmation.js';
import type { createRateLimiter, RateDecision } from './rate-limit.js';

const issueIp = {
  name: 'delete-issue-ip-v1',
  limit: deletionIssueLimits.ip15m,
  windowSeconds: 900,
};
const issueShort = {
  name: 'delete-issue-account-short-v1',
  limit: deletionIssueLimits.account15m,
  windowSeconds: 900,
};
const issueDaily = {
  name: 'delete-issue-account-day-v1',
  limit: deletionIssueLimits.account24h,
  windowSeconds: 86400,
};
const failure = {
  name: 'delete-proof-account-v1',
  limit: deletionIssueLimits.accountFailures15m,
  windowSeconds: 900,
};

function validate(ip: string, userId: string) {
  if (!isIP(ip) || !userId || userId.length > 36) throw new Error('Invalid deletion scope');
}

// Reuse durable counters. Reserve outside the account transaction to avoid
// borrowing another connection while holding identity locks.
export function createDeletionAdmission(
  limiter: Pick<ReturnType<typeof createRateLimiter>, 'reserveFailure'>,
) {
  async function reserveIssue(ip: string, userId: string): Promise<RateDecision> {
    validate(ip, userId);
    const reservations: RateDecision[] = [];
    const release = async () => {
      for (const decision of reservations) {
        try {
          await decision.releaseOnSuccess?.();
        } catch {
          // An uncertain refund retains capacity rather than admitting excess.
        }
      }
    };
    for (const [policy, key] of [
      [issueIp, ip],
      [issueShort, userId],
      [issueDaily, userId],
    ] as const) {
      const decision = await limiter.reserveFailure(policy, [key]);
      if (!decision.allowed) {
        await release();
        return decision;
      }
      reservations.push(decision);
    }
    return { allowed: true, retryAfterSeconds: 0, releaseOnSuccess: release };
  }

  async function reserveProof(ip: string, userId: string): Promise<RateDecision> {
    validate(ip, userId);
    // Account-only scope: changing IP or requesting a new code cannot reset attempts.
    return limiter.reserveFailure(failure, [userId]);
  }

  // The issue reservation is retained on committed issuance or uncertain outcome.
  // Refund only a confirmed non-issuance. Refund proof only after confirmed fencing.
  return { reserveIssue, reserveProof };
}
