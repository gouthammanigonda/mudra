import { describe, expect, it } from 'vitest';
import { createReadLifecycle } from './runtime-config-prototype.js';

// Keep the deferred fixture compatible with the repository's existing TypeScript target.
function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

describe('configuration read lifecycle', () => {
  it('refuses new work while draining admitted handlers and outstanding database reads', async () => {
    const handler = deferred<string>();
    const database = deferred<void>();
    const lifecycle = createReadLifecycle(() => database.promise);
    const admitted = lifecycle.run(() => handler.promise);
    expect(await lifecycle.stopAndDrain(0)).toBe(false);
    await expect(lifecycle.run(async () => 'new request')).rejects.toThrow('stopping');

    handler.resolve('completed');
    expect(await admitted).toBe('completed');
    expect(await lifecycle.stopAndDrain(0)).toBe(false);
    database.resolve();
    expect(await lifecycle.stopAndDrain(100)).toBe(true);
    await expect(lifecycle.run(async () => 'late request')).rejects.toThrow('stopping');
  });

  it('does not stop admission when given an invalid shutdown budget', async () => {
    const lifecycle = createReadLifecycle(async () => {});
    await expect(lifecycle.stopAndDrain(-1)).rejects.toThrow('Invalid shutdown budget');
    expect(await lifecycle.run(async () => 1)).toBe(1);
    expect(await lifecycle.stopAndDrain(100)).toBe(true);
  });
});
