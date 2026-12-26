import { useState } from 'react';
import { Typography } from '../../../shared/ui';
import {
  ActivityTimeline,
  DashboardSummary,
  RecipientEditor,
  RecipientProgress,
  type RecipientDraft,
} from './DocumentPatterns';

export function DocumentExamples({
  variant = 'all',
}: {
  variant?:
    | 'all'
    | 'recipients'
    | 'recipient-error'
    | 'recipient-disabled'
    | 'summary'
    | 'summary-empty'
    | 'timeline'
    | 'timeline-empty';
}) {
  const [recipient, setRecipient] = useState<RecipientDraft>({
    id: 'sample',
    name: 'Alex Morgan',
    email: 'alex@example.com',
    role: 'signer',
  });
  const [message, setMessage] = useState('');
  return (
    <>
      {['all', 'recipients', 'recipient-error', 'recipient-disabled'].includes(variant) && (
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-25 Recipients
          </Typography>
          <RecipientEditor
            recipient={recipient}
            label="Recipient 1"
            assignment="No assigned fields"
            disabled={variant === 'recipient-disabled'}
            {...(variant === 'recipient-error'
              ? { errors: { email: 'Enter a valid email address.' } }
              : {})}
            onNameChange={(name) => setRecipient((old) => ({ ...old, name }))}
            onEmailChange={(email) => setRecipient((old) => ({ ...old, email }))}
            onRoleRequest={(role) => setRecipient((old) => ({ ...old, role }))}
            onRemoveRequest={() => setMessage('Removal requested; feature confirmation required.')}
          />
          <RecipientProgress
            name="Alex Morgan"
            email="alex@example.com"
            role="signer"
            progress="Pending"
            delivery="Delivery failed"
            deliveryFailed
            onResendRequest={() => setMessage('Resend requested.')}
          />
          <RecipientProgress
            name="Sam Lee"
            email="sam@example.com"
            role="viewer"
            progress="Viewed"
            delivery="Provider accepted"
          />
        </section>
      )}
      {['all', 'summary', 'summary-empty'].includes(variant) && (
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-26 Dashboard summary
          </Typography>
          <DashboardSummary
            counts={
              variant === 'summary-empty'
                ? { actionRequired: 0, drafts: 0, active: 0, completed: 0 }
                : { actionRequired: 2, drafts: 4, active: 7, completed: 12 }
            }
            onSelect={(key) => setMessage('Filter requested: ' + key)}
          />
        </section>
      )}
      {['all', 'timeline', 'timeline-empty'].includes(variant) && (
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-27 Activity timeline
          </Typography>
          {variant !== 'timeline-empty' && (
            <ActivityTimeline
              entries={[
                {
                  id: '3',
                  summary: 'Alex signed',
                  actorLabel: 'Alex Morgan · Signer',
                  occurredAt: '2026-12-08T05:12:00Z',
                  timeLabel: 'Today, 10:42',
                },
                {
                  id: '2',
                  summary: 'Sam viewed the document',
                  actorLabel: 'Sam Lee · Viewer',
                  occurredAt: '2026-12-08T03:45:00Z',
                  timeLabel: 'Today, 09:15',
                },
                {
                  id: '1',
                  summary: 'Request sent',
                  actorLabel: 'Document owner',
                  occurredAt: '2026-12-07T10:50:00Z',
                  timeLabel: 'Yesterday, 16:20',
                },
              ]}
            />
          )}
          {(variant === 'all' || variant === 'timeline-empty') && <ActivityTimeline entries={[]} />}
        </section>
      )}
      <p role="status">{message}</p>
    </>
  );
}
