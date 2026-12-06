import { isIP } from 'node:net';
import type { createRateLimiter, RateDecision } from './rate-limit.js';

type DeliveryAction = 'recovery' | 'verification';

// SEC-05 provisional per-action limits; trusted normalized IP supplied by transport.
export function createRecoveryAdmission(limiter: ReturnType<typeof createRateLimiter>) {
  return async (action: DeliveryAction, ip: string, email: string): Promise<RateDecision> => {
    const account = email.trim().toLowerCase();
    if (!isIP(ip) || !account || Buffer.byteLength(account) > 1024) {
      throw new Error('Invalid delivery scope');
    }
    const ipDecision = await limiter.consume(
      { name: action + '-ip-v1', limit: 20, windowSeconds: 3600 },
      [ip],
    );
    if (!ipDecision.allowed) return ipDecision;
    return limiter.consume(
      { name: action + '-address-v1', limit: 3, windowSeconds: 3600 },
      [account],
    );
  };
}
