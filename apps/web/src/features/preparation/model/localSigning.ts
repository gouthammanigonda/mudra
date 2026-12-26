import { isDateOnly } from '../../../shared/ui/fields/dateOnly';
import { toViewPercent } from '../../../shared/pdf/pageGeometry';
import { readLocalMark, type LocalMark, type MarkKind } from './localTypedMark';
import { geometryForPage, pageIds, type LocalDraft, type LocalField } from './localDraft';

export type LocalSigningValues = Record<string, string>;
export type SigningEntry = {
  field: LocalField;
  options: LocalField[];
  required: boolean;
  label: string;
};

export function orderedSigningFields(draft: LocalDraft, recipientId: string) {
  const pages = pageIds(draft.files);
  return draft.fields
    .filter((field) => field.recipientId === recipientId)
    .sort((a, b) => {
      const first = geometryForPage(draft.files, a.pageId);
      const second = geometryForPage(draft.files, b.pageId);
      const ar = first ? toViewPercent(a, first) : a;
      const br = second ? toViewPercent(b, second) : b;
      return (
        pages.indexOf(a.pageId) - pages.indexOf(b.pageId) ||
        ar.y - br.y ||
        ar.x - br.x ||
        a.id.localeCompare(b.id)
      );
    });
}

/** Radio options are one signing requirement, not one requirement per checkbox. */
export function signingEntries(draft: LocalDraft, recipientId: string): SigningEntry[] {
  const fields = orderedSigningFields(draft, recipientId);
  const seen = new Set<string>();
  return fields.flatMap((field): SigningEntry[] => {
    if (field.type !== 'Radio')
      return [
        { field, options: [], required: field.required, label: field.label.trim() || field.type },
      ];
    if (seen.has(field.radioGroup)) return [];
    seen.add(field.radioGroup);
    const options = fields.filter(
      (row) => row.type === 'Radio' && row.radioGroup === field.radioGroup,
    );
    return [
      { field, options, required: options.some((row) => row.required), label: field.radioGroup },
    ];
  });
}

export function initializeSigningValues(
  draft: LocalDraft,
  recipientId: string,
  localDate: string,
): LocalSigningValues {
  const recipient = draft.recipients.find((row) => row.id === recipientId);
  if (!recipient || !isDateOnly(localDate)) return {};
  return Object.fromEntries(
    orderedSigningFields(draft, recipientId).map((field) => [
      field.id,
      field.type === 'Name'
        ? recipient.name
        : field.type === 'Email'
          ? recipient.email
          : field.type === 'Date'
            ? localDate
            : '',
    ]),
  );
}

export function localCalendarDate(now = new Date()) {
  return [
    String(now.getFullYear()).padStart(4, '0'),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

export function entryValue(entry: SigningEntry, values: LocalSigningValues) {
  if (entry.options.length)
    return entry.options.find((option) => values[option.id] === 'true')?.id ?? '';
  return values[entry.field.id] ?? '';
}

export function entryState(
  entry: SigningEntry,
  values: LocalSigningValues,
): 'complete' | 'empty' | 'invalid' {
  const value = entryValue(entry, values);
  const { field, options } = entry;
  if (options.length) {
    if (options.some((option) => !['', 'true'].includes(values[option.id] ?? ''))) return 'invalid';
    const count = options.filter((option) => values[option.id] === 'true').length;
    return count > 1 ? 'invalid' : count === 1 ? 'complete' : 'empty';
  }
  if (!value.trim()) return 'empty';
  switch (field.type) {
    case 'Signature':
    case 'Initials':
      return readLocalMark(value, field.type === 'Signature' ? 'signature' : 'initials')
        ? 'complete'
        : 'invalid';
    case 'Name':
      return Array.from(value).length <= 120 ? 'complete' : 'invalid';
    case 'Email':
      return Array.from(value).length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
        ? 'complete'
        : 'invalid';
    case 'Date':
      return isDateOnly(value) ? 'complete' : 'invalid';
    case 'Text':
      return Array.from(value).length <= 500 ? 'complete' : 'invalid';
    case 'Checkbox':
      return value === 'true' ? 'complete' : 'invalid';
    default:
      return 'invalid';
  }
}

/** Only truly empty fields assigned to this signer in this draft are eligible. */
export function emptyMatchingMarkIds(
  draft: LocalDraft,
  recipientId: string,
  kind: MarkKind,
  values: LocalSigningValues,
): string[] {
  if (!draft.recipients.some((row) => row.id === recipientId && row.role === 'signer')) return [];
  const type = kind === 'signature' ? 'Signature' : 'Initials';
  const pages = new Set(pageIds(draft.files));
  return [
    ...new Set(
      draft.fields
        .filter(
          (field) =>
            field.recipientId === recipientId &&
            field.type === type &&
            pages.has(field.pageId) &&
            (values[field.id] ?? '') === '',
        )
        .map((field) => field.id),
    ),
  ].sort();
}

/** Reject stale or tampered confirmation targets atomically, without partial application. */
export function applyConfirmedMark(
  draft: LocalDraft,
  recipientId: string,
  kind: MarkKind,
  values: LocalSigningValues,
  mark: LocalMark,
  confirmedIds: readonly string[],
): LocalSigningValues | null {
  const encoded = JSON.stringify(mark);
  if (!readLocalMark(encoded, kind)) return null;
  const eligible = emptyMatchingMarkIds(draft, recipientId, kind, values);
  if (
    !eligible.length ||
    eligible.length !== confirmedIds.length ||
    eligible.some((id, index) => id !== confirmedIds[index])
  )
    return null;
  return { ...values, ...Object.fromEntries(eligible.map((id) => [id, encoded])) };
}

export function signingEntryIssue(entry: SigningEntry, values: LocalSigningValues): string {
  const state = entryState(entry, values);
  return state === 'invalid'
    ? 'Invalid value'
    : entry.required && state !== 'complete'
      ? 'Required field is incomplete'
      : '';
}

/** Local validation only: it cannot attest to server access, revision, submission or finalization. */
export function assessSigningReview(
  draft: LocalDraft,
  recipientId: string,
  values: LocalSigningValues,
) {
  const entries = signingEntries(draft, recipientId);
  const issues = entries.flatMap((entry) => {
    const message = signingEntryIssue(entry, values);
    return message ? [{ id: entry.field.id, message }] : [];
  });
  const ownIds = new Set(orderedSigningFields(draft, recipientId).map((field) => field.id));
  const eligible = draft.recipients.some((row) => row.id === recipientId && row.role === 'signer');
  const hasRequiredMark = entries.some(
    (entry) =>
      entry.required && (entry.field.type === 'Signature' || entry.field.type === 'Initials'),
  );
  const required = entries.filter((entry) => entry.required);
  const scopeValid =
    eligible && hasRequiredMark && Object.keys(values).every((id) => ownIds.has(id));
  return {
    issues,
    requiredCount: required.length,
    completedCount: required.filter((entry) => entryState(entry, values) === 'complete').length,
    scopeValid,
    ready: scopeValid && issues.length === 0,
  };
}
