import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import type { AccountAuthorityScope } from './account-authority.js';
import { createDeletionCodeProof } from './deletion-confirmation.js';
import type { SessionIdentity } from './session-activity.js';

const exactUser = 'user_id = ? AND BINARY user_id = BINARY ?';
const exactChallenge = exactUser + ' AND challenge_id = ?';
type Connection = AccountAuthorityScope['connection'];

function userScope(userId: string) {
  return [userId, userId];
}

function utc(ms: number) {
  return new Date(ms).toISOString().slice(0, -1).replace('T', ' ');
}

async function databaseNow(connection: Connection): Promise<number> {
  const [rows] = await connection.execute<RowDataPacket[]>(
    "SELECT TIMESTAMPDIFF(MICROSECOND, '1970-01-01', UTC_TIMESTAMP(3)) DIV 1000 AS now_ms",
  );
  const now = Number(rows[0]?.now_ms);
  if (rows.length !== 1 || !Number.isSafeInteger(now) || now <= 0)
    throw new Error('Deletion challenge clock unavailable');
  return now;
}

// Internal transaction-scoped persistence. Call only under the shared account
// authority lock, after checking the current session and credential eligibility.
// No external email or rate-admission calls may run inside these methods.
export function createDeletionChallengeStore(key: Buffer) {
  const proof = createDeletionCodeProof(key);

  async function issue(scope: AccountAuthorityScope, identity: SessionIdentity) {
    const { connection } = scope;
    const { code, challenge } = proof.issue(identity, await databaseNow(connection));
    await connection.execute(
      'DELETE FROM identity_delete_challenge WHERE ' + exactUser,
      userScope(identity.userId),
    );
    const [inserted] = await connection.execute<ResultSetHeader>(
      `INSERT INTO identity_delete_challenge
        (user_id, session_id, challenge_id, code_digest, issued_at, expires_at, failed_attempts)
        VALUES (?, ?, ?, ?, ?, ?, 0)`,
      [
        identity.userId,
        identity.sessionId,
        challenge.challengeId,
        challenge.codeDigest,
        utc(challenge.issuedAtMs),
        utc(challenge.expiresAtMs),
      ],
    );
    if (inserted.affectedRows !== 1) throw new Error('Deletion challenge not persisted');
    // The caller sends the code only after the encompassing transaction commits.
    return { code, challengeId: challenge.challengeId };
  }

  // Use for a failed delivery or consumed proof. A delayed failure must not
  // invalidate a newer challenge issued for this account.
  async function invalidate(scope: AccountAuthorityScope, userId: string, challengeId: string) {
    await scope.connection.execute(
      'DELETE FROM identity_delete_challenge WHERE ' + exactChallenge,
      [...userScope(userId), challengeId],
    );
  }

  async function verifyAndConsume(
    scope: AccountAuthorityScope,
    identity: SessionIdentity,
    code: string,
  ): Promise<boolean> {
    const { connection } = scope;
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT user_id, session_id, challenge_id, code_digest, failed_attempts,
        TIMESTAMPDIFF(MICROSECOND, '1970-01-01', issued_at) DIV 1000 AS issued_ms,
        TIMESTAMPDIFF(MICROSECOND, '1970-01-01', expires_at) DIV 1000 AS expires_ms
       FROM identity_delete_challenge WHERE ${exactUser} FOR UPDATE`,
      userScope(identity.userId),
    );
    if (rows.length !== 1) return false;
    const row = rows[0]!;
    const challenge = {
      userId: row.user_id as string,
      sessionId: row.session_id as string,
      challengeId: row.challenge_id as string,
      codeDigest: row.code_digest as Buffer,
      issuedAtMs: Number(row.issued_ms),
      expiresAtMs: Number(row.expires_ms),
      failedAttempts: Number(row.failed_attempts),
    };
    const result = proof.check(identity, challenge, code, await databaseNow(connection));
    if (result === 'unavailable') return false;
    if (result === 'incorrect') {
      const [updated] = await connection.execute<ResultSetHeader>(
        'UPDATE identity_delete_challenge SET failed_attempts = failed_attempts + 1 WHERE ' +
          exactChallenge +
          ' AND failed_attempts = ?',
        [...userScope(identity.userId), challenge.challengeId, challenge.failedAttempts],
      );
      if (updated.affectedRows !== 1) throw new Error('Deletion attempt not persisted');
      return false;
    }
    // Caller must consume only as part of the same transaction as fence creation.
    const [removed] = await connection.execute<ResultSetHeader>(
      'DELETE FROM identity_delete_challenge WHERE ' + exactChallenge,
      [...userScope(identity.userId), challenge.challengeId],
    );
    if (removed.affectedRows !== 1) throw new Error('Deletion proof not consumed');
    return true;
  }

  return { issue, invalidate, verifyAndConsume };
}
