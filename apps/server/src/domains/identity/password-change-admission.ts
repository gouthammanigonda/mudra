import { isIP } from 'node:net';
import type { createRateLimiter, RateDecision } from './rate-limit.js';

const ipPolicy = { name: 'password-change-ip-v1', limit: 30, windowSeconds: 900 };
const failurePolicy = { name: 'password-change-failure-v1', limit: 5, windowSeconds: 900 };

// RA-04: separate durable scopes; only a confirmed successful mutation refunds failure capacity.
export function createPasswordChangeAdmission(limiter: ReturnType<typeof createRateLimiter>) {
  return async (ip: string, userId: string): Promise<RateDecision> => {
    if (!isIP(ip) || !userId || Buffer.byteLength(userId) > 1024) {
      throw new Error('Invalid password change scope');
    }
    const peer = await limiter.consume(ipPolicy, [ip]);
    if (!peer.allowed) return peer;
    return limiter.reserveFailure(failurePolicy, [userId, ip]);
  };
}
