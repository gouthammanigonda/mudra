export class ApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number | null = null,
    public readonly requestId: string | null = null,
    public readonly currentRevision: string | null = null,
  ) {
    // Never display the backend's raw error message or include the request body.
    super('The request could not be completed.');
    this.name = 'ApiError';
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
