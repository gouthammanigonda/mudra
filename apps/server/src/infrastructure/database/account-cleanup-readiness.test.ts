import { randomUUID } from 'node:crypto';
import { describe, expect, test, vi } from 'vitest';
import type { AccountAuthorityScope } from '../../domains/identity/account-authority.js';
import type { AccountDeletionIntent } from '../recovery/recovery-ledger.js';
import {
  composeCleanupReadiness,
  detectUnmountedReferenceTables,
  inspectAccountUploadReplayReadiness,
  unmountedReferenceTableNames,
} from './account-cleanup-readiness.js';

const intent: AccountDeletionIntent = {
  kind: 'account-deletion',
  accountId: randomUUID(),
  intentId: randomUUID(),
  preparedAt: '2026-12-22T00:00:00.000Z',
};
const scope = {} as AccountAuthorityScope;

describe('account cleanup readiness composition', () => {
  test('requires at least one participant', () => {
    expect(() => composeCleanupReadiness([])).toThrow(/At least one/);
  });

  test('returns true only when every participant returns strict true', async () => {
    const first = vi.fn(async () => true);
    const second = vi.fn(async () => true);
    const combined = composeCleanupReadiness([first, second]);
    expect(await combined(scope, intent)).toBe(true);
    expect(first).toHaveBeenCalledWith(scope, intent);
    expect(second).toHaveBeenCalledWith(scope, intent);
  });

  test('fails closed on false, non-boolean, thrown error or invalid intent', async () => {
    const second = vi.fn(async () => true);
    expect(await composeCleanupReadiness([async () => false, second])(scope, intent)).toBe(false);
    expect(second).not.toHaveBeenCalled();

    expect(
      await composeCleanupReadiness([async () => 1 as unknown as boolean, second])(scope, intent),
    ).toBe(false);

    expect(
      await composeCleanupReadiness([
        async () => {
          throw new Error('Synthetic readiness failure');
        },
        second,
      ])(scope, intent),
    ).toBe(false);

    await expect(
      composeCleanupReadiness([async () => true])(scope, {
        ...intent,
        intentId: 'not-a-uuid',
      }),
    ).rejects.toThrow();

    await expect(
      composeCleanupReadiness([async () => true])(scope, {
        ...intent,
        intentId: intent.intentId.toUpperCase(),
      }),
    ).rejects.toThrow();
  });

  test('rejects malformed intent and empty retained upload keys before DB locks', async () => {
    await expect(
      inspectAccountUploadReplayReadiness(
        scope,
        { ...intent, intentId: intent.intentId.toUpperCase() },
        [{ scopeDigest: () => 'a'.repeat(64) }],
      ),
    ).rejects.toThrow();

    await expect(inspectAccountUploadReplayReadiness(scope, intent, [])).rejects.toThrow(
      /Upload replay scope inventory unavailable/,
    );
  });

  test('flags every uncovered schema reference table present in the database', () => {
    expect(detectUnmountedReferenceTables(['document', 'storage_object', 'job'])).toEqual([]);
    expect(
      detectUnmountedReferenceTables([
        'document',
        'custom_theme',
        'theme_preference',
        'final_artifact',
      ]),
    ).toEqual(['final_artifact', 'custom_theme', 'theme_preference']);
    expect(
      detectUnmountedReferenceTables(unmountedReferenceTableNames, [
        'custom_theme',
        'theme_preference',
      ]),
    ).toEqual([
      'recipient',
      'radio_group',
      'field',
      'recipient_grant',
      'recipient_session',
      'signing_mark',
      'finalization_attempt',
      'final_artifact',
    ]);
  });
});
