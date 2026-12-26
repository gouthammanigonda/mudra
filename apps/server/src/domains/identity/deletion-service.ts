import type { Pool } from 'mysql2';
import { withAccountAuthority } from './account-authority.js';
import type { createDeletionAdmission } from './deletion-admission.js';
import type { createDeletionChallengeStore } from './deletion-challenge-store.js';
import type { accountDeletionRequestSchema } from './deletion-confirmation.js';
import { createDeletionPasswordProof, readDeletionEligibility } from './deletion-eligibility.js';
import { prepareDeletionFence } from './deletion-fence.js';
import type { createDeletionRecovery } from './deletion-recovery.js';
import type { IdentityConfig } from './identity.js';
import type { SessionIdentity } from './session-activity.js';
import type { z } from 'zod';

interface Config {
  pool: Pool;
  identity: IdentityConfig;
  admission: ReturnType<typeof createDeletionAdmission>;
  challenges: ReturnType<typeof createDeletionChallengeStore>;
  recovery: Pick<ReturnType<typeof createDeletionRecovery>, 'settleFence'>;
  sendCode: (email: string, code: string) => Promise<void>;
}

type Limited = { kind: 'limited'; retryAfterSeconds: number };
type IssueOutcome = Limited | { kind: 'denied' | 'accepted' | 'unavailable' };
type DeleteOutcome =
  | Limited
  | { kind: 'denied' | 'conflict' | 'complete' | 'pending' | 'unconfirmed' };

export function createDeletionService(config: Config) {
  const provePassword = createDeletionPasswordProof(config.identity);

  async function issue(account: SessionIdentity, ip: string): Promise<IssueOutcome> {
    const eligible = await withAccountAuthority(
      config.pool,
      { userId: account.userId, session: account },
      (scope) => readDeletionEligibility(scope, account),
    );
    if (eligible.kind !== 'authorized' || eligible.value?.method !== 'emailCode')
      return { kind: 'denied' };
    const admission = await config.admission.reserveIssue(ip, account.userId);
    if (!admission.allowed)
      return { kind: 'limited', retryAfterSeconds: admission.retryAfterSeconds };
    const issued = await withAccountAuthority(
      config.pool,
      { userId: account.userId, session: account },
      async (scope) => {
        const current = await readDeletionEligibility(scope, account);
        if (current?.method !== 'emailCode') return null;
        const challenge = await config.challenges.issue(scope, account);
        return { ...challenge, email: current.email };
      },
    );
    if (issued.kind !== 'authorized' || !issued.value) {
      await admission.releaseOnSuccess?.();
      return { kind: 'denied' };
    }
    const { email, code, challengeId } = issued.value;
    try {
      // Never hold a database transaction across provider I/O.
      await config.sendCode(email, code);
    } catch {
      await withAccountAuthority(config.pool, { userId: account.userId }, (scope) =>
        config.challenges.invalidate(scope, account.userId, challengeId),
      );
      return { kind: 'unavailable' };
    }
    return { kind: 'accepted' };
  }

  async function remove(
    account: SessionIdentity,
    ip: string,
    cookie: string,
    input: z.infer<typeof accountDeletionRequestSchema>,
  ): Promise<DeleteOutcome> {
    const admission = await config.admission.reserveProof(ip, account.userId);
    if (!admission.allowed)
      return { kind: 'limited', retryAfterSeconds: admission.retryAfterSeconds };
    let proofAttempted = false;
    let matched = false;
    const intent = await prepareDeletionFence(config.pool, account, async (scope) => {
      proofAttempted = true;
      if (input.method === 'password') {
        matched = await provePassword(scope, account, cookie, input.currentPassword);
        return matched;
      }
      const eligible = await readDeletionEligibility(scope, account);
      if (eligible?.method !== 'emailCode') return false;
      matched = await config.challenges.verifyAndConsume(scope, account, input.code);
      return matched;
    });
    if (!intent) return { kind: !proofAttempted || matched ? 'conflict' : 'denied' };
    // A failed counter refund must never prevent settling a committed fence.
    try {
      await admission.releaseOnSuccess?.();
    } catch {
      // Retain capacity if the refund outcome is uncertain.
    }
    return { kind: await config.recovery.settleFence(intent) };
  }

  return { issue, remove };
}
