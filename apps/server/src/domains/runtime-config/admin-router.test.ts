import express from 'express';
import { once } from 'node:events';
import { request as httpRequest, type Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRuntimeConfigAdminRouter } from './admin-router.js';

const origin = 'https://mudra.example.invalid';
const update = '/api/v1/admin/config/limits';
const history = '/api/v1/admin/config/history';
const patchHeaders = { origin, 'content-type': 'application/json' };
const handle = vi.fn(async (request: Request, peer: string) =>
  Response.json({
    method: request.method,
    target: request.url,
    body: request.body ? await request.text() : null,
    peer,
  }),
);

describe('controlled configuration admin transport', () => {
  let server: Server;
  let base: string;

  beforeEach(async () => {
    handle.mockClear();
    const app = express();
    app.use([update, history], createRuntimeConfigAdminRouter(origin, handle, 'trusted-loopback'));
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing test listener');
    base = 'http://127.0.0.1:' + address.port;
  });

  afterEach(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  function send(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set('x-mudra-ingress-peer', '192.0.2.1');
    return fetch(base + path, { ...init, headers });
  }

  async function assertRejected(response: Response, status: number, code: string) {
    expect(response.status).toBe(status);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.getSetCookie()).toEqual([]);
    expect((await response.json()).error).toMatchObject({
      code,
      requestId: response.headers.get('x-request-id'),
    });
    expect(handle).not.toHaveBeenCalled();
  }

  it('preserves the exact approved target and bounded body for the boundary', async () => {
    const response = await send(update, {
      method: 'PATCH',
      headers: patchHeaders,
      body: '{"synthetic":true}',
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      method: 'PATCH',
      target: origin + update,
      body: '{"synthetic":true}',
      peer: '192.0.2.1',
    });
    const page = await send(history + '?beforeRevision=25');
    expect(await page.json()).toMatchObject({
      method: 'GET',
      target: origin + history + '?beforeRevision=25',
      body: null,
    });
  });

  it('rejects wrong method, foreign origin, unsupported media and oversized bodies before dispatch', async () => {
    await assertRejected(await send(update), 405, 'INVALID_METHOD');
    await assertRejected(
      await send(update, {
        method: 'PATCH',
        headers: { ...patchHeaders, origin: 'https://foreign.example.invalid' },
        body: '{}',
      }),
      403,
      'INVALID_ORIGIN',
    );
    await assertRejected(
      await send(update, {
        method: 'PATCH',
        headers: { ...patchHeaders, 'content-type': 'text/plain' },
        body: '{}',
      }),
      415,
      'UNSUPPORTED_MEDIA',
    );
    await assertRejected(
      await send(update, {
        method: 'PATCH',
        headers: patchHeaders,
        body: 'x'.repeat(4097),
      }),
      413,
      'REQUEST_TOO_LARGE',
    );
    await assertRejected(await fetch(base + history), 403, 'INVALID_ORIGIN');
  });

  it('rejects an oversized chunked stream without dispatching it', async () => {
    const result = await new Promise<{ status: number | undefined; body: string }>(
      (resolve, reject) => {
        const req = httpRequest(
          base + update,
          {
            method: 'PATCH',
            headers: {
              ...patchHeaders,
              'x-mudra-ingress-peer': '192.0.2.1',
              'transfer-encoding': 'chunked',
            },
          },
          (res) => {
            let body = '';
            res.setEncoding('utf8');
            res.on('data', (chunk: string) => {
              body += chunk;
            });
            res.once('end', () => resolve({ status: res.statusCode, body }));
            res.once('error', reject);
          },
        );
        req.once('error', reject);
        req.write('a'.repeat(3000));
        req.end('b'.repeat(1097));
      },
    );
    expect(result.status).toBe(413);
    expect(JSON.parse(result.body).error.code).toBe('REQUEST_TOO_LARGE');
    expect(handle).not.toHaveBeenCalled();
  });

  it('rejects an incomplete body within the transport deadline', async () => {
    const result = await new Promise<{ status: number | undefined; body: string }>(
      (resolve, reject) => {
        const req = httpRequest(
          base + update,
          {
            method: 'PATCH',
            headers: {
              ...patchHeaders,
              'x-mudra-ingress-peer': '192.0.2.1',
              'transfer-encoding': 'chunked',
            },
          },
          (res) => {
            let body = '';
            res.setEncoding('utf8');
            res.on('data', (chunk: string) => {
              body += chunk;
            });
            res.once('end', () => {
              resolve({ status: res.statusCode, body });
              req.destroy();
            });
            res.once('error', reject);
          },
        );
        req.once('error', reject);
        req.setTimeout(4500, () => req.destroy(new Error('Transport deadline was not enforced')));
        req.write('{');
      },
    );
    expect(result.status).toBe(400);
    expect(JSON.parse(result.body).error.code).toBe('INVALID_REQUEST');
    expect(handle).not.toHaveBeenCalled();
  });

  it('rejects duplicate raw credential headers before dispatch', async () => {
    const result = await new Promise<number | undefined>((resolve, reject) => {
      const req = httpRequest(
        base + history,
        {
          headers: [
            'Host',
            new URL(base).host,
            'X-Mudra-Ingress-Peer',
            '192.0.2.1',
            'Cookie',
            'a=1',
            'Cookie',
            'a=2',
          ],
        },
        (res) => {
          res.resume();
          res.once('end', () => resolve(res.statusCode));
          res.once('error', reject);
        },
      );
      req.once('error', reject);
      req.end();
    });
    expect(result).toBe(400);
    expect(handle).not.toHaveBeenCalled();
  });
});
