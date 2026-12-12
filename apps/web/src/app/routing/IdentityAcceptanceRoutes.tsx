import { Route, Routes } from 'react-router-dom';
import { SessionProvider, useSession } from '../providers/SessionProvider';
import { AppRoutes } from './AppRoutes';
import { RouteGuard } from './RouteGuard';
import { SignInRoute } from './SignInRoute';
import { RegisterRoute } from './RegisterRoute';

function SessionStatus() {
  const { state, refresh } = useSession();
  if (state.kind === 'unavailable') {
    return (
      <main className="foundation-page">
        <p role="alert">Sign in unavailable. Try again.</p>
        <button type="button" onClick={() => void refresh()}>
          Retry
        </button>
      </main>
    );
  }
  return <p role="status">Loading session…</p>;
}

export function IdentityAcceptanceRoutes() {
  return (
    <SessionProvider pending={<SessionStatus />}>
      <Routes>
        <Route path="/sign-in" element={<SignInRoute />} />
        <Route path="/register" element={<RegisterRoute />} />
        <Route
          path="/verify-email"
          element={
            <RouteGuard
              access="account"
              loading={<SessionStatus />}
              unavailable={<SessionStatus />}
            >
              <main className="foundation-page">
                <h1>Email verification required</h1>
              </main>
            </RouteGuard>
          }
        />
        <Route
          path="/dashboard"
          element={
            <RouteGuard
              access="verified"
              loading={<SessionStatus />}
              unavailable={<SessionStatus />}
            >
              <main className="foundation-page">
                <h1>Signed in and verified</h1>
              </main>
            </RouteGuard>
          }
        />
        <Route path="*" element={<AppRoutes />} />
      </Routes>
    </SessionProvider>
  );
}
