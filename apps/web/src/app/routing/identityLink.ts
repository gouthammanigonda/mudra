export type IdentityLink = {
  path: '/verify-email' | '/reset-password';
  token: string | null;
  revision: number;
};

export function captureIdentityLink(
  location: Location,
  history: History,
  revision: number,
): IdentityLink | null {
  const path = location.pathname;
  if (path !== '/verify-email' && path !== '/reset-password') return null;
  if (!location.hash && !location.search) return null;
  const hadQuery = Boolean(location.search);
  const fields = [...new URLSearchParams(location.hash.slice(1))];
  const value = fields[0]?.[1];
  history.replaceState(history.state, '', path);
  const token =
    !hadQuery &&
    fields.length === 1 &&
    fields[0]?.[0] === 'token' &&
    value &&
    new TextEncoder().encode(value).length <= 4096
      ? value
      : null;
  return { path, token, revision };
}
