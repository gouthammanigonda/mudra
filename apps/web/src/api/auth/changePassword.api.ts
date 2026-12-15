import { requestJson } from '../apiClient';
import { confirmed } from './recovery.api';

export function changePassword(
  currentPassword: string,
  newPassword: string,
  csrfToken: string,
): Promise<void> {
  return requestJson(
    '/api/auth/change-password',
    {
      method: 'POST',
      csrf: { kind: 'session', token: csrfToken },
      json: { currentPassword, newPassword },
    },
    confirmed,
  );
}
