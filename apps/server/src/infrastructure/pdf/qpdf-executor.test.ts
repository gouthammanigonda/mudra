import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { inspectPdfStructure } from '../../domains/documents/qpdf-structure.js';
import { createQpdfExecutor } from './qpdf-executor.js';

describe.skipIf(process.platform === 'win32')('bounded QPDF child lifecycle', () => {
  let directory: string;
  let binary: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'mudra-qpdf-test-'));
    binary = join(directory, 'synthetic-executable');
    await writeFile(join(directory, 'input.pdf'), 'synthetic input', { mode: 0o600 });
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  async function fixture(body: string) {
    await writeFile(binary, '#!' + process.execPath + '\n' + body + '\n');
    await chmod(binary, 0o700);
  }

  function executor(timeoutMs = 5_000, maxOutputBytes = 1024) {
    return createQpdfExecutor({ binary, privateDirectory: directory, timeoutMs, maxOutputBytes });
  }

  test('runs fixed arguments and preserves the original file without inherited environment', async () => {
    await fixture(
      "const args = process.argv.slice(2); if (process.env.PATH || args.at(-1) !== process.cwd() + '/input.pdf') process.exit(1); if (args.length === 2 && args[0] === '--is-encrypted') process.exit(2); if (args.length === 3 && args[0] === '--suppress-recovery' && args[1] === '--check') process.exit(0); process.exit(1);",
    );
    const result = await inspectPdfStructure(executor(), new AbortController().signal);
    expect(result).toEqual({ kind: 'structure-verified' });
    expect(await readFile(join(directory, 'input.pdf'), 'utf8')).toBe('synthetic input');
  });

  test('returns only diagnostic presence, never raw stderr', async () => {
    await fixture("process.stderr.write('synthetic sensitive diagnostic'); process.exitCode = 3;");
    expect(await executor()('structure', new AbortController().signal)).toEqual({
      kind: 'exit',
      code: 3,
      diagnostic: true,
    });
  });

  test('fails closed when the executable is unavailable', async () => {
    expect(await executor()('structure', new AbortController().signal)).toEqual({
      kind: 'unavailable',
    });
  });

  test('terminates an overlong process and waits for close', async () => {
    await fixture('setInterval(() => {}, 1000);');
    expect(await executor(50)('structure', new AbortController().signal)).toEqual({
      kind: 'unavailable',
    });
  });

  test('terminates when combined diagnostic output exceeds the cap', async () => {
    await fixture("process.stdout.write('x'.repeat(600)); process.stderr.write('x'.repeat(600));");
    expect(await executor(5000, 1000)('structure', new AbortController().signal)).toEqual({
      kind: 'unavailable',
    });
  });

  test('honors cancellation before and during execution', async () => {
    await fixture('setInterval(() => {}, 1000);');
    const controller = new AbortController();
    controller.abort();
    expect(await executor()('structure', controller.signal)).toEqual({ kind: 'unavailable' });
    const active = new AbortController();
    const pending = executor()('structure', active.signal);
    active.abort();
    expect(await pending).toEqual({ kind: 'unavailable' });
  });

  test('rejects invalid configuration before creating a process', () => {
    expect(() => executor(0)).toThrow(RangeError);
    expect(() => executor(100, 0)).toThrow(RangeError);
    expect(() =>
      createQpdfExecutor({
        binary: 'relative',
        privateDirectory: directory,
        timeoutMs: 100,
        maxOutputBytes: 100,
      }),
    ).toThrow(RangeError);
  });
});
