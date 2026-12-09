import type { SessionState } from '../../features/auth';

export type RouteAccess = 'entry' | 'account' | 'verified';
export type RouteDecision =
  | { kind: 'allow' }
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'redirect'; to: '/sign-in' | '/verify-email' | '/dashboard' };

// Only account navigation is handled here. Guest links and public recovery have separate flows.
export function decideRouteAccess(
  access: RouteAccess,
  state: SessionState,
): RouteDecision {
  if (state.kind === 'loading' || state.kind === 'unavailable') return { kind: state.kind };
  if (state.kind === 'anonymous') {
    return access === 'entry' ? { kind: 'allow' } : { kind: 'redirect', to: '/sign-in' };
  }
  if (state.kind === 'unverified') {
    return access === 'account' ? { kind: 'allow' } : { kind: 'redirect', to: '/verify-email' };
  }
  return access === 'entry' ? { kind: 'redirect', to: '/dashboard' } : { kind: 'allow' };
}
