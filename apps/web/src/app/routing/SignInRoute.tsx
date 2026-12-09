import { useSearchParams } from 'react-router-dom';
import { SignInPage } from '../../features/auth';
import { useSession } from '../providers/SessionProvider';
import { RouteGuard } from './RouteGuard';

// UI-001 uses a fresh server session before the route guard chooses the destination.
export function SignInRoute() {
  const { refresh } = useSession();
  const [params] = useSearchParams();
  return (
    <RouteGuard
      access="entry"
      loading={<p role="status">Loading session…</p>}
      unavailable={<p role="alert">Sign in unavailable. Try again.</p>}
    >
      <SignInPage
        onAuthenticated={refresh}
        googleFailed={params.get('error') === 'google_sign_in_failed'}
      />
    </RouteGuard>
  );
}
