import type { UploadQueueEntry } from './uploadQueueStore';

export type ExitRiskSnapshot = {
  entries: readonly UploadQueueEntry[];
  hasConfirmedDraft: boolean;
  inspecting: boolean;
  uploading: boolean;
  mutatingFiles: boolean;
  hasRevisionConflict: boolean;
  currentRevision: string | null;
  uncertainOutcome?: string | null;
};

export type ExitDecision =
  | { kind: 'allow'; reason: 'empty' | 'confirmed' }
  | {
      kind: 'confirm';
      title: string;
      reasons: readonly string[];
      confirmedCount: number;
      unconfirmedCount: number;
      retryableCount: number;
      hasInFlightOperation: boolean;
      hasRevisionConflict: boolean;
    };

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** Pure assessment of whether leaving UI-010 risks unconfirmed work or active operations. */
export function assessUploadExit(snapshot: ExitRiskSnapshot): ExitDecision {
  const confirmedCount = snapshot.entries.filter(
    (entry) => entry.serverFileId !== null && entry.state.kind === 'ready',
  ).length;
  const activeCount = snapshot.entries.filter(
    (entry) =>
      entry.state.kind === 'queued' ||
      entry.state.kind === 'uploading' ||
      entry.state.kind === 'processing',
  ).length;
  const retryableCount = snapshot.entries.filter(
    (entry) =>
      entry.serverFileId === null &&
      (entry.state.kind === 'failed' || entry.state.kind === 'cancelled'),
  ).length;
  const unconfirmedCount = snapshot.entries.filter(
    (entry) => entry.serverFileId === null || entry.state.kind !== 'ready',
  ).length;
  const hasInFlightOperation =
    snapshot.inspecting || snapshot.uploading || snapshot.mutatingFiles || activeCount > 0;

  const reasons: string[] = [];
  if (snapshot.hasRevisionConflict) {
    reasons.push(
      snapshot.currentRevision
        ? `This draft changed on the server (revision ${snapshot.currentRevision}). Unconfirmed changes cannot be saved until refreshed.`
        : 'This draft changed on the server. Unconfirmed changes cannot be saved until refreshed.',
    );
  }
  if (snapshot.uncertainOutcome) {
    reasons.push(snapshot.uncertainOutcome);
  }
  if (snapshot.inspecting) {
    reasons.push('Local PDF inspection is still in progress.');
  }
  if (activeCount > 0 || snapshot.uploading) {
    reasons.push(
      activeCount > 0
        ? `${plural(activeCount, 'PDF upload')} still queued or in progress.`
        : 'An upload request is still in progress.',
    );
  }
  if (retryableCount > 0) {
    reasons.push(
      `${plural(retryableCount, 'file')} failed or cancelled and not saved to the server.`,
    );
  }
  if (snapshot.mutatingFiles) {
    reasons.push('A file reorder or removal request is still waiting for server confirmation.');
  }

  if (reasons.length === 0 && unconfirmedCount === 0) {
    return {
      kind: 'allow',
      reason: snapshot.entries.length === 0 ? 'empty' : 'confirmed',
    };
  }
  if (reasons.length === 0 && unconfirmedCount > 0) {
    reasons.push(`${plural(unconfirmedCount, 'file')} not yet confirmed on the server.`);
  }

  return {
    kind: 'confirm',
    title: snapshot.hasRevisionConflict
      ? 'Leave draft with conflict?'
      : snapshot.uncertainOutcome
        ? 'Leave draft needing reconciliation?'
        : 'Leave with unconfirmed changes?',
    reasons,
    confirmedCount,
    unconfirmedCount,
    retryableCount,
    hasInFlightOperation,
    hasRevisionConflict: snapshot.hasRevisionConflict,
  };
}
