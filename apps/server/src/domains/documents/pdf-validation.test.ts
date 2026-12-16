import { describe, expect, test, vi } from 'vitest';
import { validatePdfInspection, type PdfValidationPorts } from './pdf-validation.js';

function fixture() {
  const native = {
    media: [0, 0, 300, 400] as const,
    crop: [10, 20, 280, 390] as const,
    rotation: 90,
    userUnit: 1,
  };
  const rendered = { visible: native.crop, rotation: 90, userUnit: 1 };
  const executeStructure = vi.fn<PdfValidationPorts['executeStructure']>(async (operation) => ({
    kind: 'exit',
    code: operation === 'encryption' ? 2 : 0,
    diagnostic: false,
  }));
  const inspectContent = vi.fn<PdfValidationPorts['inspectContent']>().mockResolvedValue('clear');
  const observeGeometry = vi
    .fn<PdfValidationPorts['observeGeometry']>()
    .mockResolvedValue({ kind: 'observed', native: [native], rendered: [rendered] });
  return { executeStructure, inspectContent, observeGeometry, native };
}

describe('WP-0403 internal PDF validation composition', () => {
  test('requires all three gates in order and passes through the authoritative page cap', async () => {
    const ports = fixture();
    const signal = new AbortController().signal;
    expect(await validatePdfInspection(ports, 5, signal)).toEqual({
      kind: 'inspection-verified',
      pageCount: 1,
      pages: [ports.native],
    });
    expect(ports.executeStructure.mock.calls).toEqual([
      ['encryption', signal],
      ['structure', signal],
    ]);
    expect(ports.inspectContent).toHaveBeenCalledExactlyOnceWith(signal);
    expect(ports.observeGeometry).toHaveBeenCalledExactlyOnceWith(5, signal);
    expect(ports.executeStructure.mock.invocationCallOrder[1]).toBeLessThan(
      ports.inspectContent.mock.invocationCallOrder[0]!,
    );
    expect(ports.inspectContent.mock.invocationCallOrder[0]).toBeLessThan(
      ports.observeGeometry.mock.invocationCallOrder[0]!,
    );
  });

  test('retains immutable agreed native geometry for persistence', async () => {
    const ports = fixture();
    const result = await validatePdfInspection(ports, 5, new AbortController().signal);
    if (result.kind !== 'inspection-verified') throw new Error('Expected verified inspection');
    expect(result.pages[0]).not.toBe(ports.native);
    expect(Object.isFrozen(result.pages)).toBe(true);
    expect(Object.isFrozen(result.pages[0]?.media)).toBe(true);
    expect(Object.isFrozen(result.pages[0]?.crop)).toBe(true);
  });

  test('encryption prevents any content or geometry inspection', async () => {
    const ports = fixture();
    ports.executeStructure.mockResolvedValueOnce({ kind: 'exit', code: 0, diagnostic: false });
    expect(await validatePdfInspection(ports, 5, new AbortController().signal)).toEqual({
      kind: 'rejected',
      reason: 'ENCRYPTED',
    });
    expect(ports.inspectContent).not.toHaveBeenCalled();
    expect(ports.observeGeometry).not.toHaveBeenCalled();
  });

  test('rejects structure warnings but does not misclassify ambiguous exit 2 as invalid PDF', async () => {
    for (const code of [2, 3]) {
      const ports = fixture();
      ports.executeStructure
        .mockResolvedValueOnce({ kind: 'exit', code: 2, diagnostic: false })
        .mockResolvedValueOnce({ kind: 'exit', code, diagnostic: true });
      expect(await validatePdfInspection(ports, 5, new AbortController().signal)).toEqual(
        code === 3 ? { kind: 'rejected', reason: 'STRUCTURE_WARNING' } : { kind: 'unavailable' },
      );
      expect(ports.inspectContent).not.toHaveBeenCalled();
      expect(ports.observeGeometry).not.toHaveBeenCalled();
    }
  });

  test('unsafe or unavailable content cannot advance to geometry', async () => {
    for (const content of ['unsafe', 'unavailable'] as const) {
      const ports = fixture();
      ports.inspectContent.mockResolvedValueOnce(content);
      expect(await validatePdfInspection(ports, 5, new AbortController().signal)).toEqual(
        content === 'unsafe'
          ? { kind: 'rejected', reason: 'UNSAFE_CONTENT' }
          : { kind: 'unavailable' },
      );
      expect(ports.observeGeometry).not.toHaveBeenCalled();
    }
  });

  test('requires actual matching geometry rather than accepting a partial observation', async () => {
    const ports = fixture();
    ports.observeGeometry.mockResolvedValueOnce({ kind: 'observed', native: [], rendered: [] });
    expect(await validatePdfInspection(ports, 5, new AbortController().signal)).toEqual({
      kind: 'rejected',
      reason: 'PAGE_COUNT',
    });
    ports.observeGeometry.mockResolvedValueOnce({ kind: 'unavailable' });
    expect(await validatePdfInspection(ports, 5, new AbortController().signal)).toEqual({
      kind: 'unavailable',
    });
  });

  test('invalid policy and cancellation prevent successful inspection', async () => {
    const ports = fixture();
    const controller = new AbortController();
    expect(await validatePdfInspection(ports, 0, controller.signal)).toEqual({
      kind: 'unavailable',
    });
    expect(ports.executeStructure).not.toHaveBeenCalled();
    ports.inspectContent.mockImplementationOnce(async () => {
      controller.abort();
      return 'clear';
    });
    expect(await validatePdfInspection(ports, 5, controller.signal)).toEqual({
      kind: 'unavailable',
    });
    expect(ports.observeGeometry).not.toHaveBeenCalled();
  });

  test('cancellation during geometry and unexpected exceptions cannot expose diagnostics', async () => {
    const controller = new AbortController();
    const ports = fixture();
    ports.observeGeometry.mockImplementationOnce(async () => {
      controller.abort();
      return { kind: 'observed', native: [], rendered: [] };
    });
    expect(await validatePdfInspection(ports, 5, controller.signal)).toEqual({
      kind: 'unavailable',
    });
    ports.inspectContent.mockRejectedValueOnce(new Error('private diagnostic'));
    expect(await validatePdfInspection(ports, 5, new AbortController().signal)).toEqual({
      kind: 'unavailable',
    });
  });
});
