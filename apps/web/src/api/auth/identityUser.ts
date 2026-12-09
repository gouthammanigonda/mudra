import { ApiError, isRecord } from '../ApiError';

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
