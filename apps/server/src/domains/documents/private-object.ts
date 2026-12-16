import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';

export type ObjectKind = 'ORIGINAL' | 'MARK' | 'FINAL';
const prefixes = { ORIGINAL: 'original', MARK: 'mark', FINAL: 'final' } as const;
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export type ObjectIdentity = Readonly<{ id: string; kind: ObjectKind; key: string }>;

export function objectIdentity(kind: ObjectKind, id: string): ObjectIdentity {
  if (!Object.hasOwn(prefixes, kind) || !uuidV4.test(id)) {
    throw new RangeError('Invalid private object identity');
  }
  return Object.freeze({ id, kind, key: 'v1/' + prefixes[kind] + '/' + id });
}

export function newObjectIdentity(kind: ObjectKind): ObjectIdentity {
  return objectIdentity(kind, randomUUID());
}

// Reconstruct from trusted database metadata, never from an arbitrary browser key.
export function verifyObjectIdentity(identity: ObjectIdentity): ObjectIdentity {
  const expected = objectIdentity(identity.kind, identity.id);
  if (expected.key !== identity.key) throw new RangeError('Invalid private object key');
  return expected;
}

export type PrivateObjectReceipt = Readonly<{
  byteLength: number;
  sha256: string;
}>;

export function verifyObjectReceipt(
  receipt: PrivateObjectReceipt,
  maxBytes: number,
): PrivateObjectReceipt {
  if (
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1 ||
    !Number.isSafeInteger(receipt.byteLength) ||
    receipt.byteLength < 1 ||
    receipt.byteLength > maxBytes ||
    !/^[0-9a-f]{64}$/.test(receipt.sha256)
  ) {
    throw new RangeError('Invalid private object receipt');
  }
  return Object.freeze({ byteLength: receipt.byteLength, sha256: receipt.sha256 });
}

export type PrivateObjectWriteResult =
  | Readonly<{ kind: 'created' }>
  | Readonly<{ kind: 'exists' }>
  | Readonly<{ kind: 'uncertain' }>;

// Storage transport only. The caller establishes authority and a durable STAGED
// record before I/O, verifies stored bytes separately, and reconciles uncertainty.
export interface PrivateObjectStorage {
  createOnce(
    identity: ObjectIdentity,
    source: Readable,
    receipt: PrivateObjectReceipt,
    signal: AbortSignal,
  ): Promise<PrivateObjectWriteResult>;
  open(identity: ObjectIdentity, signal: AbortSignal): Promise<Readable>;
}
