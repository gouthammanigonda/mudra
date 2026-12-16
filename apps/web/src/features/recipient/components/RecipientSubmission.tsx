import { Button, Icon, Notice, StatusIndicator, Typography } from '../../../shared/ui';
import { SubmissionStatus } from '../../../shared/pdf/SigningReview';
import type { SubmissionState } from '../../../shared/pdf/SigningReview';
import './recipient-access.scss';

/** Caller-confirmed presentation state, not a wire DTO or authorization decision. */
export type SubmittedDocumentState =
  | { kind: 'waiting' | 'finalizing' | 'unavailable'; canReview: boolean }
  | { kind: 'completed'; finalAccess: 'authorized' | 'separate-link-required' };

type Props = {
  state: SubmittedDocumentState;
  refresh: 'idle' | 'checking' | 'failed';
  onRefresh: () => void;
  onReviewSubmitted: () => void;
  onViewFinal: () => void;
  onDownloadFinal: () => void;
  onExit: () => void;
  exitLabel: 'Exit' | 'Back to received documents' | 'Back to document details';
};

const titles: Record<SubmissionState, string> = {
  waiting: 'Waiting for remaining signers',
  finalizing: 'Preparing final PDF',
  unavailable: 'Final PDF temporarily unavailable',
  completed: 'Completed',
};

/** UI-020: mount only within currently authorized, confirmed submission context.
 * Refresh scheduling, artifact authorization and binary downloads belong to the future API caller. */
export function RecipientSubmission({
  state,
  refresh,
  onRefresh,
  onReviewSubmitted,
  onViewFinal,
  onDownloadFinal,
  onExit,
  exitLabel,
}: Props) {
  const completed = state.kind === 'completed';
  const finalAllowed = completed && state.finalAccess === 'authorized' && refresh === 'idle';
  const reviewAllowed = !completed && state.canReview && refresh === 'idle';
  return (
    <div className="mudra-recipient-access">
      <header className="mudra-recipient-head">
        <div className="mudra-recipient-brand">
          <span className="mudra-recipient-wordmark">
            mudra<span>.</span>
          </span>
          <span>Signing submitted</span>
        </div>
        <StatusIndicator label="Submitted" tone="success" />
      </header>
      <main className="mudra-recipient-main">
        <section
          className="mudra-recipient-card mudra-recipient-confirmation"
          aria-label="Signing submitted"
        >
          <div className="mudra-recipient-stamp mudra-recipient-stamp--submitted">
            <Icon name="check" size={24} />
          </div>
          <Typography as="p" role="eyebrow">
            MUDRA / IMPRINT
          </Typography>
          <Typography as="h1" role="page-title">
            You’ve made your mark.
          </Typography>
          <Typography as="p" role="supporting">
            Your signature has been submitted. Your submitted values are locked.
          </Typography>
          <StatusIndicator
            label={titles[state.kind]}
            tone={completed ? 'success' : state.kind === 'unavailable' ? 'warning' : 'info'}
          />
          {state.kind === 'waiting' && (
            <p>We’ll let you know once all signers are finished and the final PDF is ready.</p>
          )}
          {state.kind === 'finalizing' && (
            <p>The document is being processed. No further signing action is needed.</p>
          )}
          {state.kind === 'unavailable' && (
            <Notice
              tone="warning"
              title="Recovery is handled by the document owner"
              message="Your submitted values are retained. You do not need to sign again."
            />
          )}
          {completed && state.finalAccess !== 'authorized' && (
            <Notice
              tone="info"
              title="Final access required"
              message="Check your completion email for the authorized final link, or contact the sender."
            />
          )}
          <SubmissionStatus
            state={state.kind}
            {...(reviewAllowed ? { onReviewSubmitted } : {})}
            {...(finalAllowed ? { onViewFinal, onDownloadFinal } : {})}
          />
          {refresh === 'checking' && <p role="status">Checking current status and access…</p>}
          {refresh === 'failed' && (
            <Notice
              tone="warning"
              title="Status refresh failed"
              message="Try again to confirm the current status and access. Final document actions are unavailable until access is confirmed."
            />
          )}
          <div className="mudra-recipient-actions">
            {(!completed || refresh !== 'idle') && (
              <Button
                label="Refresh status"
                variant="secondary"
                disabled={refresh === 'checking'}
                onClick={onRefresh}
              />
            )}
            <Button label={exitLabel} variant="secondary" onClick={onExit} />
          </div>
        </section>
      </main>
    </div>
  );
}
