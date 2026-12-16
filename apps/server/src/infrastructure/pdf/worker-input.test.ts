import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { withVerifiedPdfInput } from './worker-input.js';

const bytes = Buffer.from('%PDF-1.7\nsynthetic staging fixture\n%%EOF\n');
const expected = {
  byteLength: bytes.length,
  sha256: createHash('sha256').update(bytes).digest('hex'),
};

describe.skipIf(process.platform === 'win32')('private worker input lifecycle', () => {
  let scratchRoot: string;

  beforeEach(async () => {
    scratchRoot = await mkdtemp(join(tmpdir(), 'mudra-pdf-input-test-'));
  });

  afterEach(async () => {
    await rm(scratchRoot, { recursive: true, force: true });
  });

  function options(signal = new AbortController().signal, timeoutMs = 5_000) {
    return { scratchRoot, maxBytes: bytes.length, timeoutMs, signal };
  }

  test('streams verified bytes to an exclusive private file and cleans up after inspection', async () => {
    const result = await withVerifiedPdfInput(
      Readable.from([bytes.subarray(0, 3), bytes.subarray(3)]),
      expected,
      options(),
      async (directory) => {
        const path = join(directory, 'input.pdf');
        expect((await stat(directory)).mode & 0o777).toBe(0o700);
        expect((await stat(path)).mode & 0o777).toBe(0o400);
        expect(await readFile(path)).toEqual(bytes);
        return 'inspected';
      },
    );
    expect(result).toBe('inspected');
    expect(await readdir(scratchRoot)).toEqual([]);
  });

  test('does not call inspection on a checksum mismatch', async () => {
    const inspect = vi.fn(async () => 'unexpected');
    await expect(
      withVerifiedPdfInput(
        Readable.from([bytes]),
        { ...expected, sha256: '0'.repeat(64) },
        options(),
        inspect,
      ),
    ).rejects.toMatchObject({ code: 'INTEGRITY_MISMATCH' });
    expect(inspect).not.toHaveBeenCalled();
    expect(await readdir(scratchRoot)).toEqual([]);
  });

  test('rejects truncated and oversized stored streams before inspection', async () => {
    const inspect = vi.fn(async () => 'unexpected');
    for (const input of [bytes.subarray(0, -1), Buffer.concat([bytes, Buffer.from('x')])]) {
      await expect(
        withVerifiedPdfInput(Readable.from([input]), expected, options(), inspect),
      ).rejects.toMatchObject({ name: 'PdfWorkerInputError' });
    }
    expect(inspect).not.toHaveBeenCalled();
    expect(await readdir(scratchRoot)).toEqual([]);
  });

  test('cleans up on internal inspection failure without exposing its message', async () => {
    await expect(
      withVerifiedPdfInput(Readable.from([bytes]), expected, options(), async () => {
        throw new Error('private synthetic diagnostic');
      }),
    ).rejects.toMatchObject({ code: 'INPUT_UNAVAILABLE', message: 'INPUT_UNAVAILABLE' });
    expect(await readdir(scratchRoot)).toEqual([]);
  });

  test('cancels stalled source and removes partial scratch', async () => {
    const source = new Readable({ read() {} });
    const inspect = vi.fn(async () => 'unexpected');
    await expect(
      withVerifiedPdfInput(source, expected, options(new AbortController().signal, 25), inspect),
    ).rejects.toMatchObject({ code: 'INPUT_UNAVAILABLE' });
    expect(source.destroyed).toBe(true);
    expect(inspect).not.toHaveBeenCalled();
    expect(await readdir(scratchRoot)).toEqual([]);
  });

  test('rejects cancelled or invalid requests before creating scratch', async () => {
    const controller = new AbortController();
    controller.abort();
    const inspect = vi.fn(async () => 'unexpected');
    await expect(
      withVerifiedPdfInput(Readable.from([bytes]), expected, options(controller.signal), inspect),
    ).rejects.toMatchObject({ code: 'INPUT_UNAVAILABLE' });
    await expect(
      withVerifiedPdfInput(
        Readable.from([bytes]),
        { ...expected, byteLength: bytes.length + 1 },
        options(),
        inspect,
      ),
    ).rejects.toMatchObject({ code: 'INPUT_UNAVAILABLE' });
    expect(inspect).not.toHaveBeenCalled();
    expect(await readdir(scratchRoot)).toEqual([]);
  });

  test('does not return success if inspection is cancelled during the callback', async () => {
    const controller = new AbortController();
    await expect(
      withVerifiedPdfInput(
        Readable.from([bytes]),
        expected,
        options(controller.signal),
        async () => {
          controller.abort();
          return 'unexpected';
        },
      ),
    ).rejects.toMatchObject({ code: 'INPUT_UNAVAILABLE' });
    expect(await readdir(scratchRoot)).toEqual([]);
  });

  test('concurrent synthetic attempts use separate directories and preserve inputs', async () => {
    const directories = new Set<string>();
    await Promise.all(
      [1, 2].map(() =>
        withVerifiedPdfInput(Readable.from([bytes]), expected, options(), async (directory) => {
          directories.add(directory);
          expect(await readFile(join(directory, 'input.pdf'))).toEqual(bytes);
        }),
      ),
    );
    expect(directories.size).toBe(2);
    expect(await readdir(scratchRoot)).toEqual([]);
  });
});
