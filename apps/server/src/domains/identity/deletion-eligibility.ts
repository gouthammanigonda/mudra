import type { RowDataPacket } from 'mysql2';
import { z } from 'zod';
import type { AccountAuthorityScope } from './account-authority.js';
import { createIdentity, type IdentityConfig } from './identity.js';
import type { SessionIdentity } from './session-activity.js';

const wrongPassword = z.object({ code: z.literal('INVALID_PASSWORD') });
const accountEmail = z.email();

// Call only while holding the shared account authority transaction. Do not
// trust sign-in methods or email supplied by the browser or an earlier read.
export async function readDeletionEligibility(
  scope: AccountAuthorityScope,
  account: SessionIdentity,
) {
  const exact = [account.userId, account.userId];
  const [users] = await scope.connection.execute<RowDataPacket[]>(
    'SELECT email FROM `user` WHERE id = ? AND BINARY id = BINARY ? FOR UPDATE',
    exact,
  );
  const email = accountEmail.safeParse(users[0]?.email);
  if (users.length !== 1 || !email.success) return null;
  const [accounts] = await scope.connection.execute<RowDataPacket[]>(
    `SELECT providerId, password IS NOT NULL AND LENGTH(password) > 0 AS has_password
     FROM account WHERE userId = ? AND BINARY userId = BINARY ? FOR UPDATE`,
    exact,
  );
  const credential = accounts.filter((row) => row.providerId === 'credential');
  const google = accounts.filter((row) => row.providerId === 'google');
  if (credential.length + google.length !== accounts.length || google.length > 1) return null;
  if (credential.length === 1 && Number(credential[0]?.has_password) === 1)
    return { method: 'password', email: email.data } as const;
  if (credential.length === 0 && google.length === 1 && Number(google[0]?.has_password) === 0)
    return { method: 'emailCode', email: email.data } as const;
  return null;
}

export function createDeletionPasswordProof(identity: IdentityConfig) {
  return async (
    scope: AccountAuthorityScope,
    account: SessionIdentity,
    cookie: string,
    password: string,
  ): Promise<boolean> => {
    const eligibility = await readDeletionEligibility(scope, account);
    if (eligibility?.method !== 'password' || !cookie) return false;
    const auth = createIdentity(identity, scope);
    const headers = new Headers({ cookie, origin: identity.origin });
    // Bind the library proof to the exact locked account and session.
    const session = await auth.api.getSession({ headers, asResponse: true });
    if (!session.ok) {
      if (session.status >= 500) throw new Error('Deletion session unavailable');
      return false;
    }
    const parsed = z
      .object({
        session: z.object({ id: z.string(), userId: z.string() }),
        user: z.object({ id: z.string() }),
      })
      .safeParse(await session.json());
    if (
      !parsed.success ||
      parsed.data.session.id !== account.sessionId ||
      parsed.data.session.userId !== account.userId ||
      parsed.data.user.id !== account.userId
    )
      return false;
    const proof = await auth.api.verifyPassword({
      body: { password },
      headers,
      asResponse: true,
    });
    if (proof.ok) return true;
    if (
      (proof.status === 400 || proof.status === 401) &&
      wrongPassword.safeParse(await proof.json()).success
    )
      return false;
    throw new Error('Deletion password proof unavailable');
  };
}
