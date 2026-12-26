import { describe, expect, test } from 'vitest';
import { assessUploadExit } from './uploadExitGuard';
import type { UploadQueueEntry } from './uploadQueueStore';

function entry(
  overrides: Partial<UploadQueueEntry> & Pick<UploadQueueEntry, 'id'>,
): UploadQueueEntry {
  return {
    name: `${overrides.id}.pdf`,
    bytes: 100,
    allowDuplicate: false,
    idempotencyKey: `idem-${overrides.id}-1234567890`,
    file: null,
    serverFileId: null,
    serverPages: null,
    state: { kind: 'ready' },
    ...overrides,
  };
}

describe('assessUploadExit', () => {
  test('allows exit immediately when queue is empty and no operations are active', () => {
    expect(
      assessUploadExit({
        entries: [],
        hasConfirmedDraft: false,
        inspecting: false,
        uploading: false,
        mutatingFiles: false,
        hasRevisionConflict: false,
        currentRevision: null,
      }),
    ).toEqual({ kind: 'allow', reason: 'empty' });
  });

  test('allows exit immediately when every file is server-confirmed and idle', () => {
    expect(
      assessUploadExit({
        entries: [
          entry({ id: 'a', serverFileId: 'srv-a', state: { kind: 'ready' } }),
          entry({ id: 'b', serverFileId: 'srv-b', state: { kind: 'ready' } }),
        ],
        hasConfirmedDraft: true,
        inspecting: false,
        uploading: false,
        mutatingFiles: false,
        hasRevisionConflict: false,
        currentRevision: null,
      }),
    ).toEqual({ kind: 'allow', reason: 'confirmed' });
  });

  test('requires confirmation for partially uploaded drafts with confirmed and failed files', () => {
    const decision = assessUploadExit({
      entries: [
        entry({ id: 'a', serverFileId: 'srv-a', state: { kind: 'ready' } }),
        entry({ id: 'b', state: { kind: 'failed', message: 'Network error.' } }),
      ],
      hasConfirmedDraft: true,
      inspecting: false,
      uploading: false,
      mutatingFiles: false,
      hasRevisionConflict: false,
      currentRevision: null,
    });
    expect(decision.kind).toBe('confirm');
    if (decision.kind !== 'confirm') return;
    expect(decision.confirmedCount).toBe(1);
    expect(decision.unconfirmedCount).toBe(1);
    expect(decision.retryableCount).toBe(1);
    expect(decision.hasInFlightOperation).toBe(false);
    expect(decision.reasons.join(' ')).toContain('1 file failed or cancelled');
  });

  test('requires confirmation for active uploads, queued files and local inspection', () => {
    const decision = assessUploadExit({
      entries: [
        entry({ id: 'a', state: { kind: 'uploading', progress: 40 } }),
        entry({ id: 'b', state: { kind: 'queued' } }),
      ],
      hasConfirmedDraft: false,
      inspecting: true,
      uploading: true,
      mutatingFiles: false,
      hasRevisionConflict: false,
      currentRevision: null,
    });
    expect(decision.kind).toBe('confirm');
    if (decision.kind !== 'confirm') return;
    expect(decision.hasInFlightOperation).toBe(true);
    expect(decision.reasons).toEqual([
      'Local PDF inspection is still in progress.',
      '2 PDF uploads still queued or in progress.',
    ]);
  });

  test('requires confirmation for cancelled uploads without confirmed draft', () => {
    const decision = assessUploadExit({
      entries: [entry({ id: 'a', state: { kind: 'cancelled' } })],
      hasConfirmedDraft: false,
      inspecting: false,
      uploading: false,
      mutatingFiles: false,
      hasRevisionConflict: false,
      currentRevision: null,
    });
    expect(decision.kind).toBe('confirm');
    if (decision.kind !== 'confirm') return;
    expect(decision.confirmedCount).toBe(0);
    expect(decision.retryableCount).toBe(1);
  });

  test('requires confirmation for pending reorder or removal requests', () => {
    const decision = assessUploadExit({
      entries: [entry({ id: 'a', serverFileId: 'srv-a', state: { kind: 'ready' } })],
      hasConfirmedDraft: true,
      inspecting: false,
      uploading: false,
      mutatingFiles: true,
      hasRevisionConflict: false,
      currentRevision: null,
    });
    expect(decision.kind).toBe('confirm');
    if (decision.kind !== 'confirm') return;
    expect(decision.hasInFlightOperation).toBe(true);
    expect(decision.reasons).toEqual([
      'A file reorder or removal request is still waiting for server confirmation.',
    ]);
  });

  test('requires confirmation for revision conflicts with and without currentRevision', () => {
    const withRev = assessUploadExit({
      entries: [entry({ id: 'a', serverFileId: 'srv-a', state: { kind: 'ready' } })],
      hasConfirmedDraft: true,
      inspecting: false,
      uploading: false,
      mutatingFiles: false,
      hasRevisionConflict: true,
      currentRevision: '9',
    });
    expect(withRev.kind).toBe('confirm');
    if (withRev.kind === 'confirm') {
      expect(withRev.title).toBe('Leave draft with conflict?');
      expect(withRev.hasRevisionConflict).toBe(true);
      expect(withRev.reasons[0]).toContain('revision 9');
    }

    const withoutRev = assessUploadExit({
      entries: [entry({ id: 'a', serverFileId: 'srv-a', state: { kind: 'ready' } })],
      hasConfirmedDraft: true,
      inspecting: false,
      uploading: false,
      mutatingFiles: false,
      hasRevisionConflict: true,
      currentRevision: null,
    });
    expect(withoutRev.kind).toBe('confirm');
    if (withoutRev.kind === 'confirm') {
      expect(withoutRev.reasons[0]).toContain('changed on the server');
    }
  });

  test('requires confirmation when server outcome is uncertain and needs reconciliation', () => {
    const decision = assessUploadExit({
      entries: [entry({ id: 'a', serverFileId: 'srv-a', state: { kind: 'ready' } })],
      hasConfirmedDraft: true,
      inspecting: false,
      uploading: false,
      mutatingFiles: false,
      hasRevisionConflict: false,
      currentRevision: null,
      uncertainOutcome: 'Server confirmation for reordering was lost. Refresh to reconcile.',
    });
    expect(decision.kind).toBe('confirm');
    if (decision.kind !== 'confirm') return;
    expect(decision.title).toBe('Leave draft needing reconciliation?');
    expect(decision.reasons).toEqual([
      'Server confirmation for reordering was lost. Refresh to reconcile.',
    ]);
  });
});
