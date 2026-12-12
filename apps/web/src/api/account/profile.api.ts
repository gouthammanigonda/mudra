import { ApiError, isRecord } from '../ApiError';
import { readData, requestJson } from '../apiClient';

type SignInMethod = 'emailPassword' | 'google';

export interface AccountProfile {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  signInMethods: SignInMethod[];
  canChangePassword: boolean;
}

function isSignInMethod(value: unknown): value is SignInMethod {
  return value === 'emailPassword' || value === 'google';
}

function decodeProfile(body: unknown): AccountProfile {
  const data = readData(body);
  if (
    !isRecord(data) ||
    typeof data.id !== 'string' ||
    typeof data.name !== 'string' ||
    typeof data.email !== 'string' ||
    typeof data.emailVerified !== 'boolean' ||
    !Array.isArray(data.signInMethods) ||
    !data.signInMethods.every(isSignInMethod) ||
    typeof data.canChangePassword !== 'boolean'
  ) {
    throw new ApiError('INVALID_API_RESPONSE');
  }
  return {
    id: data.id,
    name: data.name,
    email: data.email,
    emailVerified: data.emailVerified,
    signInMethods: data.signInMethods,
    canChangePassword: data.canChangePassword,
  };
}

export function getProfile(signal: AbortSignal): Promise<AccountProfile> {
  return requestJson('/api/v1/me', { signal }, decodeProfile);
}

export function updateProfileName(name: string, csrfToken: string): Promise<AccountProfile> {
  return requestJson(
    '/api/v1/me',
    {
      method: 'PATCH',
      csrf: { kind: 'session', token: csrfToken },
      json: { name },
    },
    decodeProfile,
  );
}
