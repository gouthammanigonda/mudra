import type { ReactNode } from 'react';
import { Button, Notice, Typography } from '../ui';
import './signing-patterns.scss';

export type ReviewItem = {
  id: string;
  label: string;
  value: ReactNode;
  issue?: string;
};

type ReviewProps = {
  mode: 'sign' | 'send';
  items: readonly ReviewItem[];
  canFinish: boolean;
  pending?: boolean;
  previewOnly?: boolean;
  onEdit: (id: string) => void;
  onBack: () => void;
  onFinish: () => void;
};

export function SigningReview({
  mode,
  items,
  canFinish,
  pending = false,
  previewOnly = false,
  onEdit,
  onBack,
  onFinish,
}: ReviewProps) {
  const hasIssues = items.some((item) => Boolean(item.issue));
  const finishLabel = previewOnly ? 'Finish local preview' : mode === 'sign' ? 'Finish signing' : 'Send request';

  return (
    <section className="mudra-signing-panel" aria-label="Review">
      <Typography as="h3" role="card-title">
        {mode === 'sign' ? 'Review your fields' : 'Review your request'}
      </Typography>
      {hasIssues && (
        <Notice
          title="Review required"
          message="Resolve the listed issues before continuing."
          tone="warning"
        />
      )}
      <ul className="mudra-signing-list" role="list">
        {items.map((item) => (
          <li key={item.id} className="mudra-review-row">
            <div>
              <strong>{item.label}</strong>
              <div>{item.value}</div>
              {item.issue && <p className="mudra-mark-error">{item.issue}</p>}
            </div>
            <Button
              label={'Edit ' + item.label}
              variant="secondary"
              disabled={pending}
              onClick={() => onEdit(item.id)}
            />
          </li>
        ))}
      </ul>
      <p>
        {previewOnly ? 'Finishing ends only this local preview.' : mode === 'sign'
          ? 'Your fields will be locked after submission.'
          : 'Review the request before sending.'}
      </p>
      <div className="mudra-signing-actions">
        <Button label="Back" variant="secondary" disabled={pending} onClick={onBack} />
        <Button
          label={finishLabel}
          {...(pending ? { pendingLabel: 'Submitting…' } : {})}
          disabled={!canFinish || hasIssues}
          onClick={onFinish}
        />
      </div>
    </section>
  );
}

export type SubmissionState = 'waiting' | 'finalizing' | 'unavailable' | 'completed';

const stateMessage: Record<SubmissionState, string> = {
  waiting: 'Waiting for remaining signers.',
  finalizing: 'Preparing final PDF.',
  unavailable: 'Final PDF temporarily unavailable. Your submitted values are retained.',
  completed: 'Completed.',
};

type StatusProps = {
  state: SubmissionState;
  onRefresh?: () => void;
  onReviewSubmitted?: () => void;
  onViewFinal?: () => void;
  onDownloadFinal?: () => void;
};

// Render only confirmed caller states; progress alone never means submitted.
export function SubmissionStatus({
  state,
  onRefresh,
  onReviewSubmitted,
  onViewFinal,
  onDownloadFinal,
}: StatusProps) {
  return (
    <section className="mudra-signing-panel" aria-label="Submission status">
      <Notice
        title="Signature submitted"
        message={stateMessage[state]}
        tone={state === 'unavailable' ? 'warning' : 'success'}
      />
      <div className="mudra-signing-actions">
        {state !== 'completed' && onRefresh && (
          <Button label="Refresh status" variant="secondary" onClick={onRefresh} />
        )}
        {state !== 'completed' && onReviewSubmitted && (
          <Button
            label="Review my submitted fields"
            variant="secondary"
            onClick={onReviewSubmitted}
          />
        )}
        {state === 'completed' && onViewFinal && (
          <Button label="View final PDF" variant="secondary" onClick={onViewFinal} />
        )}
        {state === 'completed' && onDownloadFinal && (
          <Button label="Download final PDF" onClick={onDownloadFinal} />
        )}
      </div>
    </section>
  );
}
