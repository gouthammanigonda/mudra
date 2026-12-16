import { describe, expect, test, vi } from 'vitest';
import {
  inspectPdfStructure,
  qpdfInspectionArgs,
  type QpdfExecutor,
  type QpdfProcessResult,
} from './qpdf-structure.js';

function exited(code: number, diagnostic = false): QpdfProcessResult {
  return { kind: 'exit', code, diagnostic };
}

function run(...results: QpdfProcessResult[]) {
  const execute = vi.fn<QpdfExecutor>();
  for (const result of results) execute.mockResolvedValueOnce(result);
  return execute;
}

describe('PDF-VAL-01 structural gate', () => {
  const signal = new AbortController().signal;

  test('uses fixed inspection flags without enabling recovery or writing output', () => {
    expect(qpdfInspectionArgs('encryption')).toEqual(['--is-encrypted']);
    expect(qpdfInspectionArgs('structure')).toEqual(['--suppress-recovery', '--check']);
  });

  test('requires clean encryption and structure observations', async () => {
    const execute = run(exited(2), exited(0));
    expect(await inspectPdfStructure(execute, signal)).toEqual({ kind: 'structure-verified' });
    expect(execute.mock.calls).toEqual([
      ['encryption', signal],
      ['structure', signal],
    ]);
  });

  test('rejects encryption even if a password is not required', async () => {
    const execute = run(exited(0));
    expect(await inspectPdfStructure(execute, signal)).toEqual({ kind: 'encrypted' });
    expect(execute).toHaveBeenCalledTimes(1);
  });

  test('fails closed for structure warnings and errors without assuming corruption', async () => {
    expect(await inspectPdfStructure(run(exited(2), exited(3, true)), signal)).toEqual({
      kind: 'structure-rejected',
      reason: 'warning',
    });
    expect(await inspectPdfStructure(run(exited(2), exited(2, true)), signal)).toEqual({
      kind: 'structure-rejected',
      reason: 'error',
    });
  });

  test('rejects unexpected statuses and contradictory diagnostics', async () => {
    for (const value of [exited(1), exited(2, true), exited(0, true)]) {
      const execute = run(value);
      expect(await inspectPdfStructure(execute, signal)).toEqual({ kind: 'unavailable' });
      expect(execute).toHaveBeenCalledTimes(1);
    }
    for (const value of [exited(0, true), exited(137), { kind: 'unavailable' } as const]) {
      expect(await inspectPdfStructure(run(exited(2), value), signal)).toEqual({
        kind: 'unavailable',
      });
    }
  });

  test('does not expose executor exceptions', async () => {
    const execute = vi.fn<QpdfExecutor>().mockRejectedValue(new Error('private diagnostic'));
    expect(await inspectPdfStructure(execute, signal)).toEqual({ kind: 'unavailable' });
  });

  test('does not start or continue a cancelled inspection', async () => {
    const controller = new AbortController();
    controller.abort();
    const execute = run(exited(2), exited(0));
    expect(await inspectPdfStructure(execute, controller.signal)).toEqual({ kind: 'unavailable' });
    expect(execute).not.toHaveBeenCalled();
    const during = new AbortController();
    const aborting = vi.fn<QpdfExecutor>().mockImplementation(async () => {
      during.abort();
      return exited(2);
    });
    expect(await inspectPdfStructure(aborting, during.signal)).toEqual({ kind: 'unavailable' });
    expect(aborting).toHaveBeenCalledTimes(1);
  });
});
