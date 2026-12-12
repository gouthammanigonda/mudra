import { ApiError, isRecord } from '../ApiError';
import { readData, requestJson } from '../apiClient';
import { decodeIdentityUser, type IdentityUser } from './identityUser';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

// UI-002 / CORE-01–03. Confirmation is a local form check, not an API field.
export function registerAccount(input: RegisterInput): Promise<IdentityUser> {
  return requestJson(
    '/api/auth/sign-up/email',
    {
      method: 'POST',
      csrf: { kind: 'bootstrap' },
      json: { name: input.name, email: input.email, password: input.password },
    },
    (body) => {
      const data = readData(body);
      if (!isRecord(data)) throw new ApiError('INVALID_API_RESPONSE');
      return decodeIdentityUser(data.user);
    },
  );
}
