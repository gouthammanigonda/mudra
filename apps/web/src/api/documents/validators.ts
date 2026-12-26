import { ApiError } from '../ApiError';

export const uuidv4Pattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const revisionPattern = /^(0|[1-9][0-9]{0,19})$/;
export const utcInstantPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
export const maximumRevision = 18_446_744_073_709_551_615n;

export function invalidResponse(): never {
  throw new ApiError('INVALID_API_RESPONSE');
}

export function isUuidV4(value: unknown): value is string {
  return typeof value === 'string' && uuidv4Pattern.test(value);
}

export function isValidRevision(value: unknown, allowZero = false): value is string {
  return (
    typeof value === 'string' &&
    revisionPattern.test(value) &&
    (allowZero || value !== '0') &&
    BigInt(value) <= maximumRevision
  );
}

export function assertUuid(value: unknown): string {
  if (!isUuidV4(value)) invalidResponse();
  return value;
}

export function assertRevision(value: unknown, allowZero = false): string {
  if (!isValidRevision(value, allowZero)) invalidResponse();
  return value;
}

export function assertUtcInstant(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !utcInstantPattern.test(value) ||
    Number.isNaN(Date.parse(value))
  ) {
    invalidResponse();
  }
  return value;
}
