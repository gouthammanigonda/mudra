import { useState } from 'react';
import {
  Button,
  Icon,
  Notice,
  StatusIndicator,
  Textarea,
  TextInput,
  Typography,
} from '../../../shared/ui';
import { totals, type LocalDraft } from '../model/localDraft';

function RecipientSummary({ draft }: { draft: LocalDraft }) {
  return (
    <div className="mudra-local-send-recipients">
      {draft.recipients.map((recipient) => (
        <div className="mudra-local-send-recipient" key={recipient.id}>
          <span className="mudra-local-send-avatar" aria-hidden="true">
            {recipient.name
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((word) => word[0]?.toUpperCase())
              .join('')}
          </span>
          <div>
            <strong>{recipient.name}</strong>
            <Typography as="p" role="metadata">
              {recipient.email}
            </Typography>
          </div>
          <StatusIndicator
            label={recipient.role === 'signer' ? 'Signer' : 'Viewer'}
            tone={recipient.role === 'signer' ? 'info' : 'neutral'}
          />
        </div>
      ))}
    </div>
  );
}

export function LocalSendRequest({
  draft,
  errors,
  onTitle,
  onMessage,
  onEditRecipients,
  onBack,
  onSend,
}: {
  draft: LocalDraft;
  errors: readonly string[];
  onTitle: (title: string) => void;
  onMessage: (message: string) => void;
  onEditRecipients: () => void;
  onBack: () => void;
  onSend: () => void;
}) {
  const sum = totals(draft.files);
  return (
    <section className="mudra-local-review" aria-label="Send request">
      <header>
        <Typography as="h1" role="page-title">
          Send your request
        </Typography>
        <Typography as="p" role="supporting">
          Add a clear title and a personal message for your recipients.
        </Typography>
      </header>
      <div className="mudra-local-review-columns">
        <section className="mudra-local-panel" aria-label="Request details">
          <Typography as="h2" role="section-title">
            Request details
          </Typography>
          <form
            className="mudra-local-send-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!errors.length) onSend();
            }}
          >
            <TextInput
              label="Document title"
              value={draft.title}
              placeholder="Service agreement"
              required
              maxLength={120}
              onValueChange={onTitle}
            />
            <Textarea
              label="Message (optional)"
              value={draft.message}
              maxLength={1000}
              placeholder="Please review and sign this document."
              onValueChange={onMessage}
            />
            <Notice
              tone="info"
              title="Parallel signing"
              message="After activation, all signers can access their assigned fields at the same time."
            />
            {errors.length > 0 && (
              <ul aria-label="Request validation">
                {errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            )}
            <Button label="Send request" type="submit" disabled={errors.length > 0} />
          </form>
        </section>
        <section className="mudra-local-panel" aria-label="Review summary">
          <Typography as="h2" role="section-title">
            Review summary
          </Typography>
          <div className="mudra-local-send-file">
            <span className="mudra-dashboard-file-icon" aria-hidden="true">
              <Icon name="file" size={20} />
            </span>
            <div>
              <strong>{draft.title.trim() || 'Untitled document'}</strong>
              <Typography as="p" role="metadata">
                {draft.files.length} PDF files · {sum.pages} pages · {draft.fields.length} fields
              </Typography>
            </div>
          </div>
          <Typography as="h3" role="card-title">
            Recipients
          </Typography>
          <RecipientSummary draft={draft} />
          <Typography as="p" role="metadata">
            Signing requests are valid for 14 days after real activation. No expiry has started in
            this preview.
          </Typography>
          <Button label="Edit recipients" variant="secondary" onClick={onEditRecipients} />
        </section>
      </div>
      <div className="mudra-upload-screen-footer">
        <Button label="Back to preparation" variant="secondary" onClick={onBack} />
      </div>
    </section>
  );
}

/** Local receipt only; never presents server activation or invitation delivery as successful. */
export function LocalSendCompletion({ draft, onExit }: { draft: LocalDraft; onExit: () => void }) {
  const [showSummary, setShowSummary] = useState(false);
  const sum = totals(draft.files);
  return (
    <div className="mudra-local-completion">
      <header className="mudra-local-completion-header">
        <span className="mudra-preparation-wordmark">
          mudra<span>.</span>
        </span>
        <strong>Request preview</strong>
        <Button label="Back to documents" variant="secondary" onClick={onExit} />
      </header>
      <main className="mudra-upload-screen-main">
        <section
          className="mudra-local-panel mudra-local-completion-card"
          aria-label="Local request receipt"
        >
          <div className="mudra-local-completion-stamp" aria-hidden="true">
            <Icon name="check" size={24} />
          </div>
          <Typography as="h1" role="page-title">
            Request sent — preview
          </Typography>
          <Typography as="p" role="supporting">
            No request was activated and no email was sent.
          </Typography>
          <div className="mudra-local-completion-receipt">
            <strong>{draft.title}</strong>
            <Typography as="p" role="metadata">
              {draft.recipients.length} recipients · {draft.files.length} files · {sum.pages} pages
            </Typography>
            <StatusIndicator label="Local preview complete" tone="success" icon="check" />
            <Typography as="p" role="metadata">
              Invitations not sent
            </Typography>
          </div>
          <div className="mudra-local-tools mudra-local-completion-actions">
            <Button
              label={showSummary ? 'Hide preview summary' : 'View preview summary'}
              aria-expanded={showSummary}
              onClick={() => setShowSummary((old) => !old)}
            />
            <Button label="Return to preparation list" variant="secondary" onClick={onExit} />
          </div>
          {showSummary && (
            <section
              className="mudra-local-completion-receipt"
              aria-label="Preview recipient summary"
            >
              <Typography as="h2" role="section-title">
                Recipients
              </Typography>
              <RecipientSummary draft={draft} />
            </section>
          )}
        </section>
      </main>
    </div>
  );
}
