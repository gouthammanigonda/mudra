import { createHash } from 'node:crypto';
import { Readable, Writable } from 'node:stream';
import { describe, expect, test } from 'vitest';
import { stagePdfBytes } from './pdf-ingress.js';

const sample = Buffer.from('%PDF-1.7\nsynthetic bytes only\n%%EOF\n');
const options = { maxBytes: sample.length, timeoutMs: 1_000 };

function stagingSink() {
  const chunks: Buffer[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      chunks.push(Buffer.from(chunk));
      callback();
    },
  });
  return { stream, bytes: () => Buffer.concat(chunks) };
}

describe('private PDF byte ingress (STOR-03 / MICRO-02)', () => {
  test('preserves bytes and hashes across a fragmented signature at the exact cap', async () => {
    const sink = stagingSink();
    const source = Readable.from([
      sample.subarray(0, 2),
      sample.subarray(2, 4),
      sample.subarray(4),
    ]);
    const result = await stagePdfBytes(source, sink.stream, options);
    expect(sink.bytes()).toEqual(sample);
    expect(result).toEqual({
      byteLength: sample.length,
      sha256: createHash('sha256').update(sample).digest('hex'),
    });
  });

  test('rejects one byte over the reservation without forwarding the excess chunk', async () => {
    const sink = stagingSink();
    const source = Readable.from([sample, Buffer.from('x')]);
    await expect(stagePdfBytes(source, sink.stream, options)).rejects.toMatchObject({
      code: 'BYTE_LIMIT',
    });
    expect(sink.bytes().length).toBeLessThanOrEqual(sample.length);
  });

  test('rejects empty, truncated and spoofed signatures', async () => {
    for (const bytes of [Buffer.alloc(0), Buffer.from('%PD'), Buffer.from('NOT-PDF')]) {
      const sink = stagingSink();
      await expect(
        stagePdfBytes(Readable.from([bytes]), sink.stream, options),
      ).rejects.toMatchObject({ code: 'INVALID_SIGNATURE' });
    }
  });

  test('rejects a text-decoded source', async () => {
    const sink = stagingSink();
    const source = Readable.from([sample.toString('utf8')]);
    await expect(stagePdfBytes(source, sink.stream, options)).rejects.toMatchObject({
      code: 'INVALID_BYTES',
    });
  });

  test('propagates staging failures instead of returning a success receipt', async () => {
    const destination = new Writable({
      write(_chunk, _encoding, callback) {
        callback(new Error('synthetic storage failure'));
      },
    });
    await expect(stagePdfBytes(Readable.from([sample]), destination, options)).rejects.toThrow(
      'synthetic storage failure',
    );
  });

  test('cancels a stalled stream at its deadline', async () => {
    const source = new Readable({ read() {} });
    const sink = stagingSink();
    await expect(
      stagePdfBytes(source, sink.stream, { ...options, timeoutMs: 25 }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(source.destroyed).toBe(true);
    expect(sink.stream.destroyed).toBe(true);
  });

  test('honors caller cancellation', async () => {
    const controller = new AbortController();
    const source = new Readable({ read() {} });
    const sink = stagingSink();
    const result = stagePdfBytes(source, sink.stream, { ...options, signal: controller.signal });
    controller.abort();
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(source.destroyed).toBe(true);
  });

  test('rejects invalid bounds before streaming', async () => {
    const sink = stagingSink();
    await expect(
      stagePdfBytes(Readable.from([sample]), sink.stream, { ...options, maxBytes: 0 }),
    ).rejects.toBeInstanceOf(RangeError);
    await expect(
      stagePdfBytes(Readable.from([sample]), sink.stream, { ...options, timeoutMs: Infinity }),
    ).rejects.toBeInstanceOf(RangeError);
    expect(sink.bytes()).toHaveLength(0);
  });
});
