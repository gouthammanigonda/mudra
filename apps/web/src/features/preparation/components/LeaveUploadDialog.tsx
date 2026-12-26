import { Button, Dialog } from '../../../shared/ui';
import type { ExitDecision } from '../model/uploadExitGuard';

type Props = {
  decision: Extract<ExitDecision, { kind: 'confirm' }> | null;
  canRetryFailed: boolean;
  onStay: () => void;
  onRetryFailed: () => void;
  onDiscardAndLeave: () => void;
};

/** Explicit confirmation dialog protecting unconfirmed uploads and active operations on exit. */
export function LeaveUploadDialog({
  decision,
  canRetryFailed,
  onStay,
  onRetryFailed,
  onDiscardAndLeave,
}: Props) {
  return (
    <Dialog
      title={decision?.title ?? 'Leave with unconfirmed changes?'}
      open={decision !== null}
      onClose={onStay}
      footer={
        <>
          <Button label="Stay on page" variant="secondary" onClick={onStay} />
          {canRetryFailed && (
            <Button label="Retry failed" variant="secondary" onClick={onRetryFailed} />
          )}
          <Button label="Discard & leave" onClick={onDiscardAndLeave} />
        </>
      }
    >
      {decision && (
        <>
          <ul>
            {decision.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
          <p>
            {decision.confirmedCount > 0
              ? `${decision.confirmedCount} file${decision.confirmedCount === 1 ? '' : 's'} already confirmed on the server remain in your draft. Leaving cancels or discards only unconfirmed local work.`
              : 'No server draft has been confirmed yet. Leaving discards your local queue.'}
          </p>
        </>
      )}
    </Dialog>
  );
}
