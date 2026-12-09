import { ApiError, isRecord } from '../../../shared/api/ApiError';
import { readData, requestJson } from '../../../shared/api/requestJson';

export interface SignInInput {
  email: string;
  password: string;
}

export interface IdentityUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
}

export function decodeIdentityUser(value: unknown): IdentityUser {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.email !== 'string' ||
    typeof value.emailVerified !== 'boolean'
  ) {
    throw new ApiError('INVALID_API_RESPONSE');
  }
  return { id: value.id, name: value.name, email: value.email, emailVerified: value.emailVerified };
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
