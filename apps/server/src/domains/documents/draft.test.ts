import { randomUUID } from 'node:crypto';
import { expect, test } from 'vitest';
import { draftUpdate } from './draft.js';

const recipientId = randomUUID();
const radioGroupId = randomUUID();
const snapshot = {
  expectedRevision: '5',
  title: null,
  message: null,
  resumeStep: 3,
  recipients: [
    {
      id: recipientId,
      name: 'Synthetic signer',
      email: 'signer@example.invalid',
      role: 'SIGNER',
      slot: 1,
    },
  ],
  radioGroups: [{ id: radioGroupId, recipientId, label: null, required: true }],
  fields: [],
};

test('accepts incomplete draft groups and rejects out-of-scope snapshot properties', () => {
  expect(draftUpdate.safeParse(snapshot).success).toBe(true);
  for (const property of ['files', 'confirmFieldRemoval', 'removalIntent']) {
    expect(draftUpdate.safeParse({ ...snapshot, [property]: [] }).success).toBe(false);
  }
  expect(
    draftUpdate.safeParse({ ...snapshot, radioGroups: Array(251).fill(snapshot.radioGroups[0]) })
      .success,
  ).toBe(false);
});

test('rejects invalid field bounds and radio membership payloads', () => {
  const field = {
    id: randomUUID(),
    pageId: randomUUID(),
    recipientId,
    radioGroupId,
    type: 'RADIO',
    label: null,
    required: true,
    properties: {},
    rect: { x: '0.000000', y: '0.000000', width: '1.000000', height: '1.000000' },
  };
  expect(draftUpdate.safeParse({ ...snapshot, fields: [field] }).success).toBe(true);
  expect(
    draftUpdate.safeParse({ ...snapshot, fields: [{ ...field, radioGroupId: null }] }).success,
  ).toBe(false);
  expect(
    draftUpdate.safeParse({
      ...snapshot,
      fields: [{ ...field, rect: { ...field.rect, height: '0.000000' } }],
    }).success,
  ).toBe(false);
  expect(draftUpdate.safeParse({ ...snapshot, fields: Array(501).fill(field) }).success).toBe(
    false,
  );
});
