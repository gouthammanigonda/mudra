import { isIP } from 'node:net';
import type { createRateLimiter } from './rate-limit.js';
import { createLoginAdmission } from './login-admission.js';
export type AuthAction = 'sign-up/email' | 'sign-in/email' | 'sign-out' | 'get-session';

// Approved CORE-03 provisional fixed-window policies; never trust forwarded client IP.
export function createCoreAdmission(limiter: ReturnType<typeof createRateLimiter>) {
  const login = createLoginAdmission(limiter);
  return async (action: AuthAction, ip: string, email?: string) => {
    if (!isIP(ip)) throw new Error('Invalid admission scope');
    if (action === 'sign-in/email') return login(ip, email ?? '');
    if (action === 'sign-up/email') {
      if (!email || Buffer.byteLength(email) > 1024) throw new Error('Invalid signup scope');
      const peer = await limiter.consume({ name: 'signup-ip-v1', limit: 10, windowSeconds: 3600 }, [
        ip,
      ]);
      if (!peer.allowed) return peer;
      return limiter.consume({ name: 'signup-address-v1', limit: 3, windowSeconds: 3600 }, [
        email.trim().toLowerCase(),
      ]);
    }
    if (action === 'get-session')
      return limiter.consume({ name: 'session-read-ip-v1', limit: 120, windowSeconds: 60 }, [ip]);
    return limiter.consume({ name: 'logout-ip-v1', limit: 60, windowSeconds: 60 }, [ip]);
  };
}
