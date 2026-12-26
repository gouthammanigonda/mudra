import { Checkbox, DatePicker, Radio } from 'antd';
import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { LocalPdfCanvas } from '../../../shared/pdf/LocalPdfCanvas';
import { ReadOnlyPreview } from '../../../shared/pdf/ReadOnlyPreview';
import { SigningNavigator } from '../../../shared/pdf/SigningNavigator';
import { SigningReview } from '../../../shared/pdf/SigningReview';
import { toViewPercent } from '../../../shared/pdf/pageGeometry';
import { Field } from '../../../shared/ui/fields/Field';
import { labelDatePanel } from '../../../shared/ui/fields/labelDatePanel';
import { Button, Dialog, Notice, Textarea, TextInput, Typography } from '../../../shared/ui';
import { LocalTypedMarkEditor, TypedMarkPreview } from './LocalTypedMarkEditor';
import { readLocalMark, type MarkKind } from '../model/localTypedMark';
import { formatDateOnly } from '../../../shared/ui/fields/dateOnly';
import { geometryForPage, pageIds, type LocalDraft } from '../model/localDraft';
import {
  entryState,
  entryValue,
  assessSigningReview,
  signingEntryIssue,
  emptyMatchingMarkIds,
  applyConfirmedMark,
  signingEntries,
  type LocalSigningValues,
} from '../model/localSigning';

type Props = {
  draft: LocalDraft;
  maxUploadedMarkBytes: number | null;
  values: LocalSigningValues;
  onValues: (values: LocalSigningValues) => void;
  onCompleteLocalReview: () => boolean;
  documentForFile: (id: string) => PDFDocumentProxy | undefined;
};

/** UI-017 local signing context. Never mutates configuration, activates a request or submits. */
export function LocalSelfSigning({
  draft,
  maxUploadedMarkBytes,
  values,
  onValues,
  onCompleteLocalReview,
  documentForFile,
}: Props) {
  const recipient = draft.recipients[0];
  const pages = pageIds(draft.files);
  const entries = signingEntries(draft, recipient?.id ?? '');
  const initial =
    entries.find((entry) => entry.required && entryState(entry, values) !== 'complete') ??
    entries[0];
  const [current, setCurrent] = useState(initial?.field.id ?? '');
  const [page, setPage] = useState(Math.max(1, pages.indexOf(initial?.field.pageId ?? '') + 1));
  const [zoom, setZoom] = useState(100);
  const [review, setReview] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const assessment = assessSigningReview(draft, recipient?.id ?? '', values);
  const [markOpen, setMarkOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const reviewHeading = useRef<HTMLElement>(null);
  useEffect(() => {
    if (review) reviewHeading.current?.focus();
  }, [review]);
  const active = entries.find((entry) => entry.field.id === current);
  const field = active?.field;
  const value = active ? entryValue(active, values) : '';
  const label = active?.label || field?.type || 'Field';
  const markKind: MarkKind | null =
    field?.type === 'Signature' ? 'signature' : field?.type === 'Initials' ? 'initials' : null;
  const appliedMark = markKind ? readLocalMark(value, markKind) : null;
  const reusableMark = markKind
    ? (entries
        .filter((entry) => entry.field.type === field?.type && entry.field.id !== field?.id)
        .map((entry) => readLocalMark(values[entry.field.id] ?? '', markKind))
        .find((mark) => mark !== null) ?? null)
    : null;

  function fitPageWidth() {
    const stage = root.current?.querySelector<HTMLElement>('.mudra-read-preview-stage');
    if (!stage) return;
    const style = getComputedStyle(stage);
    const available =
      stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const widest = Math.max(
      1,
      ...pages.map((id) => Math.min(640, geometryForPage(draft.files, id)?.width ?? 0)),
    );
    setZoom(Math.max(50, Math.min(150, Math.floor((available / widest) * 100))));
  }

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
    if (own.type === 'Signature' || own.type === 'Initials') {
      const mark = readLocalMark(raw, own.type === 'Signature' ? 'signature' : 'initials');
      return mark ? <TypedMarkPreview mark={mark} /> : '';
    }
    if (own.type === 'Checkbox' || own.type === 'Radio') return raw === 'true' ? '✓' : '';
    if (own.type === 'Date' && raw) return formatDateOnly(raw);
    return raw;
  }

  return (
    <section
      className="mudra-local-sign-workspace"
      aria-label="Local signing workspace"
      data-review={review}
    >
      <header className="mudra-local-sign-heading">
        <div>
          <Typography as="h1" role="page-title">
            {review ? 'Review before finishing' : draft.title}
          </Typography>
          {review ? (
            <p>Confirm your entered values. Nothing is submitted in this preview.</p>
          ) : (
            <p>Your role: Signer · {recipient?.name} · Local changes only</p>
          )}
        </div>
        <Typography as="p" role="metadata">
          Configuration locked in this preview. No server activation or submission.
        </Typography>
      </header>
      <div className="mudra-local-sign-layout" ref={root}>
        <ReadOnlyPreview
          compact
          controls={{
            page,
            pageCount: pages.length,
            zoom,
            onPageChange: jump,
            onZoomChange: setZoom,
            onFit: fitPageWidth,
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
                    {own && review ? (
                      <span>{displayed || item.label || item.type}</span>
                    ) : own ? (
                      <button
                        type="button"
                        aria-label={'Edit ' + (item.label || item.type)}
                        aria-pressed={
                          item.id === current ||
                          active?.options.some((option) => option.id === item.id) === true
                        }
                        onClick={() => select(item.id)}
                      >
                        {displayed || item.label || item.type}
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
        {review ? (
          <section
            ref={reviewHeading}
            tabIndex={-1}
            className="mudra-local-panel mudra-local-sign-inspector"
            aria-label="Review signing"
          >
            <Typography as="h2" role="section-title">
              Your information
            </Typography>
            <SigningReview
              mode="sign"
              items={entries.map((entry) => {
                const raw = entryValue(entry, values);
                const displayed = entry.options.length
                  ? (entry.options.find((option) => option.id === raw)?.label ?? '')
                  : visibleValue(entry.field.id);
                const issue = signingEntryIssue(entry, values);
                return {
                  id: entry.field.id,
                  label: entry.label,
                  value: displayed || 'Empty',
                  ...(issue ? { issue } : {}),
                };
              })}
              canFinish={false}
              onEdit={(id) => {
                setReview(false);
                select(id);
              }}
              onBack={() => setReview(false)}
              onFinish={() => undefined}
            />
            <Notice
              title={assessment.ready ? 'Local field checks passed' : 'Local review incomplete'}
              tone={assessment.ready ? 'success' : 'warning'}
              message={
                assessment.ready
                  ? 'You may complete this local review. Real submission remains unavailable.'
                  : 'Complete required fields and correct invalid values before completing the local review.'
              }
            />
            {!assessment.scopeValid && <p role="alert">The local signing context is invalid.</p>}
            {reviewError && <p role="alert">{reviewError}</p>}
            <Button
              label="Complete local review"
              disabled={!assessment.ready}
              onClick={() => {
                if (!assessment.ready || !onCompleteLocalReview()) {
                  setReviewError(
                    'Local validation failed. Review the current configuration and values.',
                  );
                }
              }}
            />
            <p>Nothing is submitted in this preview. Finish signing requires the server.</p>
            <Typography as="p" role="metadata">
              Other signers’ values remain private until finalization.
            </Typography>
          </section>
        ) : (
          <section
            className="mudra-local-panel mudra-local-sign-inspector"
            aria-label="Your fields"
          >
            <div className="mudra-local-sign-recipient">1 · {recipient?.name}</div>
            <Typography as="h2" role="section-title">
              Your fields
            </Typography>
            <SigningNavigator
              fields={entries.map((entry) => ({
                id: entry.field.id,
                label: entry.label,
                pageLabel: 'Page ' + (pages.indexOf(entry.field.pageId) + 1),
                required: entry.required,
                state: entryState(entry, values),
              }))}
              currentId={current}
              onSelect={select}
              onReview={() => setReview(true)}
            />
            {active && field && (
              <section className="mudra-local-sign-selected" aria-label="Selected signing field">
                <Typography as="h3" role="card-title">
                  {label}
                </Typography>
                {field.type === 'Signature' || field.type === 'Initials' ? (
                  <>
                    {appliedMark && <TypedMarkPreview mark={appliedMark} />}
                    <Button
                      label={(appliedMark ? 'Edit ' : 'Create ') + markKind}
                      onClick={() => setMarkOpen(true)}
                    />
                  </>
                ) : field.type === 'Date' ? (
                  <Field label={label} required={active.required}>
                    {(attributes) => (
                      <DatePicker
                        id={attributes.id}
                        aria-label={label}
                        aria-required={attributes.required}
                        format="DD/MM/YYYY"
                        className="mudra-field-control mudra-antd-field"
                        panelRender={labelDatePanel}
                        value={value ? dayjs(value, 'YYYY-MM-DD') : null}
                        onChange={(date) => update(date ? date.format('YYYY-MM-DD') : '')}
                      />
                    )}
                  </Field>
                ) : field.type === 'Checkbox' ? (
                  <Checkbox
                    checked={value === 'true'}
                    aria-required={active.required || undefined}
                    onChange={(event) => update(event.target.checked ? 'true' : '')}
                  >
                    {label}
                  </Checkbox>
                ) : field.type === 'Radio' ? (
                  <fieldset className="mudra-radio-group">
                    <legend className="mudra-field-label">{label}</legend>
                    <Radio.Group
                      aria-label={label}
                      orientation="vertical"
                      value={value || undefined}
                      options={active.options.map((option) => ({
                        label: option.label || 'Option',
                        value: option.id,
                      }))}
                      onChange={(event) => update(String(event.target.value))}
                    />
                    {!active.required && value && (
                      <Button
                        label="Clear selection"
                        variant="tertiary"
                        onClick={() => update('')}
                      />
                    )}
                  </fieldset>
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
                {entryState(active, values) === 'invalid' && (
                  <p role="alert">This value is invalid. Correct it before signing.</p>
                )}
              </section>
            )}
            <Button label="Review signing" onClick={() => setReview(true)} />
          </section>
        )}
      </div>
      <Dialog
        title={'Create ' + (markKind ?? 'mark')}
        mark
        open={markOpen && markKind !== null}
        onClose={() => setMarkOpen(false)}
      >
        {markOpen && markKind && field && (
          <LocalTypedMarkEditor
            key={field.id}
            kind={markKind}
            maxUploadedMarkBytes={maxUploadedMarkBytes}
            applied={appliedMark}
            reusable={reusableMark}
            emptyMatchingIds={emptyMatchingMarkIds(draft, recipient?.id ?? '', markKind, values)}
            onApplyAll={(mark, ids) => {
              const next = applyConfirmedMark(
                draft,
                recipient?.id ?? '',
                markKind,
                values,
                mark,
                ids,
              );
              if (!next) return false;
              onValues(next);
              setMarkOpen(false);
              return true;
            }}
            onCancel={() => setMarkOpen(false)}
            onApply={(mark) => {
              if (!readLocalMark(JSON.stringify(mark), markKind)) return;
              onValues({ ...values, [field.id]: JSON.stringify(mark) });
              setMarkOpen(false);
            }}
          />
        )}
      </Dialog>
    </section>
  );
}
