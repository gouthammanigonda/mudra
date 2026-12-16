import { verifyGoogleIdToken, type GoogleOptions } from 'better-auth/social-providers';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';

export interface GoogleCredentials {
  clientId: string;
  clientSecret: string;
}

const verifiedProfile = z.object({
  sub: z.string().regex(/^[!-~]{1,255}$/),
  iss: z.enum(['https://accounts.google.com', 'accounts.google.com']),
  aud: z.string(),
  azp: z.string().optional(),
  exp: z.number().int().positive(),
  iat: z.number().int().positive(),
  email: z.email().max(254),
  email_verified: z.literal(true),
  name: z.string().min(1).max(120),
  family_name: z.string().optional(),
  given_name: z.string().optional(),
  picture: z.string().optional(),
  hd: z.string().min(1).max(253).optional(),
});

function hasDuplicateClaims(token: string): boolean {
  const payload = Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8');
  const keys = new Set<string>();
  let depth = 0;
  // The library has verified the signature and parsed the JSON. Check its top-level keys.
  for (const match of payload.matchAll(/"(?:[^"\\]|\\.)*"|[{}[\]]/gs)) {
    const value = match[0];
    if (value === '{' || value === '[') depth++;
    if (value === '}' || value === ']') depth--;
    if (depth !== 1 || !value.startsWith('"')) continue;
    if (payload.slice(match.index + value.length).trimStart()[0] !== ':') continue;
    const key = JSON.parse(value) as string;
    if (keys.has(key)) return true;
    keys.add(key);
  }
  return false;
}

// GA-01/02: verify the provider identity before any account resolution.
export function googleProvider(
  database: Pick<Pool, 'execute'>,
  origin: string,
  credentials: GoogleCredentials,
  lockAccounts?: () => Promise<void>,
  checkLink?: (identity: { subject: string; email: string; ownerId?: string }) => Promise<boolean>,
  checkAccountAuthority?: (userId: string) => Promise<boolean>,
): GoogleOptions {
  const { clientId, clientSecret } = credentials;
  if (
    !origin.startsWith('https://') ||
    !/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId) ||
    !clientSecret ||
    clientSecret.trim() !== clientSecret
  ) {
    throw new Error('Invalid Google identity configuration');
  }

  return {
    clientId,
    clientSecret,
    redirectURI: origin + '/api/auth/callback/google',
    disableIdTokenSignIn: true,
    accessType: 'online',
    includeGrantedScopes: false,
    overrideUserInfoOnSignIn: false,
    async getUserInfo(tokens) {
      if (!tokens.idToken) return null;
      const claims = await verifyGoogleIdToken({ token: tokens.idToken, audience: clientId });
      const profile = verifiedProfile.safeParse(claims);
      if (!profile.success || hasDuplicateClaims(tokens.idToken)) return null;
      const { sub, email, name, hd, aud, azp, exp, iat } = profile.data;
      if (aud !== clientId || (azp !== undefined && azp !== clientId) || exp <= iat) return null;
      const normalizedEmail = email.toLowerCase();
      // Serialize account resolution after the provider exchange, when the lock is needed.
      await lockAccounts?.();
      // A provider subject must not silently change or rebind the local mailbox.
      const [owners] = await database.execute<RowDataPacket[]>(
        "SELECT u.id, u.email, u.emailVerified, a.accountId FROM account a JOIN `user` u ON u.id=a.userId WHERE a.providerId='google' AND a.accountId=?",
        [sub],
      );
      if (
        owners.length > 1 ||
        (owners.length === 1 &&
          (owners[0]?.accountId !== sub || owners[0]?.email !== normalizedEmail))
      )
        return null;
      if (checkAccountAuthority && owners.length === 1) {
        const ownerId = owners[0]?.id;
        if (typeof ownerId !== 'string' || !(await checkAccountAuthority(ownerId))) return null;
      }
      if (
        checkLink &&
        !(await checkLink({
          subject: sub,
          email: normalizedEmail,
          ...(typeof owners[0]?.id === 'string' ? { ownerId: owners[0].id } : {}),
        }))
      )
        return null;
      const domain = normalizedEmail.slice(normalizedEmail.lastIndexOf('@') + 1);
      const authoritative = domain === 'gmail.com' || hd?.toLowerCase() === domain;
      return {
        user: {
          email: normalizedEmail,
          name,
          emailVerified: checkLink
            ? true
            : owners.length === 1
              ? Boolean(owners[0]?.emailVerified)
              : authoritative,
        },
        data: {
          ...profile.data,
          azp: azp ?? clientId,
          family_name: profile.data.family_name ?? '',
          given_name: profile.data.given_name ?? '',
          picture: profile.data.picture ?? '',
        },
      };
    },
  };
}
