import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { LocalPdfCanvas } from '../../../shared/pdf/LocalPdfCanvas';
import { ReadOnlyPreview } from '../../../shared/pdf/ReadOnlyPreview';
import { SigningNavigator } from '../../../shared/pdf/SigningNavigator';
import { SigningReview } from '../../../shared/pdf/SigningReview';
import { toViewPercent } from '../../../shared/pdf/pageGeometry';
import {
  Button,
  Checkbox,
  DateControl,
  Dialog,
  Notice,
  RadioGroup,
  Textarea,
  TextInput,
  Typography,
} from '../../../shared/ui';
import { formatDateOnly } from '../../../shared/ui/fields/dateOnly';
import {
  applyLocalMark,
  emptyMatchingFields,
  isMarkKind,
  type LocalMarks,
} from '../model/localMarks';
import { LocalMarkDialog, LocalMarkPreview } from './LocalMarkDialog';
import { geometryForPage, pageIds, type LocalDraft } from '../model/localDraft';
import {
  canFinishLocalSigning,
  entryState,
  entryValue,
  signingEntries,
  type LocalSigningValues,
} from '../model/localSigning';

type Props = {
  draft: LocalDraft;
  values: LocalSigningValues;
  onValues: (values: LocalSigningValues) => void;
  marks: LocalMarks;
  onMarks: (marks: LocalMarks) => void;
  maxMarkBytes: number;
  onFinishPreview: () => void;
  documentForFile: (id: string) => PDFDocumentProxy | undefined;
};

/** UI-017 local signing context. Never mutates configuration, activates a request or submits. */
export function LocalSelfSigning({
  draft,
  values,
  onValues,
  marks,
  onMarks,
  maxMarkBytes,
  onFinishPreview,
  documentForFile,
}: Props) {
  const recipient = draft.recipients[0];
  const pages = pageIds(draft.files);
  const entries = signingEntries(draft, recipient?.id ?? '');
  const initial =
    entries.find((entry) => entry.required && entryState(entry, values, marks) !== 'complete') ??
    entries[0];
  const [current, setCurrent] = useState(initial?.field.id ?? '');
  const [page, setPage] = useState(Math.max(1, pages.indexOf(initial?.field.pageId ?? '') + 1));
  const [zoom, setZoom] = useState(100);
  const [review, setReview] = useState(false);
  const [markFieldId, setMarkFieldId] = useState('');
  const markField = draft.fields.find(
    (item) =>
      item.id === markFieldId && item.recipientId === recipient?.id && isMarkKind(item.type),
  );
  const root = useRef<HTMLDivElement>(null);
  const active = entries.find((entry) => entry.field.id === current);
  const field = active?.field;
  const value = active ? entryValue(active, values) : '';
  const label = active?.label || field?.type || 'Field';

  function jump(number: number) {
    setPage(number);
    const stage = root.current?.querySelector<HTMLElement>('.mudra-read-preview-stage');
    const target = Array.from(
      stage?.querySelectorAll<HTMLElement>('[data-signing-page]') ?? [],
    ).find((item) => item.dataset.signingPage === String(number));
    if (stage && target)
      stage.scrollTop += target.getBoundingClientRect().top - stage.getBoundingClientRect().top;
  }
  useEffect(() => {
    const stage = root.current?.querySelector<HTMLElement>('.mudra-read-preview-stage');
    const target = Array.from(
      stage?.querySelectorAll<HTMLElement>('[data-signing-page]') ?? [],
    ).find((item) => item.dataset.signingPage === String(page));
    if (stage && target)
      stage.scrollTop += target.getBoundingClientRect().top - stage.getBoundingClientRect().top;
  }, [page]);
  function select(id: string) {
    const entry = entries.find(
      (item) => item.field.id === id || item.options.some((option) => option.id === id),
    );
    if (!entry) return;
    setCurrent(entry.field.id);
    const selected = entry.options.find((option) => option.id === id) ?? entry.field;
    jump(pages.indexOf(selected.pageId) + 1);
  }
  function update(next: string) {
    if (!active || !field) return;
    if (active.options.length) {
      if (next !== '' && !active.options.some((option) => option.id === next)) return;
      if (active.required && next === '') return;
      onValues({
        ...values,
        ...Object.fromEntries(
          active.options.map((option) => [option.id, option.id === next ? 'true' : '']),
        ),
      });
    } else {
      if (field.type === 'Signature' || field.type === 'Initials') return;
      onValues({ ...values, [field.id]: next });
    }
  }

  function visibleValue(id: string) {
    const own = draft.fields.find((item) => item.id === id && item.recipientId === recipient?.id);
    if (!own) return '';
    const raw = values[id] ?? '';
    if (own.type === 'Signature' || own.type === 'Initials') return '';
    if (own.type === 'Checkbox' || own.type === 'Radio') return raw === 'true' ? '✓' : '';
    if (own.type === 'Date' && raw) return formatDateOnly(raw);
    return raw;
  }

  return (
    <section className="mudra-local-panel" aria-label="Local signing workspace">
      <Typography as="h1" role="page-title">
        {draft.title}
      </Typography>
      <p>Your role: Signer · {recipient?.name} · Local changes only</p>
      <Notice
        title="Configuration locked in this preview"
        tone="info"
        message="No invitation, server activation, submission or final PDF has been created."
      />
      <div className="mudra-local-sign-layout" ref={root}>
        <ReadOnlyPreview
          controls={{
            page,
            pageCount: pages.length,
            zoom,
            onPageChange: jump,
            onZoomChange: setZoom,
            onFit: () => setZoom(100),
          }}
        >
          {pages.map((id, index) => {
            const geometry = geometryForPage(draft.files, id);
            if (!geometry) return null;
            const separator = id.lastIndexOf(':');
            const document = documentForFile(id.slice(0, separator));
            const overlays = draft.fields
              .filter((item) => item.pageId === id)
              .map((item) => {
                const position = toViewPercent(item, geometry);
                const own = item.recipientId === recipient?.id;
                const displayed = own ? visibleValue(item.id) : '';
                return (
                  <div
                    className="mudra-sign-overlay"
                    key={item.id}
                    style={{
                      left: position.x + '%',
                      top: position.y + '%',
                      width: position.width + '%',
                      height: position.height + '%',
                    }}
                  >
                    {own ? (
                      <button
                        type="button"
                        aria-label={'Edit ' + (item.label || item.type)}
                        aria-pressed={
                          item.id === current ||
                          active?.options.some((option) => option.id === item.id) === true
                        }
                        onClick={() => {
                          select(item.id);
                          if (isMarkKind(item.type)) setMarkFieldId(item.id);
                        }}
                      >
                        {isMarkKind(item.type) && marks[item.id] ? (
                          <LocalMarkPreview mark={marks[item.id]!} />
                        ) : (
                          displayed || item.label || item.type
                        )}
                      </button>
                    ) : (
                      <span>Other signer · {item.type}</span>
                    )}
                  </div>
                );
              });
            return (
              <section
                key={id}
                data-signing-page={index + 1}
                className="mudra-sign-page"
                aria-label={'Signing page ' + (index + 1)}
              >
                <p>Page {index + 1}</p>
                {document ? (
                  <LocalPdfCanvas
                    document={document}
                    pageNumber={Number(id.slice(separator + 1))}
                    geometry={geometry}
                    zoom={zoom}
                    overlay={overlays}
                  />
                ) : (
                  <div className="mudra-local-paper" style={{ width: Math.min(100, zoom) + '%' }}>
                    <strong>Sample page {index + 1}</strong>
                    {overlays}
                  </div>
                )}
              </section>
            );
          })}
        </ReadOnlyPreview>
        <section className="mudra-local-panel" aria-label="Your fields">
          <SigningNavigator
            fields={entries.map((entry) => ({
              id: entry.field.id,
              label: entry.label,
              pageLabel: 'Page ' + (pages.indexOf(entry.field.pageId) + 1),
              required: entry.required,
              state: entryState(entry, values, marks),
            }))}
            currentId={current}
            onSelect={select}
            onReview={() => setReview(true)}
          />
          {active && field && (
            <section className="mudra-local-panel" aria-label="Selected signing field">
              <Typography as="h3" role="card-title">
                {label}
              </Typography>
              {field.type === 'Signature' || field.type === 'Initials' ? (
                <>
                  {marks[field.id] && <LocalMarkPreview mark={marks[field.id]!} />}
                  <Button
                    label={(marks[field.id] ? 'Edit ' : 'Create ') + field.type.toLowerCase()}
                    onClick={() => setMarkFieldId(field.id)}
                  />
                </>
              ) : field.type === 'Date' ? (
                <DateControl
                  label={label}
                  required={active.required}
                  value={value}
                  onValueChange={update}
                />
              ) : field.type === 'Checkbox' ? (
                <Checkbox
                  label={label}
                  required={active.required}
                  checked={value === 'true'}
                  onCheckedChange={(checked) => update(checked ? 'true' : '')}
                />
              ) : field.type === 'Radio' ? (
                <RadioGroup
                  label={label}
                  required={active.required}
                  allowClear={!active.required}
                  value={value}
                  options={active.options.map((option) => ({
                    label: option.label || 'Option',
                    value: option.id,
                  }))}
                  onValueChange={update}
                />
              ) : field.type === 'Text' ? (
                <Textarea
                  label={label}
                  value={value}
                  required={active.required}
                  placeholder={field.placeholder}
                  onValueChange={update}
                />
              ) : (
                <TextInput
                  label={label}
                  value={value}
                  required={active.required}
                  kind={field.type === 'Email' ? 'email' : 'text'}
                  onValueChange={update}
                />
              )}
              {entryState(active, values, marks) === 'invalid' && (
                <p role="alert">This value is invalid. Correct it before signing.</p>
              )}
            </section>
          )}
          <Button label="Review signing" onClick={() => setReview(true)} />
        </section>
      </div>
      {markField &&
        isMarkKind(markField.type) &&
        recipient &&
        (() => {
          const kind = markField.type;
          const existing =
            marks[markField.id] ??
            draft.fields
              .filter((row) => row.recipientId === recipient.id && row.type === kind)
              .map((row) => marks[row.id])
              .find((mark) => Boolean(mark));
          return (
            <LocalMarkDialog
              key={markField.id}
              kind={kind}
              maxBytes={maxMarkBytes}
              {...(existing ? { existing } : {})}
              emptyCount={emptyMatchingFields(draft, recipient.id, kind, marks).length}
              onClose={() => setMarkFieldId('')}
              onApply={(mark, bulk) => {
                onMarks(applyLocalMark(draft, recipient.id, marks, markField.id, mark, bulk));
                setMarkFieldId('');
              }}
            />
          );
        })()}
      <Dialog title="Review signing" open={review} wide onClose={() => setReview(false)}>
        <SigningReview
          mode="sign"
          items={entries.map((entry) => {
            const state = entryState(entry, values, marks);
            const raw = entryValue(entry, values);
            const displayed = entry.options.length
              ? (entry.options.find((option) => option.id === raw)?.label ?? '')
              : visibleValue(entry.field.id);
            const issue =
              state === 'invalid'
                ? 'Invalid value'
                : entry.required && state !== 'complete'
                  ? 'Required field is incomplete'
                  : '';
            return {
              id: entry.field.id,
              label: entry.label,
              value:
                isMarkKind(entry.field.type) && marks[entry.field.id] ? (
                  <LocalMarkPreview mark={marks[entry.field.id]!} />
                ) : (
                  displayed || (entry.required ? 'Empty' : 'Optional — empty')
                ),
              ...(issue ? { issue } : {}),
            };
          })}
          previewOnly
          canFinish={canFinishLocalSigning(entries, values, marks)}
          onEdit={(id) => {
            setReview(false);
            select(id);
          }}
          onBack={() => setReview(false)}
          onFinish={() => {
            if (canFinishLocalSigning(entries, values, marks)) onFinishPreview();
          }}
        />
        <p>Only local field validation is checked here. No signing submission or final PDF is produced.</p>
      </Dialog>
    </section>
  );
}
