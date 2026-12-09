import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useSession } from '../providers/SessionProvider';
import { decideRouteAccess, type RouteAccess } from './routeAccess';

interface RouteGuardProps {
  access: RouteAccess;
  children: ReactNode;
  loading: ReactNode;
  unavailable: ReactNode;
}

// This controls presentation only; each protected operation still requires server authorization.
export function RouteGuard({ access, children, loading, unavailable }: RouteGuardProps) {
  const { state } = useSession();
  const decision = decideRouteAccess(access, state);
  if (decision.kind === 'loading') return loading;
  if (decision.kind === 'unavailable') return unavailable;
  if (decision.kind === 'redirect') return <Navigate replace to={decision.to} />;
  return children;
}
