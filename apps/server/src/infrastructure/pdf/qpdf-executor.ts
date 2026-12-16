import { spawn } from 'node:child_process';
import { isAbsolute, join } from 'node:path';
import {
  qpdfInspectionArgs,
  type QpdfExecutor,
  type QpdfProcessResult,
} from '../../domains/documents/qpdf-structure.js';

type ExecutorOptions = Readonly<{
  binary: string;
  privateDirectory: string;
  timeoutMs: number;
  maxOutputBytes: number;
}>;

const unavailable = (): QpdfProcessResult => ({ kind: 'unavailable' });

// Run only inside the separately provisioned isolated worker. The caller owns
// the verified binary, private immutable input.pdf, resource admission and sandbox.
export function createQpdfExecutor(options: ExecutorOptions): QpdfExecutor {
  const { binary, privateDirectory, timeoutMs, maxOutputBytes } = options;
  if (
    !isAbsolute(binary) ||
    !isAbsolute(privateDirectory) ||
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 2_147_483_647 ||
    !Number.isSafeInteger(maxOutputBytes) ||
    maxOutputBytes < 1
  ) {
    throw new RangeError('Invalid PDF executor settings');
  }

  return (operation, signal) => {
    if (signal.aborted) return Promise.resolve(unavailable());

    return new Promise<QpdfProcessResult>((resolve) => {
      const child = spawn(
        binary,
        [...qpdfInspectionArgs(operation), join(privateDirectory, 'input.pdf')],
        {
          cwd: privateDirectory,
          env: { LANG: 'C', LC_ALL: 'C', HOME: privateDirectory },
          shell: false,
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );

      let failed = false;
      let diagnostic = false;
      let observedBytes = 0;

      function stop() {
        failed = true;
        child.kill('SIGKILL');
      }

      function observe(chunk: Buffer, stderr: boolean) {
        if (failed) return;
        if (stderr && chunk.length > 0) diagnostic = true;
        if (chunk.length > maxOutputBytes - observedBytes) {
          stop();
          return;
        }
        observedBytes += chunk.length;
      }

      const timer = setTimeout(stop, timeoutMs);
      signal.addEventListener('abort', stop, { once: true });
      child.stdout.on('data', (chunk: Buffer) => observe(chunk, false));
      child.stderr.on('data', (chunk: Buffer) => observe(chunk, true));
      child.on('error', () => {
        failed = true;
      });
      child.once('close', (code, terminationSignal) => {
        clearTimeout(timer);
        signal.removeEventListener('abort', stop);
        // Never return raw output, a signal exit, or a timed-out result as success.
        if (failed || signal.aborted || terminationSignal || code === null) {
          resolve(unavailable());
        } else {
          resolve({ kind: 'exit', code, diagnostic });
        }
      });

      if (signal.aborted) stop();
    });
  };
}
