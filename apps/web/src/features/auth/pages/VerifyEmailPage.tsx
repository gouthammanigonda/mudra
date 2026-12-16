import { useRef, useState } from 'react';
import { resendVerification, verifyEmail } from '../../../api/auth';
import { ApiError } from '../../../api/ApiError';
import { Announcement, Button, Icon, Link, Notice } from '../../../shared/ui';
import { AuthLayout } from '../components/AuthLayout';
import type { SessionState } from '../model/sessionState';

export function VerifyEmailPage({
  link,
  session,
  refresh,
  logout,
  actions = { confirm: verifyEmail, resend: resendVerification },
}: {
  link: { token: string | null } | null;
  session: SessionState;
  refresh: () => Promise<void>;
  logout: () => Promise<boolean>;
  actions?: { confirm: typeof verifyEmail; resend: typeof resendVerification };
}) {
  const busy = useRef(false);
  const [pending, setPending] = useState<'confirm' | 'resend' | 'logout'>();
  const [result, setResult] = useState<'verified' | 'accepted' | 'expired'>();
  const [error, setError] = useState('');
  const account =
    session.kind === 'unverified' || session.kind === 'verified' ? session.account : null;
  const token = link?.token;
  const expired = result === 'expired' || (link !== null && !token && !result && !pending);
  const verified = result === 'verified' || (!link && session.kind === 'verified');

  async function perform(action: 'confirm' | 'resend' | 'logout') {
    if (busy.current) return;
    busy.current = true;
    setPending(action);
    setError('');
    try {
      if (action === 'confirm' && link?.token) {
        const proof = link.token;
        link.token = null;
        await actions.confirm(proof);
        setResult('verified');
        await refresh();
      }
      if (action === 'resend' && account) {
        await actions.resend(account.csrfToken);
        setResult('accepted');
      }
      if (action === 'logout') {
        if (await logout()) window.location.assign('/sign-in');
        else setError('Sign out could not be confirmed. Try again.');
      }
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'LINK_UNAVAILABLE') {
        setResult('expired');
      } else if (action === 'confirm') {
        setResult('expired');
        setError(
          'Verification could not be confirmed. Check your account or request another link.',
        );
      } else {
        setError(
          failure instanceof ApiError && failure.status === 429
            ? 'Too many requests. Wait before trying again.'
            : 'Unable to request a verification link. Try again.',
        );
      }
    } finally {
      busy.current = false;
      setPending(undefined);
    }
  }

  const status = verified
    ? 'Email verified.'
    : result === 'accepted'
      ? 'Verification email requested.'
      : '';
  return (
    <AuthLayout
      variant="recovery"
      title="Check your inbox."
      description="Verify your email before sending documents."
    >
      <Announcement message={status} />
      <Announcement urgent message={error} />
      {error && <Notice title="Action unavailable" message={error} tone="error" />}
      <section className="mudra-auth-status">
        <Icon name={verified ? 'check' : 'mail'} size={24} />
        <h2>
          {verified
            ? 'Email verified'
            : expired
              ? 'Verification link unavailable'
              : 'Verify your email'}
        </h2>
        {session.kind === 'unverified' && !link && <p>{session.account.user.email}</p>}
        {verified ? (
          <Link
            href={session.kind === 'verified' ? '/dashboard' : '/sign-in'}
            label={session.kind === 'verified' ? 'Continue to dashboard' : 'Continue to sign in'}
            background="surface"
          />
        ) : (
          <>
            {result === 'accepted' && <p>Verification email requested. Check your inbox.</p>}
            {expired && <p>This verification link is no longer available.</p>}
            {!expired && result !== 'accepted' && <p>Verification links are valid for 24 hours.</p>}
            {(token || pending === 'confirm') && (
              <Button
                label="Verify email"
                onClick={() => void perform('confirm')}
                {...(pending === 'confirm' ? { pendingLabel: 'Verifying…' } : {})}
              />
            )}
            {!token && pending !== 'confirm' && session.kind === 'unverified' && (
              <Button
                label="Resend verification email"
                variant="secondary"
                disabled={pending !== undefined}
                onClick={() => void perform('resend')}
                {...(pending === 'resend' ? { pendingLabel: 'Requesting…' } : {})}
              />
            )}
            {!account && !token && pending !== 'confirm' && (
              <p>Sign in to request a new verification link.</p>
            )}
          </>
        )}
      </section>
      <div className="mudra-auth-return">
        {session.kind === 'unverified' || pending === 'logout' ? (
          <Button
            variant="tertiary"
            label="Back to sign in"
            disabled={pending !== undefined}
            onClick={() => void perform('logout')}
          />
        ) : (
          !verified && <Link href="/sign-in" label="Back to sign in" background="canvas" />
        )}
      </div>
    </AuthLayout>
  );
}
