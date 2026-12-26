import { useState } from 'react';
import { Link as RouterLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ProfilePage, type PasswordOutcome } from '../../features/account';
import { ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from '../../features/auth';
import { useRuntimeLimits } from '../../features/documents';
import { UploadDocumentsPage } from '../../features/preparation';
import { Link } from '../../shared/ui';
import { SessionProvider, useSession } from '../providers/SessionProvider';
import { AppRoutes } from './AppRoutes';
import { useIdentityLink } from './IdentityLinkContext';
import type { IdentityLink } from './identityLink';
import { RegisterRoute } from './RegisterRoute';
import { RouteGuard } from './RouteGuard';
import { SignInRoute } from './SignInRoute';

function SessionStatus() {
  const { state, refresh } = useSession();
  if (state.kind === 'unavailable') {
    return (
      <main className="foundation-page">
        <p role="alert">Session unavailable. Try again.</p>
        <button type="button" onClick={() => void refresh()}>
          Retry
        </button>
      </main>
    );
  }
  return <p role="status">Loading session…</p>;
}

function RecoveryRoutes({ identityLink }: { identityLink: IdentityLink | null }) {
  const { state, refresh, logout } = useSession();
  const { pathname } = useLocation();
  const link = identityLink?.path === pathname ? identityLink : null;
  return (
    <Routes>
      <Route
        path="/verify-email"
        element={
          <VerifyEmailPage
            key={link?.revision}
            link={link}
            session={state}
            refresh={refresh}
            logout={logout}
          />
        }
      />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route
        path="/reset-password"
        element={<ResetPasswordPage key={link?.revision} link={link} refresh={refresh} />}
      />
    </Routes>
  );
}

type ProfileOutcome = { accountId: string; outcome: PasswordOutcome };

function ProfileRoute({
  result,
  onResult,
}: {
  result: ProfileOutcome | undefined;
  onResult: (result: ProfileOutcome | undefined) => void;
}) {
  const { state, logout, refresh } = useSession();
  if (state.kind !== 'verified' && state.kind !== 'unverified') return null;
  const account = state.account;

  return (
    <ProfilePage
      account={account}
      passwordOutcome={result?.accountId === account.user.id ? result.outcome : undefined}
      logout={() => {
        onResult(undefined);
        void logout();
      }}
      onPasswordOutcome={(outcome) => {
        onResult({ accountId: account.user.id, outcome });
        // Password changes rotate the cookie and CSRF proof. Clear the old query scope first.
        void refresh();
      }}
    />
  );
}

function UploadRoute() {
  const { state } = useSession();
  const navigate = useNavigate();
  const account =
    state.kind === 'verified'
      ? { id: state.account.user.id, emailVerified: state.account.user.emailVerified }
      : null;
  const { query, snapshot } = useRuntimeLimits(account);
  if (!account) return null;
  return (
    <UploadDocumentsPage
      limits={snapshot?.limits ?? null}
      loadingLimits={query.isPending}
      csrfToken={state.kind === 'verified' ? state.account.csrfToken : ''}
      onExit={() => void navigate('/dashboard')}
    />
  );
}

export function IdentityAcceptanceRoutes({
  identityLink: explicitLink,
}: {
  identityLink?: IdentityLink | null;
}) {
  const contextLink = useIdentityLink();
  const identityLink = explicitLink === undefined ? contextLink : explicitLink;
  const { pathname } = useLocation();
  const [profileOutcome, setProfileOutcome] = useState<ProfileOutcome>();
  const recovery =
    pathname === '/verify-email' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password';
  return (
    <SessionProvider
      pending={<SessionStatus />}
      independentContent={recovery ? <RecoveryRoutes identityLink={identityLink} /> : undefined}
    >
      {!recovery && (
        <Routes>
          <Route path="/sign-in" element={<SignInRoute />} />
          <Route path="/register" element={<RegisterRoute />} />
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
                  <Link href="/settings/profile" label="Profile settings" background="canvas" />
                  <RouterLink to="/documents/new" className="mudra-link mudra-link--canvas">
                    Upload documents
                  </RouterLink>
                </main>
              </RouteGuard>
            }
          />
          <Route
            path="/documents/new"
            element={
              <RouteGuard
                access="verified"
                loading={<SessionStatus />}
                unavailable={<SessionStatus />}
              >
                <UploadRoute />
              </RouteGuard>
            }
          />
          <Route
            path="/settings/profile"
            element={
              <RouteGuard
                access="account"
                loading={<SessionStatus />}
                unavailable={<SessionStatus />}
              >
                <ProfileRoute result={profileOutcome} onResult={setProfileOutcome} />
              </RouteGuard>
            }
          />
          <Route path="*" element={<AppRoutes />} />
        </Routes>
      )}
    </SessionProvider>
  );
}
