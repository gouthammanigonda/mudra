import { once } from 'node:events';
import { expect, test } from 'vitest';
import { createApp } from './createApp.js';

async function withApp(check: () => Promise<void>, run: (base: string) => Promise<void>) {
  const server = createApp(check).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing test address');
    await run(`http://127.0.0.1:${address.port}/api/v1`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

test('healthy infrastructure returns minimal responses', async () => {
  await withApp(
    async () => {},
    async (base) => {
      for (const path of ['/health/live', '/health/ready']) {
        const response = await fetch(base + path);
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ status: 'OK' });
        expect(response.headers.get('cache-control')).toBe('no-store');
        expect(response.headers.get('referrer-policy')).toBe('no-referrer');
        expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      }
      const missing = await fetch(base + '/documents');
      expect(missing.status).toBe(404);
      expect(missing.headers.get('referrer-policy')).toBe('no-referrer');
      expect(missing.headers.get('x-content-type-options')).toBe('nosniff');
      expect(missing.headers.get('x-request-id')).toBeTruthy();
    },
  );
});

test('database failure is concealed and readiness fails closed', async () => {
  await withApp(
    async () => {
      throw new Error('synthetic private detail');
    },
    async (base) => {
      const response = await fetch(base + '/health/ready');
      expect(response.status).toBe(503);
      const body = await response.json();
      expect(body.error.code).toBe('TEMPORARY_UNAVAILABLE');
      expect(body.error.requestId).toBe(response.headers.get('x-request-id'));
      expect(JSON.stringify(body)).not.toContain('synthetic private detail');
    },
  );
});
