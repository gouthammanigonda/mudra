import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFNumber } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { inspectObjectSignals } from './pdf-object-signals.mjs';
import { createQpdfExecutor } from './dist/infrastructure/pdf/qpdf-executor.js';
import { validatePdfInspection } from './dist/domains/documents/pdf-validation.js';

// Controlled fixture runner only. The parent supplies hashes of two generated
// synthetic PDFs, not a hash derived from arbitrary request input. No general
// safe-PDF verdict from absence of object signals; no public startup integration.
const [binary, expectedHash, pageLimit] = process.argv.slice(2);
const maxPages = Number(pageLimit);
const input = '/fixture/input.pdf';
const unavailable = { kind: 'unavailable' };
async function inspect() {
  if (process.getuid() !== 1000 || process.getgid() !== 1000 ||
      !binary?.startsWith('/probe/qpdf/') ||
      !/^[a-f0-9]{64}$/.test(expectedHash ?? '') ||
      !Number.isSafeInteger(maxPages) || maxPages < 1 || maxPages > 50 ||
      (await stat(input)).size > 4096) return unavailable;
  const bytes = await readFile(input);
  if (createHash('sha256').update(bytes).digest('hex') !== expectedHash) return unavailable;
  const status = await readFile('/proc/self/status', 'utf8');
  if (!/^CapEff:\s+0+$/m.test(status) || !/^NoNewPrivs:\s+1$/m.test(status)) return unavailable;
  const signal = AbortSignal.timeout(20000);
  const corners = (box) => [box.x, box.y, box.x + box.width, box.y + box.height];
  const unit = PDFName.of('UserUnit');
  let nativeDocument;
  return validatePdfInspection({
    executeStructure: createQpdfExecutor({
      binary, privateDirectory: '/fixture', timeoutMs: 5000, maxOutputBytes: 65536,
    }),
    async inspectContent() {
      nativeDocument = await PDFDocument.load(new Uint8Array(bytes), { throwOnInvalidObject: true });
      const result = inspectObjectSignals(nativeDocument, 1000);
      // Only the independently precomputed, exact generated fixture is eligible.
      return result.signals.length ? 'unsafe' : 'clear';
    },
    async observeGeometry(limit) {
      const pages = nativeDocument.getPages();
      if (pages.length > limit) return { kind: 'unavailable' };
      const native = pages.map((page) => {
        const value = page.node.lookup(unit);
        if (value !== undefined && !(value instanceof PDFNumber)) throw new Error('Unsupported unit');
        return {
          media: corners(page.getMediaBox()), crop: corners(page.getCropBox()),
          rotation: page.getRotation().angle, userUnit: value === undefined ? 1 : value.asNumber(),
        };
      });
      const task = getDocument({
        data: new Uint8Array(bytes), isEvalSupported: false,
        stopAtErrors: true, useSystemFonts: false,
      });
      try {
        const pdf = await task.promise;
        if (pdf.numPages > limit) return { kind: 'unavailable' };
        const rendered = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          rendered.push({ visible: [...page.view], rotation: page.rotate, userUnit: page.userUnit });
          page.cleanup();
        }
        return { kind: 'observed', native, rendered };
      } finally {
        await task.destroy();
      }
    },
  }, maxPages, signal);
}
let result = unavailable;
try { result = await inspect(); } catch { /* no diagnostics in protocol */ }
console.log('MUDRA_INSPECTION_RESULT:' + JSON.stringify(result));
