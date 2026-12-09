/** Only the development proxy reads the upstream origin. */
export function resolveApiProxyTarget(value: string | undefined): string {
  const target = value ?? 'http://127.0.0.1:3000';
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    throw new Error('MUDRA_API_PROXY_TARGET must be an HTTP(S) origin.');
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      'MUDRA_API_PROXY_TARGET must be an HTTP(S) origin without credentials or a path.',
    );
  }
  return url.origin;
}
