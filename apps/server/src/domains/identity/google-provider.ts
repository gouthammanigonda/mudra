import { verifyGoogleIdToken, type GoogleOptions } from 'better-auth/social-providers';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';

export interface GoogleCredentials {
  clientId: string;
  clientSecret: string;
}

const verifiedProfile = z.object({
  sub: z.string().min(1).max(255),
  email: z.email().max(254),
  email_verified: z.literal(true),
  name: z.string().min(1).max(120),
  hd: z.string().min(1).max(253).optional(),
});

// GA-01/02: verify the provider identity before any account resolution.
export function googleProvider(database: Pool, origin: string, credentials: GoogleCredentials): GoogleOptions {
  const { clientId, clientSecret } = credentials;
  if (
    !origin.startsWith('https://') ||
    !/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId) ||
    !clientSecret || clientSecret.trim() !== clientSecret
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
      if (!profile.success) return null;
      const { sub, email, name, hd } = profile.data;
      const normalizedEmail = email.toLowerCase();
      // A provider subject must not silently change or rebind the local mailbox.
      const [owners] = await database.execute<RowDataPacket[]>(
        "SELECT u.email, a.accountId FROM account a JOIN `user` u ON u.id=a.userId WHERE a.providerId='google' AND a.accountId=?",
        [sub],
      );
      if (
        owners.length > 1 ||
        (owners.length === 1 &&
          (owners[0]?.accountId !== sub || owners[0]?.email !== normalizedEmail))
      ) return null;
      const domain = normalizedEmail.slice(normalizedEmail.lastIndexOf('@') + 1);
      const authoritative = domain === 'gmail.com' || hd?.toLowerCase() === domain;
      return {
        user: { id: sub, email: normalizedEmail, name, emailVerified: authoritative },
        data: profile.data,
      };
    },
  };
}
