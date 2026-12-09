import { ApiError, isRecord } from '../ApiError';
import { readData, requestJson } from '../apiClient';
import { decodeIdentityUser, type IdentityUser } from './identityUser';

export interface SignInInput {
  email: string;
  password: string;
}

// UI-001 / CORE-01–03. No session token is exposed to the browser code.
export function signIn(input: SignInInput): Promise<IdentityUser> {
  return requestJson(
    '/api/auth/sign-in/email',
    {
      method: 'POST',
      csrf: { kind: 'bootstrap' },
      json: { email: input.email, password: input.password },
    },
    (body) => {
      const data = readData(body);
      if (!isRecord(data)) throw new ApiError('INVALID_API_RESPONSE');
      return decodeIdentityUser(data.user);
    },
  );
}

// UI-001 / GA-03. The browser navigates only after this URL is validated.
export function startGoogleSignIn(): Promise<string> {
  return requestJson(
    '/api/auth/google/start',
    { method: 'POST', csrf: { kind: 'bootstrap' }, json: {} },
    (body) => {
      const data = readData(body);
      if (
        !isRecord(data) ||
        typeof data.authorizationUrl !== 'string' ||
        !data.authorizationUrl.startsWith('https://accounts.google.com/o/oauth2/v2/auth?')
      ) {
        throw new ApiError('INVALID_API_RESPONSE');
      }
      return data.authorizationUrl;
    },
  );
}
