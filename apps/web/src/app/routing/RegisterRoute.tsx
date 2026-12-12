import { RegisterPage } from '../../features/auth';
import { useSession } from '../providers/SessionProvider';
import { RouteGuard } from './RouteGuard';

export function RegisterRoute() {
  const { refresh } = useSession();
  return (
    <RouteGuard
      access="entry"
      loading={<p role="status">Loading session…</p>}
      unavailable={<p role="alert">Registration unavailable. Try again.</p>}
    >
      <RegisterPage onAuthenticated={refresh} />
    </RouteGuard>
  );
}
