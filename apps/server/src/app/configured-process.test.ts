import { once } from 'node:events';
import { createServer } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import { stopConfiguredProcess } from './configured-process.js';

describe('configured process ownership', () => {
  it('closes the listener before drain and pools only after a successful drain', async () => {
    const server = createServer((_req, res) => res.end('ok')).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const closePools = vi.fn(async () => {});
    const stopAndDrain = vi.fn(async () => {
      expect(server.listening).toBe(false);
      expect(closePools).not.toHaveBeenCalled();
      return true;
    });
    try {
      expect(await stopConfiguredProcess({ server, stopAndDrain, closePools }, 1000)).toBe(true);
      expect(stopAndDrain).toHaveBeenCalledOnce();
      expect(closePools).toHaveBeenCalledOnce();
    } finally {
      server.closeAllConnections();
      if (server.listening) server.close();
    }
  });

  it('does not close pools when admitted work cannot drain', async () => {
    const closePools = vi.fn(async () => {});
    expect(await stopConfiguredProcess({ stopAndDrain: async () => false, closePools }, 100)).toBe(
      false,
    );
    expect(closePools).not.toHaveBeenCalled();
  });

  it('does not close pools after the deadline even if a delayed drain eventually succeeds', async () => {
    let complete!: (result: boolean) => void;
    const drain = new Promise<boolean>((resolve) => {
      complete = resolve;
    });
    const closePools = vi.fn(async () => {});
    expect(await stopConfiguredProcess({ stopAndDrain: () => drain, closePools }, 10)).toBe(false);
    complete(true);
    await drain;
    await Promise.resolve();
    expect(closePools).not.toHaveBeenCalled();
  });

  it('reports failed pool cleanup and supports a signal before listener startup', async () => {
    const stopAndDrain = vi.fn(async () => true);
    const closePools = vi.fn(async () => {
      throw new Error('Synthetic close failure');
    });
    expect(await stopConfiguredProcess({ stopAndDrain, closePools }, 100)).toBe(false);
    expect(closePools).toHaveBeenCalledOnce();
    expect(await stopConfiguredProcess({ stopAndDrain, closePools: async () => {} }, 100)).toBe(
      true,
    );
  });
});
