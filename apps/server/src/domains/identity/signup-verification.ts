import type { createAccountCsrf } from './account-csrf.js';
import type { createRecoveryRequest } from './recovery-request.js';

interface Config {
  origin: string;
  csrf: Pick<ReturnType<typeof createAccountCsrf>, 'bootstrap' | 'authorize'>;
  service: Pick<ReturnType<typeof createRecoveryRequest>, 'verification'>;
}

// Internal post-commit signup handoff only. Never accept a user ID or cookie from the
// browser for this operation: use the validated library response and its new cookies.
export function createSignupVerification(config: Config) {
  if (new URL(config.origin).origin !== config.origin || !config.origin.startsWith('https://')) {
    throw new Error('Invalid signup verification origin');
  }
  return async (
    user: { id: string; email: string; emailVerified: boolean },
    setCookies: string[],
    trustedIp: string,
  ): Promise<void> => {
    if (user.emailVerified || !setCookies.length) return;
    // Forward only the newly issued account cookie(s), not the incoming request cookies.
    // Better Auth remains responsible for cookie parsing and authentication.
    const cookie = setCookies
      .map((value) => value.split(';')[0] ?? '')
      .filter(Boolean)
      .join('; ');
    if (!cookie) return;
    const proof = await config.csrf.bootstrap(
      new Request(config.origin + '/api/auth/get-session', {
        headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
      }),
    );
    if (!proof) return;
    const request = new Request(config.origin + '/api/auth/verification/request', {
      method: 'POST',
      headers: { origin: config.origin, cookie, 'x-mudra-csrf': proof },
    });
    const authorization = await config.csrf.authorize(request);
    if (
      authorization.kind !== 'authorized' ||
      authorization.account.userId !== user.id ||
      authorization.account.email !== user.email ||
      authorization.account.emailVerified
    )
      return;
    // Initial delivery and resend share the same admission and bounded dispatcher.
    // A rate/capacity denial or provider failure cannot roll back the account.
    await config.service.verification(request, authorization.account, trustedIp);
  };
}
