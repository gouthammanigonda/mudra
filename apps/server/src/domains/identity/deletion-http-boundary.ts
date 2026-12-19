import { randomUUID } from 'node:crypto';
import type { createAccountCsrf } from './account-csrf.js';
import {
  accountDeletionRequestSchema,
  deletionConfirmationRequestSchema,
} from './deletion-confirmation.js';
import type { createDeletionService } from './deletion-service.js';
import { accountSessionName } from './google-http-boundary.js';
import { profilePath } from './profile-http-boundary.js';

export const deletionConfirmationPath = '/api/v1/me/deletion/confirmation';

interface Config {
  origin: string;
  csrf: Pick<ReturnType<typeof createAccountCsrf>, 'authorize'>;
  service: ReturnType<typeof createDeletionService>;
}

export function createDeletionHttpBoundary(config: Config) {
  return async (request: Request, ip: string): Promise<Response> => {
    const requestId = randomUUID();
    const headers = new Headers({
      'cache-control': 'private, no-store',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'x-request-id': requestId,
    });
    const fail = (status: number, code: string) =>
      Response.json(
        { error: { code, message: 'Account deletion request could not be completed', requestId } },
        { status, headers },
      );
    const limited = (retry: number) => {
      headers.set('retry-after', String(retry));
      return fail(429, 'RATE_LIMIT');
    };
    try {
      const url = new URL(request.url);
      const issue = url.pathname === deletionConfirmationPath;
      if (!issue && url.pathname !== profilePath) return fail(404, 'RESOURCE_UNAVAILABLE');
      if (request.method !== (issue ? 'POST' : 'DELETE')) {
        headers.set('allow', issue ? 'POST' : 'GET, PATCH, DELETE');
        return fail(405, 'INVALID_METHOD');
      }
      if (url.search || url.hash || request.headers.has('authorization'))
        return fail(400, 'INVALID_REQUEST');
      if (url.origin !== config.origin || request.headers.get('origin') !== config.origin)
        return fail(403, 'INVALID_ORIGIN');
      const contentType = request.headers.get('content-type')?.trim().toLowerCase() ?? '';
      if (!/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/.test(contentType))
        return fail(415, 'UNSUPPORTED_MEDIA');
      const bytes = await request.arrayBuffer();
      if (bytes.byteLength > 8192) return fail(413, 'REQUEST_TOO_LARGE');
      let body: unknown;
      try {
        body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      } catch {
        return fail(400, 'INVALID_REQUEST');
      }
      const confirmation = issue ? deletionConfirmationRequestSchema.safeParse(body) : null;
      const deletion = issue ? null : accountDeletionRequestSchema.safeParse(body);
      if (!(confirmation?.success || deletion?.success)) return fail(400, 'INVALID_REQUEST');
      const authorization = await config.csrf.authorize(request);
      if (authorization.kind === 'unauthenticated') return fail(401, 'AUTHENTICATION_REQUIRED');
      if (authorization.kind === 'origin') return fail(403, 'INVALID_ORIGIN');
      if (authorization.kind !== 'authorized') return fail(403, 'CSRF_INVALID');
      const cookie = request.headers.get('cookie');
      if (!cookie) return fail(401, 'AUTHENTICATION_REQUIRED');
      if (issue) {
        const result = await config.service.issue(authorization.account, ip);
        if (result.kind === 'limited') return limited(result.retryAfterSeconds);
        if (result.kind === 'denied') return fail(403, 'ACCOUNT_ACTION_UNAVAILABLE');
        if (result.kind !== 'accepted') return fail(503, 'TEMPORARY_UNAVAILABLE');
        return Response.json({ data: { status: 'accepted' } }, { status: 202, headers });
      }
      if (!deletion?.success) return fail(400, 'INVALID_REQUEST');
      const result = await config.service.remove(authorization.account, ip, cookie, deletion.data);
      if (result.kind === 'limited') return limited(result.retryAfterSeconds);
      if (result.kind === 'denied') return fail(403, 'ACCOUNT_ACTION_UNAVAILABLE');
      if (result.kind === 'conflict') return fail(409, 'CONFLICT');
      if (result.kind !== 'complete' && result.kind !== 'pending')
        return fail(503, 'TEMPORARY_UNAVAILABLE');
      // Only the account cookie is cleared; independent guest context is untouched.
      headers.append(
        'set-cookie',
        accountSessionName + '=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax',
      );
      return result.kind === 'complete'
        ? new Response(null, { status: 204, headers })
        : Response.json({ data: { status: 'pending' } }, { status: 202, headers });
    } catch {
      return fail(503, 'TEMPORARY_UNAVAILABLE');
    }
  };
}
