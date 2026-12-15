import { expect, test } from 'vitest';
import {
  initializeSigningValues,
  signingEntries,
  entryState,
  emptyMatchingMarkIds,
  applyConfirmedMark,
  assessSigningReview,
} from './localSigning';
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

test('bulk mark application is atomic and scoped to empty same-kind fields of the signer', () => {
  const mark = {
    method: 'type',
    kind: 'signature',
    text: 'New mark',
    style: 'Allura',
    ink: 'blue',
  } as const;
  const original = JSON.stringify({ ...mark, text: 'Original' });
  const bulkDraft = {
    ...draft,
    recipients: [
      ...draft.recipients,
      { id: 'other', name: 'Other', email: 'other@example.invalid', role: 'signer' as const },
    ],
    fields: [
      ...draft.fields,
      { ...base, id: 'empty-a', type: 'Signature' as const },
      { ...base, id: 'empty-b', type: 'Signature' as const },
      { ...base, id: 'invalid', type: 'Signature' as const },
      { ...base, id: 'initials', type: 'Initials' as const },
      { ...base, id: 'other-sign', type: 'Signature' as const, recipientId: 'other' },
      { ...base, id: 'outside', type: 'Signature' as const, pageId: 'outside:1' },
    ],
  };
  const values = {
    sign: original,
    invalid: 'invalid-existing',
    'empty-a': '',
    'empty-b': '',
    initials: '',
    'other-sign': '',
    outside: '',
  };
  const ids = emptyMatchingMarkIds(bulkDraft, 'owner', 'signature', values);
  expect(ids).toEqual(['empty-a', 'empty-b']);
  const result = applyConfirmedMark(bulkDraft, 'owner', 'signature', values, mark, ids);
  expect(result).toEqual({
    ...values,
    'empty-a': JSON.stringify(mark),
    'empty-b': JSON.stringify(mark),
  });
  expect(values['empty-a']).toBe('');
  expect(
    applyConfirmedMark(
      bulkDraft,
      'owner',
      'signature',
      { ...values, 'empty-a': original },
      mark,
      ids,
    ),
  ).toBeNull();
  expect(
    applyConfirmedMark(bulkDraft, 'owner', 'signature', values, mark, ['empty-a', 'other-sign']),
  ).toBeNull();
  expect(applyConfirmedMark(bulkDraft, 'owner', 'initials', values, mark, ['initials'])).toBeNull();
  expect(emptyMatchingMarkIds(bulkDraft, 'missing', 'signature', values)).toEqual([]);
});

test('review requires every required value and rejects invalid optional values at 100 percent progress', () => {
  const reviewDraft = {
    ...draft,
    fields: [
      ...draft.fields,
      { ...base, id: 'optional-email', type: 'Email' as const, required: false },
      { ...base, id: 'optional-text', type: 'Text' as const, required: false },
      { ...base, id: 'check', type: 'Checkbox' as const },
    ],
  };
  const sign = JSON.stringify({
    method: 'type',
    kind: 'signature',
    text: 'Alex',
    style: 'Allura',
    ink: 'black',
  });
  const values = {
    ...initializeSigningValues(reviewDraft, 'owner', '2026-12-15'),
    sign,
    a: 'true',
    check: 'true',
  };
  const good = assessSigningReview(reviewDraft, 'owner', values);
  expect(good.ready).toBe(true);
  expect(good.requiredCount).toBe(5);
  expect(good.completedCount).toBe(5);
  const invalid = assessSigningReview(reviewDraft, 'owner', {
    ...values,
    'optional-email': 'not-email',
    'optional-text': 'a'.repeat(501),
  });
  expect(invalid.completedCount).toBe(5);
  expect(invalid.ready).toBe(false);
  expect(invalid.issues).toEqual(
    expect.arrayContaining([
      { id: 'optional-email', message: 'Invalid value' },
      { id: 'optional-text', message: 'Invalid value' },
    ]),
  );
  expect(assessSigningReview(reviewDraft, 'owner', { ...values, check: '' }).ready).toBe(false);
  expect(assessSigningReview(reviewDraft, 'owner', { ...values, b: 'true' }).ready).toBe(false);
  expect(assessSigningReview(reviewDraft, 'owner', { ...values, date: '2026-02-30' }).ready).toBe(
    false,
  );
  expect(
    assessSigningReview(reviewDraft, 'owner', { ...values, foreign: 'foreign-value' }).scopeValid,
  ).toBe(false);
  expect(assessSigningReview(reviewDraft, 'missing', {}).ready).toBe(false);
  expect(
    assessSigningReview(
      { ...reviewDraft, fields: reviewDraft.fields.filter((field) => field.id !== 'sign') },
      'owner',
      {},
    ).scopeValid,
  ).toBe(false);
});
