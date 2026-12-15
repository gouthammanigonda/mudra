import { expect, test } from 'vitest';
import type { RuntimeLimits } from '../../../api/configuration';
import {
  checkFiles,
  commitFields,
  emptyDraft,
  fieldIssues,
  fileSelectionError,
  recipientIssues,
  redoFields,
  startHistory,
  undoFields,
  type LocalField,
} from './localDraft';

const limits: RuntimeLimits = {
  maxPdfBytesPerRequest: 25_000_000,
  maxPdfFilesPerRequest: 10,
  maxPdfPagesPerRequest: 50,
  maxRecipientsPerRequest: 10,
  maxUploadedMarkBytes: 2_000_000,
};

test('uses injected inclusive byte, file and page limits; missing limits fail closed', () => {
  const file = { id: 'a', name: 'a.pdf', bytes: 25_000_000, pages: 50 };
  expect(checkFiles([file], limits)).toBe('');
  expect(checkFiles([{ ...file, bytes: file.bytes + 1 }], limits)).toContain('byte limit');
  expect(checkFiles([{ ...file, pages: 51 }], limits)).toContain('page limit');
  expect(checkFiles([file], { ...limits, maxPdfFilesPerRequest: 0 })).toContain('file count');
  expect(checkFiles([file], null)).toContain('unavailable');
  expect(fileSelectionError([file], [{ name: 'b.pdf', size: 1 }], limits)).toContain(
    'byte limit',
  );
});

test('counts the owner and detects case-insensitive duplicate recipients', () => {
  const owner = { id: '1', name: 'Owner', email: 'a@example.invalid', role: 'signer' } as const;
  const duplicate = { ...owner, id: '2', email: ' A@example.invalid ' };
  const issues = recipientIssues([owner, duplicate], { ...limits, maxRecipientsPerRequest: 1 });
  expect(issues).toContain('Recipient limit exceeded.');
  expect(issues).toContain('Recipient emails must be unique.');
});

test('field history is bounded, undoable and resets redo on edit', () => {
  const field: LocalField = {
    id: 'f',
    pageId: 'a:1',
    type: 'Signature',
    recipientId: '1',
    label: '',
    required: true,
    x: 10,
    y: 10,
    width: 30,
    height: 12,
    radioGroup: '',
    placeholder: '',
  };
  let history = startHistory([]);
  for (let i = 0; i < 55; i++) history = commitFields(history, [{ ...field, label: String(i) }]);
  expect(history.past).toHaveLength(50);
  const undone = undoFields(history);
  expect(undone.present[0]?.label).toBe('53');
  expect(redoFields(undone).present[0]?.label).toBe('54');
  expect(commitFields(undone, []).future).toHaveLength(0);
  const draft = emptyDraft();
  draft.recipients = [{ id: '1', name: 'Alex', email: 'a@example.invalid', role: 'signer' }];
  expect(fieldIssues(draft)).toContain('Required signature or initials missing for Alex.');
});
