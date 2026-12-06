import { isIP } from 'node:net';
import type { createRateLimiter, RateDecision } from './rate-limit.js';

const ipPolicy = { name: 'login-ip-v1', limit: 30, windowSeconds: 900 };
const failurePolicy = { name: 'login-failure-v1', limit: 5, windowSeconds: 900 };

// SEC-05 initial testing limits, not production capacity. Transport must normalize IPs.
export function createLoginAdmission(limiter: ReturnType<typeof createRateLimiter>) {
  return async (ip: string, email: string): Promise<RateDecision> => {
    if (!isIP(ip) || !email || Buffer.byteLength(email) > 1024) {
      throw new Error('Invalid login scope');
    }
    const ipDecision = await limiter.consume(ipPolicy, [ip]);
    if (!ipDecision.allowed) return ipDecision;
    return limiter.reserveFailure(failurePolicy, [email.trim().toLowerCase(), ip]);
  };
}
