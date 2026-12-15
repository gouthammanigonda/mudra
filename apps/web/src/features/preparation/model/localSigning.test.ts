import { expect, test } from 'vitest';
import { initializeSigningValues, signingEntries, entryState } from './localSigning';
import { emptyDraft, type LocalField } from './localDraft';

const base: LocalField = {
  id: 'name',
  pageId: 'pdf:1',
  type: 'Name',
  label: 'Name',
  recipientId: 'owner',
  required: true,
  x: 10,
  y: 50,
  width: 20,
  height: 10,
  radioGroup: '',
  placeholder: '',
};
const draft = {
  ...emptyDraft(),
  files: [{ id: 'pdf', name: 'test.pdf', pages: 1, bytes: 100 }],
  recipients: [
    {
      id: 'owner',
      name: 'Alex',
      email: 'alex@example.invalid',
      role: 'signer' as const,
      owner: true,
    },
  ],
  fields: [
    base,
    { ...base, id: 'date', type: 'Date' as const, y: 70 },
    { ...base, id: 'a', type: 'Radio' as const, radioGroup: 'Choice', y: 30 },
    { ...base, id: 'b', type: 'Radio' as const, radioGroup: 'Choice', y: 20 },
    { ...base, id: 'sign', type: 'Signature' as const, y: 10 },
  ],
};
test('signing prefills once and groups radio progress', () => {
  const values = initializeSigningValues(draft, 'owner', '2026-12-15');
  expect(values.name).toBe('Alex');
  expect(values.date).toBe('2026-12-15');
  const entries = signingEntries(draft, 'owner');
  expect(entries.map((entry) => entry.field.id)).toEqual(['date', 'name', 'a', 'sign']);
  const radio = entries.find((entry) => entry.options.length)!;
  expect(entryState(radio, values)).toBe('empty');
  expect(entryState(radio, { ...values, a: 'true' })).toBe('complete');
  expect(entryState(radio, { ...values, a: 'true', b: 'true' })).toBe('invalid');
  expect(
    entryState(entries.find((entry) => entry.field.id === 'sign')!, {
      ...values,
      sign: 'placeholder',
    }),
  ).toBe('invalid');
});

test('only an explicitly represented typed mark completes its own field kind', () => {
  const entry = signingEntries(draft, 'owner').find((row) => row.field.id === 'sign')!;
  const mark = { method: 'type', kind: 'signature', text: 'Alex', style: 'Allura', ink: 'blue' };
  expect(entryState(entry, { sign: JSON.stringify(mark) })).toBe('complete');
  for (const invalid of [
    { ...mark, kind: 'initials' },
    { ...mark, text: '   ' },
    { ...mark, style: 'Unknown' },
    { ...mark, ink: 'red' },
    { ...mark, method: 'upload' },
  ]) {
    expect(entryState(entry, { sign: JSON.stringify(invalid) })).toBe('invalid');
  }
});

test('malformed draw payloads never satisfy required marks', () => {
  const entry = signingEntries(draft, 'owner').find((row) => row.field.id === 'sign')!;
  for (const image of [
    'https://example.invalid/mark.png',
    'data:image/svg+xml;base64,AAAA',
    'data:image/png;base64,AAAA',
  ]) {
    expect(
      entryState(entry, {
        sign: JSON.stringify({ method: 'draw', kind: 'signature', ink: 'black', image }),
      }),
    ).toBe('invalid');
  }
});
