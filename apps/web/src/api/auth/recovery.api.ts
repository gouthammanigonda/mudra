import { ApiError, isRecord } from '../ApiError';
import { readData, requestJson } from '../apiClient';

function accepted(body: unknown): void {
  const data = readData(body);
  if (!isRecord(data) || data.accepted !== true) throw new ApiError('INVALID_API_RESPONSE');
}

export function confirmed(body: unknown): void {
  const data = readData(body);
  if (!isRecord(data) || data.success !== true) throw new ApiError('INVALID_API_RESPONSE');
}

export function requestPasswordReset(email: string): Promise<void> {
  return requestJson(
    '/api/auth/recovery/request',
    {
      method: 'POST',
      csrf: { kind: 'bootstrap' },
      json: { email },
    },
    accepted,
  );
}

export function resetPassword(token: string, newPassword: string): Promise<void> {
  return requestJson(
    '/api/auth/recovery/confirm',
    {
      method: 'POST',
      csrf: { kind: 'bootstrap' },
      json: { token, newPassword },
    },
    confirmed,
  );
}

export function verifyEmail(token: string): Promise<void> {
  return requestJson(
    '/api/auth/verification/confirm',
    {
      method: 'POST',
      csrf: { kind: 'bootstrap' },
      json: { token },
    },
    confirmed,
  );
}

export function resendVerification(csrfToken: string): Promise<void> {
  return requestJson(
    '/api/auth/verification/request',
    {
      method: 'POST',
      csrf: { kind: 'session', token: csrfToken },
      json: {},
    },
    accepted,
  );
}
