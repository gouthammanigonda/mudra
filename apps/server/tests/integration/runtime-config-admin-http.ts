import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { createRuntimeConfigAdminRouter } from '../../src/domains/runtime-config/admin-router.js';
import { seedLimits } from '../../src/domains/runtime-config/limits.js';

interface Account {
  cookie: string;
  proof: string;
}

interface Options {
  origin: string;
  owner: Account;
  ordinary: Account;
  password: string;
  handle: (request: Request, peer: string) => Promise<Response>;
}

const update = '/api/v1/admin/config/limits';
const history = '/api/v1/admin/config/history';

// Synthetic loopback only. Mount the real adapter and real authorization boundary together.
export async function verifyAdminHttp(options: Options) {
  const app = express();
  app.use(
    [update, history],
    createRuntimeConfigAdminRouter(options.origin, options.handle, 'trusted-loopback'),
  );
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = 'http://127.0.0.1:' + address.port;
    const send = (path: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      headers.set('x-mudra-ingress-peer', '192.0.2.15');
      return fetch(base + path, { ...init, headers });
    };
    async function checked(response: Response, status: number) {
      assert.equal(response.status, status);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
      assert.deepEqual(response.headers.getSetCookie(), []);
      return response.json();
    }
    async function denied(response: Response, status: number, code: string) {
      const result = await checked(response, status);
      assert.equal(result.error.code, code);
      assert.equal(result.error.requestId, response.headers.get('x-request-id'));
      return result.error;
    }
    const patch = (
      account: Account,
      revision: string,
      proof = account.proof,
      password = options.password,
    ) =>
      send(update, {
        method: 'PATCH',
        headers: {
          origin: options.origin,
          cookie: account.cookie,
          'content-type': 'application/json',
          'x-mudra-csrf': proof,
        },
        body: JSON.stringify({
          expectedRevision: revision,
          currentPassword: password,
          changes: { maxPdfFilesPerRequest: 10 },
        }),
      });

    await denied(await send(history), 401, 'AUTHENTICATION_REQUIRED');
    await denied(
      await send(history, { headers: { cookie: options.ordinary.cookie } }),
      404,
      'RESOURCE_UNAVAILABLE',
    );
    const before = await checked(
      await send(history, { headers: { cookie: options.owner.cookie } }),
      200,
    );
    assert.deepEqual(
      before.data.map((row: { revision: string }) => row.revision),
      ['1'],
    );
    await denied(
      await send(history + '?beforeRevision=1&beforeRevision=2', {
        headers: { cookie: options.owner.cookie },
      }),
      400,
      'INVALID_REQUEST',
    );
    await denied(await patch(options.ordinary, '1'), 404, 'RESOURCE_UNAVAILABLE');
    await denied(await patch(options.owner, '1', options.ordinary.proof), 403, 'CSRF_INVALID');
    await denied(
      await patch(options.owner, '1', options.owner.proof, 'Synthetic-invalid-password'),
      401,
      'INVALID_CREDENTIALS',
    );
    assert.deepEqual(await checked(await patch(options.owner, '1'), 200), {
      data: { revision: '1', limits: seedLimits },
    });
    const stale = await denied(await patch(options.owner, '2'), 409, 'REVISION_CONFLICT');
    assert.equal(stale.currentRevision, '1');
    const after = await checked(
      await send(history, { headers: { cookie: options.owner.cookie } }),
      200,
    );
    assert.deepEqual(after, before);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}
