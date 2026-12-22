import { z } from 'zod';
import type {
  CleanupAttempt,
  createSettlementWorker,
  SettlementClaim,
} from './object-settlement.js';

const selection = z.strictObject({
  intentId: z.uuidv4(),
  jobId: z.uuidv4(),
  owner: z.string().min(1).max(80),
});

type ClaimedSettlement = { attempt: CleanupAttempt; claim: SettlementClaim };

export function createSettlementJobRunner(
  claimJob: (intentId: string, jobId: string, owner: string) => Promise<ClaimedSettlement | null>,
  settle: ReturnType<typeof createSettlementWorker>,
) {
  return async (
    candidate: unknown,
    signal: AbortSignal,
  ): Promise<'pending' | 'absence-recorded'> => {
    try {
      const { intentId, jobId, owner } = selection.parse(candidate);
      signal.throwIfAborted();
      const claimed = await claimJob(intentId, jobId, owner);
      signal.throwIfAborted();
      if (
        !claimed ||
        claimed.attempt.attemptId !== jobId ||
        claimed.attempt.intent.intentId !== intentId ||
        claimed.claim.jobId !== jobId ||
        claimed.claim.owner !== owner
      ) {
        return 'pending';
      }
      return await settle(claimed.attempt, claimed.claim, signal);
    } catch {
      // An ambiguous claim can be recovered only through the existing lease protocol.
      return 'pending';
    }
  };
}
