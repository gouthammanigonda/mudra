import type { Pool, RowDataPacket } from 'mysql2';
import { z } from 'zod';
import { hashPassword } from 'better-auth/crypto';
import { withAccountAuthority } from './account-authority.js';
import { createIdentity, type IdentityConfig } from './identity.js';

const loginInput = z.object({ email: z.email(), password: z.string() });
async function rejected(password: string) {
  // Keep password-hashing work for early denials; do not expose account existence
  // or allow the library to create a session for a fenced or newly registered user.
  await hashPassword(password);
  return Response.json({ code: 'INVALID_CREDENTIALS' }, { status: 401 });
}

// Only the validated credential login boundary calls this function. Resolve the
// candidate before taking the account lock, then recheck under that same lock.
export function createGuardedCredentialLogin(pool: Pool, identity: IdentityConfig) {
  return async (request: Request): Promise<Response> => {
    const input = loginInput.parse(await request.clone().json());
    const [users] = await identity.database.execute<RowDataPacket[]>(
      'SELECT id FROM `user` WHERE email = ?',
      [input.email],
    );
    // Never allow an unknown lookup to create a session: a concurrent
    // registration may have completed since the lookup.
    if (users.length !== 1 || typeof users[0]?.id !== 'string') return rejected(input.password);
    const userId = users[0].id;
    const result = await withAccountAuthority(pool, { userId }, async (scope) => {
      const [current] = await scope.connection.execute<RowDataPacket[]>(
        'SELECT email FROM `user` WHERE id = ? AND BINARY id = BINARY ? FOR UPDATE',
        [userId, userId],
      );
      if (current.length !== 1 || current[0]?.email !== input.email) {
        return rejected(input.password);
      }
      const response = await createIdentity(identity, scope).handler(request);
      if (!response.ok) return response;
      const responseSchema = z.object({ user: z.object({ id: z.string() }) });
      const data = responseSchema.parse(await response.clone().json());
      if (data.user.id !== userId) throw new Error('Guarded login account mismatch');
      return response;
    });
    return result.kind === 'authorized' ? result.value : rejected(input.password);
  };
}
