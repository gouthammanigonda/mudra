import { isDateOnly } from '../../../shared/ui/fields/dateOnly';
import { toViewPercent } from '../../../shared/pdf/pageGeometry';
import { isMarkKind, type LocalMarks } from './localMarks';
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
  marks: LocalMarks = {},
): 'complete' | 'empty' | 'invalid' {
  const value = entryValue(entry, values);
  const { field, options } = entry;
  if (options.length) {
    if (options.some((option) => !['', 'true'].includes(values[option.id] ?? ''))) return 'invalid';
    const count = options.filter((option) => values[option.id] === 'true').length;
    return count > 1 ? 'invalid' : count === 1 ? 'complete' : 'empty';
  }
  if (isMarkKind(field.type)) {
    const mark = marks[field.id];
    return mark
      ? mark.kind === field.type && mark.image.startsWith('data:image/png;base64,')
        ? 'complete'
        : 'invalid'
      : value.trim()
        ? 'invalid'
        : 'empty';
  }
  if (!value.trim()) return 'empty';
  switch (field.type) {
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

/** Preview-only validation; final fit, access, revision and server validation remain mandatory. */
export function canFinishLocalSigning(entries: SigningEntry[], values: LocalSigningValues, marks: LocalMarks) {
  return entries.length > 0 && entries.every((entry) => {
    const state = entryState(entry, values, marks);
    return state !== 'invalid' && (!entry.required || state === 'complete');
  });
}
