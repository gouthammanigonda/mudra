// The ordinary foundation build stays disabled; preview and private acceptance are explicit.
export function isIdentityRouteMode(mode: string): boolean {
  return mode === 'identity-acceptance' || mode === 'identity-preview';
}
