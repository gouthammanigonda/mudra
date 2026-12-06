import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { z } from 'zod';
import type { createRecoveryRequest } from './recovery-request.js';
import type { createIdentityTokenGate, IdentityTokenPurpose } from './token-gate.js';
import type { createRecoveryBridge } from './recovery-bridge.js';
import type { createRateLimiter } from './rate-limit.js';

interface BoundaryConfig {
  origin: string;
  request: Pick<ReturnType<typeof createRecoveryRequest>, 'request'>;
  gate: Pick<ReturnType<typeof createIdentityTokenGate>, 'resolveCurrentUser'>;
  bridge: Pick<ReturnType<typeof createRecoveryBridge>, 'reset' | 'verify'>;
  limiter: Pick<ReturnType<typeof createRateLimiter>, 'reserveFailure'>;
}

const emailBody = z.strictObject({ email: z.string().trim().max(254).pipe(z.email()) });
const token = z
  .string()
  .min(1)
  .max(4096)
  .refine((value) => Buffer.byteLength(value) <= 4096);
const resetBody = z.strictObject({ token, newPassword: z.string().min(12).max(128) });
const verifyBody = z.strictObject({ token });
const maxBodyBytes = 8192;
const confirmationPolicy = { name: 'identity-confirm-ip-v1', limit: 10, windowSeconds: 900 };

// Isolated Request boundary only. The raw Express path/stream/header guard and authenticated
// verification resend must be completed before mounting. No direct library forwarding.
export function createRecoveryHttpBoundary(config: BoundaryConfig) {
  if (new URL(config.origin).origin !== config.origin || !config.origin.startsWith('https://')) {
    throw new Error('Invalid recovery HTTP origin');
  }
  return async (request: Request, trustedIp: string): Promise<Response> => {
    const requestId = randomUUID();
    const respond = (status: number, body: unknown, retryAfter?: number) => {
      const headers = new Headers({
        'cache-control': 'private, no-store',
        'referrer-policy': 'no-referrer',
        'x-content-type-options': 'nosniff',
        'x-request-id': requestId,
      });
      if (retryAfter !== undefined) headers.set('retry-after', String(retryAfter));
      return Response.json(body, { status, headers });
    };
    const error = (
      status: number,
      code: string,
      message = 'Authentication request could not be completed',
      retryAfter?: number,
    ) => respond(status, { error: { code, message, requestId } }, retryAfter);
    const unavailable = () =>
      error(422, 'LINK_UNAVAILABLE', 'This link is unavailable. Request a new link.');
    try {
      const url = new URL(request.url);
      if (url.origin !== config.origin || request.headers.get('origin') !== config.origin) {
        return error(403, 'INVALID_ORIGIN');
      }
      if (url.search || url.hash || request.headers.has('authorization') || !isIP(trustedIp)) {
        return error(400, 'INVALID_REQUEST');
      }
      const path = url.pathname;
      if (
        ![
          '/api/auth/recovery/request',
          '/api/auth/recovery/confirm',
          '/api/auth/verification/confirm',
        ].includes(path)
      ) {
        return error(404, 'RESOURCE_UNAVAILABLE');
      }
      if (request.method !== 'POST') return error(405, 'INVALID_METHOD');
      if (request.headers.get('x-mudra-csrf') !== 'bootstrap') return error(403, 'CSRF_INVALID');
      const contentType = request.headers.get('content-type')?.trim().toLowerCase();
      if (!contentType || !/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/.test(contentType)) {
        return error(415, 'UNSUPPORTED_MEDIA');
      }
      // Transport also enforces streaming cap before constructing this Request.
      const raw = await request.arrayBuffer();
      if (raw.byteLength > maxBodyBytes) return error(413, 'REQUEST_TOO_LARGE');
      let value: unknown;
      try {
        value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
      } catch {
        return error(400, 'INVALID_REQUEST');
      }
      if (path === '/api/auth/recovery/request') {
        const parsed = emailBody.safeParse(value);
        if (!parsed.success) return error(400, 'INVALID_REQUEST');
        const result = await config.request.request(parsed.data.email, trustedIp);
        if (result.kind === 'accepted') return respond(202, { data: { accepted: true } });
        if (result.kind === 'limited')
          return error(429, 'RATE_LIMIT', 'Try again later', result.retryAfterSeconds);
        if (result.kind === 'invalid') return error(400, 'INVALID_REQUEST');
        return error(503, 'TEMPORARY_UNAVAILABLE');
      }
      const reset = path === '/api/auth/recovery/confirm';
      const purpose: IdentityTokenPurpose = reset ? 'RESET_PASSWORD' : 'VERIFY_EMAIL';
      const parsedReset = reset ? resetBody.safeParse(value) : null;
      const parsedVerify = reset ? null : verifyBody.safeParse(value);
      if (reset ? !parsedReset?.success : !parsedVerify?.success)
        return error(400, 'INVALID_REQUEST');
      const proof = parsedReset?.success
        ? parsedReset.data.token
        : parsedVerify?.success
          ? parsedVerify.data.token
          : '';
      const decision = await config.limiter.reserveFailure(confirmationPolicy, [trustedIp]);
      if (!decision.allowed)
        return error(429, 'RATE_LIMIT', 'Try again later', decision.retryAfterSeconds);
      const user = await config.gate.resolveCurrentUser(purpose, proof);
      if (!user) return unavailable();
      // No ambient account cookie is used to identify the target.
      const success = parsedReset?.success
        ? await config.bridge.reset(user, proof, parsedReset.data.newPassword)
        : await config.bridge.verify(user, proof);
      if (!success) return unavailable();
      // A failed refund must not misreport a committed password/verification operation.
      try {
        await decision.releaseOnSuccess?.();
      } catch {
        /* fail closed on admission capacity */
      }
      return respond(200, { data: { success: true } });
    } catch {
      return error(503, 'TEMPORARY_UNAVAILABLE');
    }
  };
}
