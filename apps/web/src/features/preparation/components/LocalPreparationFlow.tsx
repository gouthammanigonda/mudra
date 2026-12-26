import { Checkbox, Select } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { LocalPdfCanvas } from '../../../shared/pdf/LocalPdfCanvas';
import { useLocalPdfImport } from '../model/useLocalPdfImport';
import type { RuntimeLimitsSnapshot } from '../../../api/configuration';
import { Field } from '../../../shared/ui/fields/Field';
import { labelSelectPopup } from '../../../shared/ui/fields/labelSelectPopup';
import {
  Button,
  Dialog,
  Icon,
  Notice,
  TextInput,
  Typography,
  type UploadItem,
} from '../../../shared/ui';
import {
  checkFiles,
  commitFields,
  emptyDraft,
  fieldIssues,
  hasOverlap,
  isSelfOnly,
  normalizedEmail,
  recipientIssues,
  redoFields,
  sendIssues,
  startHistory,
  totals,
  undoFields,
  type LocalDraft,
  type LocalField,
  type LocalRecipient,
} from '../model/localDraft';
import { LocalFieldEditor } from './LocalFieldEditor';
import { LocalReviewPreview } from './LocalReviewPreview';
import { LocalSendRequest, LocalSendCompletion } from './LocalSendRequest';
import { LocalSelfSigning } from './LocalSelfSigning';
import {
  initializeSigningValues,
  localCalendarDate,
  assessSigningReview,
  type LocalSigningValues,
} from '../model/localSigning';
import { PreparationHeader } from './PreparationHeader';
import { DuplicatePdfDialog } from './DuplicatePdfDialog';
import { UploadContent } from './UploadContent';
import './local-preparation.scss';

type Step = 1 | 2 | 3 | 4;
const owner: LocalRecipient = {
  id: 'preview-owner',
  name: 'Alex Morgan',
  email: 'alex@example.invalid',
  role: 'signer',
  owner: true,
};

type Removal = { kind: 'file' | 'recipient' | 'viewer'; id: string };
type Props = { configuration: Readonly<RuntimeLimitsSnapshot> | null; sampleMode?: boolean };

/** Isolated local journey. No document API, persistence, upload or email side effects. */
export function LocalPreparationFlow({ configuration, sampleMode = false }: Props) {
  const limits = configuration?.limits ?? null;
  const engine = useLocalPdfImport();
  const [draft, setDraft] = useState(emptyDraft);
  const [step, setStep] = useState<Step>(1);
  const [entry, setEntry] = useState(true);
  const [finished, setFinished] = useState(false);
  const [notice, setNotice] = useState('');
  const [review, setReview] = useState(false);
  const reviewRegion = useRef<HTMLElement>(null);
  useEffect(() => {
    if (review) reviewRegion.current?.focus();
  }, [review]);
  const [signingLocked, setSigningLocked] = useState(false);
  const [signingValues, setSigningValues] = useState<LocalSigningValues>({});
  const [confirmSend, setConfirmSend] = useState(false);
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [reassign, setReassign] = useState('');
  const [history, setHistory] = useState(() => startHistory([]));
  const [selectedFile, setSelectedFile] = useState('');
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const selfOnly = isSelfOnly(draft.recipients);
  const fileIssue = checkFiles(draft.files, limits);
  const recipientErrors = recipientIssues(draft.recipients, limits);
  const fieldErrors = fieldIssues(draft);
  const overlap = hasOverlap(draft.fields);
  const errors = sendIssues(draft, limits);
  const sum = totals(draft.files);

  function change(patch: Partial<LocalDraft>) {
    setDraft((old) => ({ ...old, ...patch }));
    setNotice('');
  }

  function go(next: Step) {
    if (engine.busy || signingLocked) return;
    setReview(false);
    setNotice('');
    if (next === 3 && step !== 3) setHistory(startHistory(draft.fields));
    if (next !== 3 && step === 3) setHistory(startHistory(draft.fields));
    setStep(next);
  }

  function exit() {
    if (engine.busy) {
      setNotice('Cancel inspection before leaving this step.');
      return;
    }
    setReview(false);
    setHistory(startHistory(draft.fields));
    setEntry(true);
    setNotice(
      signingLocked
        ? 'Signing values remain in this preview session only.'
        : 'Draft remains in this preview session only.',
    );
  }

  function reset() {
    engine.clear();
    setDraft(emptyDraft());
    setStep(1);
    setHistory(startHistory([]));
    setEntry(false);
    setFinished(false);
    setSigningLocked(false);
    setSigningValues({});
    setSelectedFile('');
    setPage(1);
    setZoom(100);
    setRemoval(null);
    setNotice('');
  }

  function addSample() {
    if (!sampleMode || engine.busy) return;
    const file = {
      id: crypto.randomUUID(),
      name: 'Sample ' + crypto.randomUUID().slice(0, 6) + '.pdf',
      bytes: 2_400_000,
      pages: 2,
    };
    const files = [...draft.files, file];
    const error = checkFiles(files, limits);
    if (error) {
      setNotice(error);
      return;
    }
    change({ files });
    setSelectedFile(file.id);
    setPage(1);
  }

  function addRecipient() {
    if (!limits || draft.recipients.length >= limits.maxRecipientsPerRequest) return;
    change({
      recipients: [
        ...draft.recipients,
        { id: crypto.randomUUID(), name: '', email: '', role: 'signer' },
      ],
    });
  }

  function updateRecipient(id: string, patch: Partial<LocalRecipient>) {
    const row = draft.recipients.find((recipient) => recipient.id === id);
    if (!row || row.owner) return;
    if (patch.role === 'viewer' && draft.fields.some((field) => field.recipientId === id)) {
      setRemoval({ kind: 'viewer', id });
      setReassign('');
      return;
    }
    const recipients = draft.recipients.map((recipient) => {
      if (recipient.id !== id) return recipient;
      const next = { ...recipient, ...patch };
      const ownerExists = draft.recipients.some((other) => other.owner && other.id !== id);
      if (!ownerExists && normalizedEmail(next.email) === owner.email) {
        return { ...owner, id };
      }
      return next;
    });
    change({ recipients });
  }

  function askRemove(kind: Removal['kind'], id: string) {
    if (engine.busy) return;
    setRemoval({ kind, id });
    setReassign('');
  }

  function affected(field: LocalField, target: Removal) {
    return target.kind === 'file'
      ? field.pageId.startsWith(target.id + ':')
      : field.recipientId === target.id;
  }

  function applyRemoval() {
    if (!removal) return;
    const target = removal;
    const canReassign =
      target.kind !== 'file' &&
      draft.recipients.some(
        (row) => row.id === reassign && row.id !== target.id && row.role === 'signer',
      );
    const fields = draft.fields.flatMap((field) => {
      if (!affected(field, target)) return [field];
      return canReassign ? [{ ...field, recipientId: reassign }] : [];
    });
    if (target.kind === 'file') {
      engine.remove(target.id);
      change({ files: draft.files.filter((file) => file.id !== target.id), fields });
      setPage(1);
    } else {
      const recipients =
        target.kind === 'viewer'
          ? draft.recipients.map(
              (row): LocalRecipient => (row.id === target.id ? { ...row, role: 'viewer' } : row),
            )
          : draft.recipients.filter((row) => row.id !== target.id);
      change({ recipients, fields });
    }
    setHistory(startHistory(fields));
    setRemoval(null);
  }

  function toggleOwner(checked: boolean) {
    const existing = draft.recipients.find((row) => row.owner);
    if (!checked && existing) {
      askRemove('recipient', existing.id);
      return;
    }
    if (
      checked &&
      !existing &&
      limits &&
      draft.recipients.length < limits.maxRecipientsPerRequest
    ) {
      const matching = draft.recipients.find((row) => normalizedEmail(row.email) === owner.email);
      if (matching) updateRecipient(matching.id, { email: owner.email });
      else change({ recipients: [...draft.recipients, owner] });
    }
  }

  function editFields(fields: LocalField[]) {
    const next = commitFields(history, fields);
    setHistory(next);
    change({ fields: next.present });
  }

  function historyAction(direction: 'undo' | 'redo') {
    const next = direction === 'undo' ? undoFields(history) : redoFields(history);
    setHistory(next);
    change({ fields: next.present });
  }

  function validateReview() {
    return !fileIssue && !recipientErrors.length && !fieldErrors.length;
  }

  if (entry) {
    return (
      <main className="mudra-local-panel">
        <Typography as="h1" role="page-title">
          Preparation journey
        </Typography>
        <p>Local preview only. Start a new document or resume the draft in this session.</p>
        <Button label="New document" onClick={reset} />
        <Button
          label={signingLocked ? 'Resume signing' : 'Resume draft'}
          variant="secondary"
          disabled={draft.files.length === 0 || finished}
          onClick={() => {
            setEntry(false);
            setNotice('');
          }}
        />
        {notice && <p role="status">{notice}</p>}
      </main>
    );
  }

  if (finished && !selfOnly) {
    return <LocalSendCompletion draft={draft} onExit={() => setEntry(true)} />;
  }

  if (finished) {
    return (
      <main className="mudra-upload-screen-main">
        <section
          className="mudra-local-panel mudra-local-completion-card"
          aria-label="Local signing receipt"
        >
          <div className="mudra-local-completion-stamp" aria-hidden="true">
            <Icon name="check" size={24} />
          </div>
          <Typography as="h1" role="page-title">
            Local signing review complete
          </Typography>
          <Notice
            tone="success"
            title="Local flow completed"
            message={
              selfOnly
                ? 'Local values passed validation. No signature was submitted and no final PDF was created.'
                : 'No request was activated and no email was sent.'
            }
          />
          <p>
            {draft.title} · {draft.recipients.length} recipients
          </p>
          <Button label="Back to documents" onClick={() => setEntry(true)} />
        </section>
      </main>
    );
  }

  const file = draft.files.find((row) => row.id === selectedFile) ?? draft.files[0];
  const document = file ? engine.document(file.id) : undefined;
  const selectedGeometry = file?.geometry?.[page - 1];
  const items: UploadItem[] = draft.files.map((row) => ({
    id: row.id,
    name: row.name,
    format: 'PDF',
    details: row.bytes / 1_000_000 + ' MB · ' + row.pages + ' pages',
    state: { kind: 'ready' },
  }));

  const reviewIssues = [fileIssue, ...recipientErrors, ...fieldErrors].filter(Boolean);

  return (
    <div
      className="mudra-local-flow"
      data-editor={step === 3 && !review}
      data-signing={step === 4 && signingLocked}
    >
      <div className="mudra-local-banner">
        Local preview · no server save or activation · Configuration revision{' '}
        {configuration?.revision ?? 'unavailable'}
      </div>
      {notice && (
        <div className="mudra-local-banner" role="status">
          {notice}
        </div>
      )}
      {step === 1 ? (
        <>
          <div className="mudra-local-banner">
            {sampleMode && (
              <Button label="Add inspected sample PDF" variant="secondary" onClick={addSample} />
            )}
            {engine.busy && (
              <Button label="Cancel inspection" variant="secondary" onClick={engine.cancel} />
            )}
            {!sampleMode && <p>Use test PDFs only; documents remain in this browser session.</p>}
            <p>
              Accepted totals: {sum.bytes} bytes · {draft.files.length} files · {sum.pages} pages
            </p>
          </div>
          <UploadContent
            limits={limits}
            items={items}
            controls={{
              page,
              pageCount: file?.pages ?? 1,
              zoom,
              onPageChange: setPage,
              onZoomChange: setZoom,
              onFit: () => setZoom(100),
            }}
            preview={
              document && selectedGeometry ? (
                <LocalPdfCanvas
                  document={document}
                  pageNumber={page}
                  zoom={zoom}
                  geometry={selectedGeometry}
                />
              ) : sampleMode ? (
                <div className="mudra-local-paper" style={{ width: Math.min(100, zoom) + '%' }}>
                  <strong>{file?.name}</strong>
                  <p>Synthetic inspected sample · Page {page}</p>
                </div>
              ) : null
            }
            busy={engine.busy}
            canContinue={!fileIssue && !engine.busy}
            onFiles={(files) => {
              void engine.admit(
                files,
                draft.files,
                limits,
                (accepted) => {
                  setDraft((old) => ({ ...old, files: [...old.files, accepted] }));
                  setSelectedFile(accepted.id);
                  setPage(1);
                },
                setNotice,
              );
            }}
            onCancel={engine.cancel}
            onRetry={() => undefined}
            onPreview={(id) => {
              setSelectedFile(id);
              setPage(1);
            }}
            onRemove={(id) => askRemove('file', id)}
            onMove={(id, direction) => {
              if (engine.busy) return;
              const files = [...draft.files];
              const index = files.findIndex((row) => row.id === id);
              const target = index + (direction === 'up' ? -1 : 1);
              const a = files[index];
              const b = files[target];
              if (!a || !b) return;
              files[index] = b;
              files[target] = a;
              change({ files });
            }}
            onBack={exit}
            onSaveExit={exit}
            onContinue={() => {
              if (!fileIssue && !engine.busy) go(2);
            }}
          />
        </>
      ) : (
        <>
          <PreparationHeader
            step={step}
            selfOnly={selfOnly}
            locked={signingLocked}
            onBackToStep={go}
            onSaveExit={exit}
          />
          <main className="mudra-upload-screen-main">
            {step === 2 && (
              <>
                <div>
                  <Typography as="h1" role="page-title">
                    Who needs to sign?
                  </Typography>
                  <Typography as="p" role="supporting">
                    Add signers and viewers. Signers can complete their fields in parallel.
                  </Typography>
                </div>
                <section className="mudra-local-panel" aria-label="Recipients">
                  <div className="mudra-local-recipient-heading">
                    <Typography as="h2" role="section-title">
                      Recipients
                    </Typography>
                    <Checkbox
                      checked={draft.recipients.some((row) => row.owner)}
                      disabled={!limits}
                      onChange={(event) => toggleOwner(event.target.checked)}
                    >
                      I am the signer
                    </Checkbox>
                  </div>
                  {draft.recipients.map((row, index) => (
                    <fieldset className="mudra-local-recipient" key={row.id}>
                      <legend>Recipient {index + 1}</legend>
                      <TextInput
                        label="Name"
                        value={row.name}
                        disabled={row.owner === true}
                        onValueChange={(name) => updateRecipient(row.id, { name })}
                      />
                      <TextInput
                        label="Email"
                        kind="email"
                        value={row.email}
                        disabled={row.owner === true}
                        onValueChange={(email) => updateRecipient(row.id, { email })}
                      />
                      <Field label="Role">
                        {(attributes) => (
                          <Select<string>
                            id={attributes.id}
                            aria-label="Role"
                            popupRender={labelSelectPopup('Role')}
                            className="mudra-field-control mudra-antd-field"
                            virtual={false}
                            value={row.role}
                            disabled={row.owner === true}
                            options={[
                              { value: 'signer', label: 'Signer' },
                              { value: 'viewer', label: 'Viewer' },
                            ]}
                            onChange={(role) => {
                              if (role === 'signer' || role === 'viewer') {
                                updateRecipient(row.id, { role });
                              }
                            }}
                          />
                        )}
                      </Field>
                      <Button
                        label="Remove recipient"
                        variant="tertiary"
                        onClick={() => askRemove('recipient', row.id)}
                      />
                    </fieldset>
                  ))}
                  <p>
                    {draft.recipients.length} of {limits?.maxRecipientsPerRequest ?? '—'} recipients
                  </p>
                  <Button
                    label="Add recipient"
                    variant="secondary"
                    disabled={!limits || draft.recipients.length >= limits.maxRecipientsPerRequest}
                    onClick={addRecipient}
                  />
                  {recipientErrors.length > 0 && (
                    <ul>
                      {recipientErrors.map((error) => (
                        <li key={error}>{error}</li>
                      ))}
                    </ul>
                  )}
                </section>
                <footer className="mudra-upload-screen-footer">
                  <Button label="Back" variant="secondary" onClick={() => go(1)} />
                  <Button
                    label="Prepare PDFs"
                    icon="arrow"
                    iconPosition="end"
                    disabled={Boolean(fileIssue || recipientErrors.length)}
                    onClick={() => go(3)}
                  />
                </footer>
              </>
            )}
            {step === 3 && !review && (
              <>
                <section
                  className="mudra-local-panel mudra-editor-mobile"
                  aria-label="Preparation requires a larger screen"
                >
                  <Typography as="h1" role="page-title">
                    Prepare on a larger screen
                  </Typography>
                  <p>
                    Use a desktop or laptop to place and resize fields accurately. This local draft
                    can be resumed in the same browser session; nothing has been saved to a server.
                  </p>
                  <Button label="Exit local preview" variant="secondary" onClick={exit} />
                </section>
                <div className="mudra-editor-desktop">
                  <LocalFieldEditor
                    draft={draft}
                    documentForFile={engine.document}
                    onFields={editFields}
                    onUndo={() => historyAction('undo')}
                    onRedo={() => historyAction('redo')}
                    canUndo={history.past.length > 0}
                    canRedo={history.future.length > 0}
                    onReview={() => setReview(true)}
                  />
                </div>
              </>
            )}
            {step === 3 && review && (
              <section
                ref={reviewRegion}
                className="mudra-local-review"
                aria-label="Review configuration"
                tabIndex={-1}
              >
                <header>
                  <Typography as="h1" role="page-title">
                    Review field placement
                  </Typography>
                  <Typography as="p" role="supporting">
                    Check each signer and required field before continuing.
                  </Typography>
                </header>
                <div className="mudra-local-review-columns">
                  <section className="mudra-local-panel" aria-label="Document with placeholders">
                    <Typography as="h2" role="section-title">
                      Document with placeholders
                    </Typography>
                    <LocalReviewPreview draft={draft} documentForFile={engine.document} />
                    <section
                      className="mudra-local-review-files"
                      aria-label="Review original files"
                    >
                      <Typography as="h3" role="card-title">
                        {draft.files.length} files · {sum.pages} pages
                      </Typography>
                      <ol>
                        {draft.files.map((file) => (
                          <li key={file.id}>
                            {file.name} · {file.pages} pages
                          </li>
                        ))}
                      </ol>
                      <Button label="Edit files" variant="secondary" onClick={() => go(1)} />
                    </section>
                  </section>
                  <section className="mudra-local-panel" aria-label="Review checks">
                    <Typography as="h2" role="section-title">
                      {validateReview()
                        ? selfOnly
                          ? 'Ready to sign'
                          : 'Ready to send'
                        : 'Review required'}
                    </Typography>
                    {validateReview() && (
                      <Notice
                        tone="success"
                        title="Local configuration checks passed."
                        message="Each signer has at least one required signature or initials field."
                      />
                    )}
                    <section
                      className="mudra-local-review-recipients"
                      aria-label="Review recipients and fields"
                    >
                      <Typography as="h3" role="card-title">
                        {draft.recipients.length} recipients · {draft.fields.length} fields
                      </Typography>
                      {draft.recipients.map((recipient) => {
                        const fields = draft.fields.filter(
                          (field) => field.recipientId === recipient.id,
                        );
                        return (
                          <div key={recipient.id}>
                            <strong>
                              {recipient.name} · {recipient.role === 'signer' ? 'Signer' : 'Viewer'}
                            </strong>
                            {recipient.role === 'viewer' && fields.length === 0 ? (
                              <p>No assigned fields.</p>
                            ) : (
                              <p>
                                {fields.length} fields ·{' '}
                                {fields.filter((field) => field.required).length} required
                              </p>
                            )}
                            {recipient.role === 'signer' && (
                              <p>
                                {fields.some(
                                  (field) =>
                                    field.required &&
                                    (field.type === 'Signature' || field.type === 'Initials'),
                                )
                                  ? 'Required signing mark configured'
                                  : 'Required signature or initials missing'}
                              </p>
                            )}
                          </div>
                        );
                      })}
                      <div className="mudra-local-tools">
                        <Button label="Edit recipients" variant="secondary" onClick={() => go(2)} />
                        <Button
                          label="Edit fields"
                          variant="secondary"
                          onClick={() => setReview(false)}
                        />
                      </div>
                    </section>
                    <Typography as="h3" role="card-title">
                      Document checks
                    </Typography>
                    {reviewIssues.length > 0 ? (
                      <ul>
                        {reviewIssues.map((issue) => (
                          <li key={issue}>{issue}</li>
                        ))}
                      </ul>
                    ) : (
                      <ul>
                        <li>All fields inside page bounds</li>
                        <li>All files ready</li>
                        <li>All required fields assigned</li>
                      </ul>
                    )}
                    {overlap && (
                      <Notice
                        tone="warning"
                        title="Fields overlap"
                        message="Overlaps are advisory, not blocking."
                      />
                    )}
                    {selfOnly && (
                      <>
                        <Notice
                          tone="info"
                          title="Enter signing"
                          message="Continuing locks preparation in this local preview. No self-invitation or real activation occurs."
                        />
                        <TextInput
                          label="Document title"
                          value={draft.title}
                          maxLength={120}
                          onValueChange={(title) => change({ title })}
                        />
                      </>
                    )}
                    <div className="mudra-upload-screen-footer">
                      <Button
                        label="Back to editor"
                        variant="secondary"
                        onClick={() => setReview(false)}
                      />
                      <Button
                        label={selfOnly ? 'Continue to Sign' : 'Continue to Send'}
                        disabled={
                          !validateReview() ||
                          (selfOnly && (!draft.title.trim() || draft.title.trim().length > 120))
                        }
                        onClick={() => {
                          if (!validateReview()) return;
                          if (selfOnly) {
                            const recipient = draft.recipients[0];
                            if (
                              !recipient?.owner ||
                              !draft.title.trim() ||
                              draft.title.trim().length > 120
                            )
                              return;
                            setSigningValues(
                              initializeSigningValues(draft, recipient.id, localCalendarDate()),
                            );
                            setSigningLocked(true);
                            change({ title: draft.title.trim() });
                          }
                          go(4);
                        }}
                      />
                    </div>
                  </section>
                </div>
              </section>
            )}
            {step === 4 &&
              (selfOnly && signingLocked ? (
                <section className="mudra-local-sign-shell" aria-label="Sign document">
                  <LocalSelfSigning
                    draft={draft}
                    maxUploadedMarkBytes={limits?.maxUploadedMarkBytes ?? null}
                    values={signingValues}
                    onValues={setSigningValues}
                    onCompleteLocalReview={() => {
                      const recipient = draft.recipients[0];
                      if (
                        !selfOnly ||
                        !signingLocked ||
                        errors.length ||
                        !recipient ||
                        !assessSigningReview(draft, recipient.id, signingValues).ready
                      )
                        return false;
                      setFinished(true);
                      return true;
                    }}
                    documentForFile={engine.document}
                  />
                </section>
              ) : (
                <LocalSendRequest
                  draft={draft}
                  errors={errors}
                  onTitle={(title) => change({ title })}
                  onMessage={(message) => change({ message })}
                  onEditRecipients={() => go(2)}
                  onBack={() => go(3)}
                  onSend={() => {
                    if (!errors.length && !selfOnly) setConfirmSend(true);
                  }}
                />
              ))}
          </main>
        </>
      )}
      <DuplicatePdfDialog name={engine.duplicateName} onDecision={engine.decideDuplicate} />
      <Dialog
        title="Confirm local send"
        open={confirmSend}
        onClose={() => setConfirmSend(false)}
        footer={
          <>
            <Button label="Cancel" variant="secondary" onClick={() => setConfirmSend(false)} />
            <Button
              label="Confirm preview send"
              disabled={errors.length > 0 || selfOnly}
              onClick={() => {
                if (errors.length || selfOnly) return;
                setConfirmSend(false);
                setFinished(true);
              }}
            />
          </>
        }
      >
        <p>This completes only the local preview. No request or email is sent.</p>
      </Dialog>
      <Dialog
        title="Confirm change"
        open={removal !== null}
        onClose={() => setRemoval(null)}
        footer={
          <>
            <Button label="Keep" variant="secondary" onClick={() => setRemoval(null)} />
            <Button label="Apply change" onClick={applyRemoval} />
          </>
        }
      >
        <p>
          {removal ? draft.fields.filter((field) => affected(field, removal)).length : 0} assigned
          fields affected.
        </p>
        {removal && removal.kind !== 'file' ? (
          <Field label="Affected fields">
            {(attributes) => (
              <Select<string>
                id={attributes.id}
                aria-label="Affected fields"
                popupRender={labelSelectPopup('Affected fields')}
                className="mudra-field-control mudra-antd-field"
                virtual={false}
                value={reassign || 'remove'}
                options={[
                  { value: 'remove', label: 'Remove affected fields' },
                  ...draft.recipients
                    .filter((row) => row.id !== removal.id && row.role === 'signer')
                    .map((row) => ({ value: row.id, label: 'Reassign to ' + row.name })),
                ]}
                onChange={(value) => setReassign(value === 'remove' ? '' : value)}
              />
            )}
          </Field>
        ) : (
          <p>Removing the file also removes fields on its pages.</p>
        )}
      </Dialog>
    </div>
  );
}
