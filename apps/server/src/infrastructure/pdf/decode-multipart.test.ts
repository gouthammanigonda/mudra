import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough, Readable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';
import { createExpensiveOperationAdmission } from '../resources/expensive-operation-admission.js';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createMultipartDecoder } from './decode-multipart.js';

const boundary = 'mudra-synthetic-boundary';
const pdf = '%PDF-synthetic';
const file = (bytes = pdf, filename = 'test.pdf', mime = 'application/pdf') =>
  'Content-Disposition: form-data; name="file"; filename="' +
  filename +
  '"\r\nContent-Type: ' +
  mime +
  '\r\n\r\n' +
  bytes;
const field = (name: string, value: string) =>
  'Content-Disposition: form-data; name="' + name + '"\r\n\r\n' + value;
function body(parts: string[]) {
  return (
    parts.map((part) => '--' + boundary + '\r\n' + part + '\r\n').join('') +
    '--' +
    boundary +
    '--\r\n'
  );
}
function request(text: string, contentType = 'multipart/form-data; boundary=' + boundary) {
  const bytes = Buffer.from(text);
  return Object.assign(
    Readable.from(
      Array.from({ length: Math.ceil(bytes.length / 7) }, (_, i) =>
        bytes.subarray(i * 7, i * 7 + 7),
      ),
    ),
    { headers: { 'content-type': contentType, 'content-length': String(bytes.length) } },
  );
}

describe('real multipart parser, synthetic transport only', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mudra-multipart-test-'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });
  const decode = (text: string, contentType?: string) =>
    createMultipartDecoder({ scratchRoot: root, maxFileBytes: 64, maxBodyBytes: 4096 })(
      request(text, contentType),
      new AbortController().signal,
    );

  test.each([
    [file(), field('allowDuplicate', 'true'), field('expectedRevision', '1')],
    [field('expectedRevision', '1'), field('allowDuplicate', 'true'), file()],
  ])('handles chunk-split delimiters and file in any order', async (...parts) => {
    const result = await decode(body(parts));
    if (result.kind !== 'decoded') throw new Error('Multipart fixture rejected: ' + result.kind);
    try {
      expect(result.metadata).toEqual({
        filename: 'test.pdf',
        byteLength: Buffer.byteLength(pdf),
        allowDuplicate: true,
        expectedRevision: '1',
      });
      const chunks: Buffer[] = [];
      for await (const chunk of result.source) chunks.push(Buffer.from(chunk));
      expect(Buffer.concat(chunks).toString()).toBe(pdf);
    } finally {
      await result.dispose();
    }
    expect(await readdir(root)).toEqual([]);
  });

  test('accepts exact file limit and rejects one byte over', async () => {
    const exact = await decode(body([file('x'.repeat(64))]));
    if (exact.kind !== 'decoded') throw new Error('Exact limit rejected');
    expect(exact.metadata.byteLength).toBe(64);
    expect(exact.metadata.allowDuplicate).toBe(false);
    await exact.dispose();
    expect((await decode(body([file('x'.repeat(65))]))).kind).toBe('too-large');
    expect(await readdir(root)).toEqual([]);
  });

  test.each([
    [field('allowDuplicate', 'true'), field('allowDuplicate', 'false'), file()],
    [field('unknown', '1'), file()],
    [field('allowDuplicate', '1'), file()],
    [field('expectedRevision', '01'), file()],
    [file(), file()],
    [field('expectedRevision', '1')],
    [file(pdf, '../test.pdf')],
  ])('rejects invalid multipart parts and removes scratch', async (...parts) => {
    expect((await decode(body(parts))).kind).toBe('invalid');
    expect(await readdir(root)).toEqual([]);
  });

  test('rejects unsupported media, oversized boundary and incomplete body', async () => {
    expect((await decode(body([file(pdf, 'test.pdf', 'text/plain')]))).kind).toBe('unsupported');
    expect(
      (await decode(body([file()]), 'multipart/form-data; boundary=' + 'a'.repeat(71))).kind,
    ).toBe('invalid');
    expect((await decode('--' + boundary + '\r\n' + file())).kind).not.toBe('decoded');
    expect(await readdir(root)).toEqual([]);
  });

  test('aborts an active partial file and releases shared admission only after scratch cleanup', async () => {
    const controller = new AbortController();
    const acquire = await createExpensiveOperationAdmission(root);
    const release = await acquire(controller.signal);
    expect(release).not.toBeNull();
    const stream = Object.assign(new PassThrough(), {
      headers: { 'content-type': 'multipart/form-data; boundary=' + boundary },
    });
    const pending = createMultipartDecoder({
      scratchRoot: root,
      maxFileBytes: 64,
      maxBodyBytes: 4096,
    })(stream, controller.signal);
    stream.write('--' + boundary + '\r\n' + file());
    let spooled = false;
    try {
      for (let i = 0; i < 100; i++) {
        const directory = (await readdir(root)).find((name) => name.startsWith('mudra-multipart-'));
        if (directory && (await readdir(join(root, directory))).includes('payload.pdf')) {
          spooled = true;
          break;
        }
        await delay(10);
      }
      expect(spooled).toBe(true);
      expect(await acquire(new AbortController().signal)).toBeNull();
    } finally {
      controller.abort();
    }
    expect((await pending).kind).toBe('unavailable');
    expect(await readdir(root)).toEqual(['.expensive-operation-held']);
    expect(release?.()).toBe(true);
    expect(await readdir(root)).toEqual([]);
    const next = await acquire(new AbortController().signal);
    expect(next?.()).toBe(true);
  });

  test('total byte budget and cancellation', async () => {
    expect((await decode('x'.repeat(4097))).kind).toBe('too-large');
    const controller = new AbortController();
    controller.abort();
    const result = await createMultipartDecoder({
      scratchRoot: root,
      maxFileBytes: 64,
      maxBodyBytes: 4096,
    })(request(body([file()])), controller.signal);
    expect(result.kind).toBe('unavailable');
    expect(await readdir(root)).toEqual([]);
  });
});
