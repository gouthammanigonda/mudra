import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  newObjectIdentity,
  type PrivateObjectStorage,
} from '../../domains/documents/private-object.js';
import { stageAndInspectUpload } from './upload-staging.js';

const bytes = Buffer.from('%PDF-1.7\nsynthetic staging only\n%%EOF\n');
const receipt = {
  byteLength: bytes.length,
  sha256: createHash('sha256').update(bytes).digest('hex'),
};

describe.skipIf(process.platform === 'win32')('private upload staging and readback', () => {
  let scratchRoot: string;
  const identity = newObjectIdentity('ORIGINAL');

  beforeEach(async () => {
    scratchRoot = await mkdtemp(join(tmpdir(), 'mudra-stage-test-'));
  });
  afterEach(async () => {
    await rm(scratchRoot, { recursive: true, force: true });
  });

  function fixture() {
    const events: string[] = [];
    let stored = Buffer.alloc(0);
    const storage = {
      createOnce: vi.fn<PrivateObjectStorage['createOnce']>(async (_identity, input, expected) => {
        events.push('put');
        const chunks: Buffer[] = [];
        for await (const chunk of input) chunks.push(chunk);
        stored = Buffer.concat(chunks);
        expect(expected).toEqual(receipt);
        return { kind: 'created' };
      }),
      open: vi.fn<PrivateObjectStorage['open']>(async () => {
        events.push('get');
        return Readable.from([stored]);
      }),
    };
    const record = vi.fn(async (value: typeof receipt) => {
      events.push('record');
      expect(value).toEqual(receipt);
    });
    const inspect = vi.fn(async (directory: string) => {
      events.push('inspect');
      expect(await readFile(join(directory, 'input.pdf'))).toEqual(bytes);
      return 'synthetic-observation';
    });
    const options = {
      identity,
      scratchRoot,
      maxBytes: bytes.length,
      timeoutMs: 5_000,
      signal: new AbortController().signal,
    };
    const run = (input = bytes) =>
      stageAndInspectUpload(Readable.from([input]), storage, options, record, inspect);
    return { storage, record, inspect, events, options, run };
  }

  test('records receipt before PUT and independently inspects exact stored bytes', async () => {
    const f = fixture();
    expect(await f.run()).toEqual({
      kind: 'inspected',
      receipt,
      inspection: 'synthetic-observation',
    });
    expect(f.events).toEqual(['record', 'put', 'get', 'inspect']);
    expect(await readdir(scratchRoot)).toEqual([]);
  });

  test('rejects invalid or oversized input before recording or writing', async () => {
    for (const input of [Buffer.from('invalid'), Buffer.concat([bytes, Buffer.from('x')])]) {
      const f = fixture();
      expect(await f.run(input)).toMatchObject({ kind: 'ingress-rejected' });
      expect(f.record).not.toHaveBeenCalled();
      expect(f.storage.createOnce).not.toHaveBeenCalled();
      expect(await readdir(scratchRoot)).toEqual([]);
    }
  });

  test('does not write if authoritative receipt recording fails', async () => {
    const f = fixture();
    f.record.mockRejectedValueOnce(new Error('synthetic transaction rejection'));
    expect(await f.run()).toEqual({ kind: 'unavailable' });
    expect(f.storage.createOnce).not.toHaveBeenCalled();
    expect(await readdir(scratchRoot)).toEqual([]);
  });

  test('does not retry or accept a collision or ambiguous write', async () => {
    for (const kind of ['exists', 'uncertain'] as const) {
      const f = fixture();
      f.storage.createOnce.mockResolvedValueOnce({ kind });
      expect(await f.run()).toEqual({ kind: 'reconciliation-required', reason: kind });
      expect(f.storage.createOnce).toHaveBeenCalledTimes(1);
      expect(f.storage.open).not.toHaveBeenCalled();
      expect(f.inspect).not.toHaveBeenCalled();
      expect(await readdir(scratchRoot)).toEqual([]);
    }
  });

  test('does not inspect corrupt or truncated stored bytes', async () => {
    for (const altered of [
      Buffer.concat([bytes.subarray(0, -1), Buffer.from('x')]),
      bytes.subarray(0, -1),
    ]) {
      const f = fixture();
      f.storage.open.mockResolvedValueOnce(Readable.from([altered]));
      expect(await f.run()).toEqual({ kind: 'reconciliation-required', reason: 'readback' });
      expect(f.inspect).not.toHaveBeenCalled();
      expect(await readdir(scratchRoot)).toEqual([]);
    }
  });

  test('honors cancellation between recording and external write', async () => {
    const f = fixture();
    const controller = new AbortController();
    f.record.mockImplementationOnce(async () => controller.abort());
    expect(
      await stageAndInspectUpload(
        Readable.from([bytes]),
        f.storage,
        { ...f.options, signal: controller.signal },
        f.record,
        f.inspect,
      ),
    ).toEqual({ kind: 'unavailable' });
    expect(f.storage.createOnce).not.toHaveBeenCalled();
    expect(await readdir(scratchRoot)).toEqual([]);
  });
});
