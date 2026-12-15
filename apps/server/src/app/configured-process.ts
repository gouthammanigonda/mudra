import type { Server } from 'node:http';

interface Options {
  server?: Server;
  stopAndDrain: (timeoutMs: number) => Promise<boolean>;
  closePools: () => Promise<void>;
}

// One process deadline covers listener closure, admitted work and pool cleanup.
// False means the caller must terminate unsuccessfully, not assume work was cancelled.
export async function stopConfiguredProcess(options: Options, timeoutMs: number): Promise<boolean> {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000)
    throw new Error('Invalid process shutdown budget');
  const deadline = performance.now() + timeoutMs;
  let expired = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const remaining = () => Math.max(0, Math.floor(deadline - performance.now()));
  try {
    const work = async () => {
      const closed = options.server
        ? new Promise<boolean>((resolve) => {
            options.server?.close((error) => resolve(!error));
          })
        : Promise.resolve(true);
      const drained = await options.stopAndDrain(remaining());
      if (!drained || expired || !(await closed) || expired || remaining() === 0)
        return false;
      // No new connections or admitted work remain. The caller owns each pool exactly once.
      await options.closePools();
      return !expired && remaining() > 0;
    };
    const result = await Promise.race([
      work().catch(() => false),
      new Promise<false>((resolve) => {
        timer = setTimeout(() => {
          expired = true;
          resolve(false);
        }, remaining());
      }),
    ]);
    if (!result) {
      expired = true;
      options.server?.closeAllConnections();
    }
    return result;
  } finally {
    clearTimeout(timer);
  }
}
