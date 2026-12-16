import { containsRect } from '@mudra/pdf-geometry';
import type { RuntimeLimits } from '../../../api/configuration';
import type { FieldType } from '../../../shared/pdf/PdfPatterns';

import { samplePageGeometry, type PageGeometry } from '../../../shared/pdf/pageGeometry';
export type LocalFile = {
  id: string;
  name: string;
  bytes: number;
  pages: number;
  geometry?: readonly PageGeometry[];
};
export type LocalRecipient = {
  id: string;
  name: string;
  email: string;
  role: 'signer' | 'viewer';
  owner?: boolean;
};

// Native absolute PDF rectangle; sample fixtures use a separate explicit synthetic page frame.
export type LocalField = {
  id: string;
  pageId: string;
  type: FieldType;
  recipientId: string;
  label: string;
  required: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  radioGroup: string;
  placeholder: string;
};

export type LocalDraft = {
  files: LocalFile[];
  recipients: LocalRecipient[];
  fields: LocalField[];
  title: string;
  message: string;
};

export function emptyDraft(): LocalDraft {
  return { files: [], recipients: [], fields: [], title: '', message: '' };
}

export function totals(files: readonly LocalFile[]) {
  return files.reduce(
    (sum, file) => ({
      bytes: sum.bytes + file.bytes,
      pages: sum.pages + file.pages,
    }),
    { bytes: 0, pages: 0 },
  );
}

export function checkFiles(files: readonly LocalFile[], limits: RuntimeLimits | null): string {
  if (!limits) return 'Configuration unavailable.';
  if (!files.length) return 'Add at least one inspected PDF.';
  if (files.some((file) => !Number.isSafeInteger(file.pages) || file.pages < 1)) {
    return 'Each PDF must have a verified page count.';
  }
  if (files.some((file) => !Number.isSafeInteger(file.bytes) || file.bytes < 1)) {
    return 'Each PDF must have a valid byte count.';
  }
  const sum = totals(files);
  if (files.length > limits.maxPdfFilesPerRequest) return 'PDF file count limit exceeded.';
  if (sum.bytes > limits.maxPdfBytesPerRequest) return 'Combined PDF byte limit exceeded.';
  if (sum.pages > limits.maxPdfPagesPerRequest) return 'Combined PDF page limit exceeded.';
  return '';
}

export function fileSelectionError(
  existing: readonly LocalFile[],
  selected: readonly Pick<File, 'name' | 'size'>[],
  limits: RuntimeLimits | null,
): string {
  if (!limits) return 'Configuration unavailable.';
  if (existing.length + selected.length > limits.maxPdfFilesPerRequest) {
    return 'PDF file count limit exceeded.';
  }
  const bytes = selected.reduce((sum, file) => sum + file.size, totals(existing).bytes);
  if (bytes > limits.maxPdfBytesPerRequest) return 'Combined PDF byte limit exceeded.';
  if (selected.some((file) => file.size < 1 || !/\.pdf$/i.test(file.name))) {
    return 'Choose nonempty PDF files.';
  }
  return '';
}

export function normalizedEmail(email: string) {
  return email.trim().toLowerCase();
}

export function recipientIssues(
  recipients: readonly LocalRecipient[],
  limits: RuntimeLimits | null,
) {
  const issues: string[] = [];
  if (!limits) issues.push('Configuration unavailable.');
  else if (recipients.length > limits.maxRecipientsPerRequest) {
    issues.push('Recipient limit exceeded.');
  }
  if (!recipients.some((recipient) => recipient.role === 'signer')) {
    issues.push('Add at least one signer.');
  }
  const seen = new Set<string>();
  for (const recipient of recipients) {
    const email = normalizedEmail(recipient.email);
    if (!recipient.name.trim()) issues.push('Every recipient needs a name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) issues.push('Enter a valid email.');
    if (seen.has(email)) issues.push('Recipient emails must be unique.');
    seen.add(email);
  }
  return [...new Set(issues)];
}

export function pageIds(files: readonly LocalFile[]) {
  return files.flatMap((file) =>
    Array.from({ length: file.pages }, (_, index) => file.id + ':' + (index + 1)),
  );
}

export function geometryForPage(files: readonly LocalFile[], id: string): PageGeometry | undefined {
  const separator = id.lastIndexOf(':');
  const file = files.find((row) => row.id === id.slice(0, separator));
  const number = Number(id.slice(separator + 1));
  if (!file || !Number.isInteger(number) || number < 1 || number > file.pages) return undefined;
  return file.geometry ? file.geometry[number - 1] : samplePageGeometry;
}

export function fieldIssues(draft: LocalDraft): string[] {
  const pages = new Set(pageIds(draft.files));
  const signers = draft.recipients.filter((recipient) => recipient.role === 'signer');
  const issues: string[] = [];
  const groups = new Map<string, LocalField[]>();
  for (const field of draft.fields) {
    if (!pages.has(field.pageId) || !signers.some((row) => row.id === field.recipientId)) {
      issues.push('Assign every field to an eligible signer and existing page.');
    }
    const geometry = geometryForPage(draft.files, field.pageId);
    try {
      if (!geometry || !containsRect(geometry.bounds, field))
        issues.push('A field is outside its PDF page.');
    } catch {
      issues.push('A field has invalid geometry.');
    }
    if (field.type === 'Radio') {
      const group = field.radioGroup.trim();
      if (!group) issues.push('Every radio field needs a group.');
      else groups.set(group, [...(groups.get(group) ?? []), field]);
    }
  }
  for (const group of groups.values()) {
    if (group.length < 2 || new Set(group.map((field) => field.recipientId)).size !== 1) {
      issues.push('Radio groups need at least two options for one signer.');
    }
  }
  for (const signer of signers) {
    if (
      !draft.fields.some(
        (field) =>
          field.recipientId === signer.id &&
          field.required &&
          (field.type === 'Signature' || field.type === 'Initials'),
      )
    ) {
      issues.push('Required signature or initials missing for ' + signer.name.trim() + '.');
    }
  }
  return [...new Set(issues)];
}

export function hasOverlap(fields: readonly LocalField[]) {
  return fields.some((a, i) =>
    fields
      .slice(i + 1)
      .some(
        (b) =>
          a.pageId === b.pageId &&
          a.x < b.x + b.width &&
          b.x < a.x + a.width &&
          a.y < b.y + b.height &&
          b.y < a.y + a.height,
      ),
  );
}

export function isSelfOnly(recipients: readonly LocalRecipient[]) {
  return recipients.length === 1 && recipients[0]?.owner === true;
}

export function sendIssues(draft: LocalDraft, limits: RuntimeLimits | null) {
  const issues = [checkFiles(draft.files, limits), ...recipientIssues(draft.recipients, limits)];
  issues.push(...fieldIssues(draft));
  if (!draft.title.trim() || draft.title.trim().length > 120) {
    issues.push('Title must contain 1–120 characters.');
  }
  if (draft.message.length > 1000) issues.push('Message must not exceed 1000 characters.');
  return issues.filter(Boolean);
}

export type FieldHistory = { past: LocalField[][]; present: LocalField[]; future: LocalField[][] };

export function startHistory(fields: LocalField[]): FieldHistory {
  return { past: [], present: fields, future: [] };
}

export function commitFields(history: FieldHistory, fields: LocalField[]): FieldHistory {
  return {
    past: [...history.past, history.present].slice(-50),
    present: fields,
    future: [],
  };
}

export function undoFields(history: FieldHistory): FieldHistory {
  const previous = history.past.at(-1);
  if (!previous) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redoFields(history: FieldHistory): FieldHistory {
  const next = history.future[0];
  if (!next) return history;
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
  };
}
