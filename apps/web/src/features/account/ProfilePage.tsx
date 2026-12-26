import { Avatar } from 'antd';
import { useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/ApiError';
import type { AccountSession } from '../../api/auth';
import {
  Announcement,
  Button,
  Link,
  Notice,
  StatusIndicator,
  TextInput,
  Typography,
  WorkspaceShell,
} from '../../shared/ui';
import { ChangePasswordDialog, type PasswordOutcome } from './ChangePasswordDialog';
import { useAccountProfile } from './useAccountProfile';
import './profile.scss';

export function ProfilePage({
  account,
  logout,
  passwordOutcome,
  onPasswordOutcome,
}: {
  account: AccountSession;
  logout: () => void;
  passwordOutcome?: PasswordOutcome | undefined;
  onPasswordOutcome: (outcome: PasswordOutcome) => void;
}) {
  const { query, saveName } = useAccountProfile(account.user.id);
  const [draftName, setDraftName] = useState<string>();
  const [nameError, setNameError] = useState<string>();
  const [feedback, setFeedback] = useState('');
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const nameField = useRef<HTMLInputElement>(null);
  const [changingPassword, setChangingPassword] = useState(false);
  const changeTrigger = useRef<HTMLButtonElement>(null);
  const profile = query.data;
  const name = profile?.name ?? account.user.name;
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !profile || draftName === undefined) return;
    const nextName = draftName.trim();
    const length = Array.from(nextName).length;
    setSaved(false);
    setFeedback('');
    if (length < 1 || length > 120) {
      setNameError('Enter your name (1–120 characters).');
      nameField.current?.focus();
      return;
    }

    busy.current = true;
    setPending(true);
    try {
      await saveName(nextName, account.csrfToken);
      setDraftName(undefined);
      setSaved(true);
    } catch (error) {
      setFeedback(
        error instanceof ApiError && error.status === 429
          ? 'Too many attempts. Wait before saving again.'
          : 'Unable to save your name. Try again.',
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function closePassword() {
    setChangingPassword(false);
    requestAnimationFrame(() => changeTrigger.current?.focus());
  }

  return (
    <WorkspaceShell
      name={name}
      initials={initials}
      homeHref={account.user.emailVerified ? '/dashboard' : '/verify-email'}
      items={[
        ...(account.user.emailVerified
          ? [{ id: 'dashboard', label: 'Dashboard', href: '/dashboard', icon: 'grid' as const }]
          : []),
        { id: 'settings', label: 'Settings', href: '/settings/profile', icon: 'settings' },
      ]}
      activeId="settings"
      accountActions={[{ id: 'logout', label: 'Sign out', onSelect: logout }]}
    >
      <header className="mudra-profile-heading">
        <Typography as="h1" role="page-title">
          Settings
        </Typography>
        <p>Manage your account and personal preferences.</p>
      </header>
      <nav className="mudra-profile-tabs" aria-label="Settings">
        <Link href="/settings/profile" label="Profile" aria-current="page" background="canvas" />
        <Link disabled href="/settings/appearance" label="Appearance" background="canvas" />
      </nav>
      {passwordOutcome && (
        <Notice
          tone={passwordOutcome === 'changed' ? 'success' : 'warning'}
          title={
            passwordOutcome === 'changed'
              ? 'Password changed'
              : 'Password change could not be confirmed'
          }
          message={
            passwordOutcome === 'changed'
              ? 'Your current session was refreshed.'
              : 'Check which password works before trying again.'
          }
        />
      )}
      {query.isError ? (
        <>
          <Notice
            tone="error"
            title="Profile unavailable"
            message="We could not load your account details."
          />
          <Button label="Retry" onClick={() => void query.refetch()} />
        </>
      ) : !profile ? (
        <p role="status">Loading profile…</p>
      ) : (
        <div className="mudra-profile-panels">
          <section className="mudra-profile-panel" aria-labelledby="profile-heading">
            <h2 id="profile-heading">Your profile</h2>
            <div className="mudra-profile-actions">
              <Avatar
                size={64}
                aria-hidden="true"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--text)',
                  borderColor: 'var(--control-border)',
                  fontSize: '1.5rem',
                  fontWeight: 'var(--type-label-weight)',
                }}
              >
                {initials}
              </Avatar>
              <div>
                <strong>{profile.name}</strong>
                <div>Personal account</div>
              </div>
            </div>
            <form
              className="mudra-profile-form"
              noValidate
              onSubmit={(event) => void submit(event)}
            >
              <TextInput
                ref={nameField}
                name="name"
                label="Full name"
                autoComplete="name"
                value={draftName ?? profile.name}
                error={nameError}
                disabled={pending}
                required
                onValueChange={(value) => {
                  setDraftName(value);
                  setNameError(undefined);
                  setSaved(false);
                }}
              />
              <TextInput
                name="email"
                label="Email address"
                kind="email"
                value={profile.email}
                readOnly
                onValueChange={() => {}}
              />
              <div className="mudra-profile-actions">
                {profile.emailVerified ? (
                  <StatusIndicator label="Email verified" tone="success" icon="check" />
                ) : (
                  <Link href="/verify-email" label="Verify email" background="surface" />
                )}
                <Button
                  type="submit"
                  label="Save changes"
                  disabled={draftName === undefined || draftName === profile.name}
                  {...(pending ? { pendingLabel: 'Saving…' } : {})}
                />
                {draftName !== undefined && draftName !== profile.name && (
                  <Button
                    variant="secondary"
                    label="Cancel"
                    disabled={pending}
                    onClick={() => {
                      setDraftName(undefined);
                      setNameError(undefined);
                      setFeedback('');
                    }}
                  />
                )}
              </div>
              <Announcement urgent message={feedback} />
              <Announcement message={saved ? 'Profile saved.' : ''} />
              {feedback && (
                <Notice tone="error" title="Profile update unavailable" message={feedback} />
              )}
              {saved && (
                <Notice tone="success" title="Profile saved" message="Your name was updated." />
              )}
            </form>
          </section>
          <section className="mudra-profile-panel" aria-labelledby="security-heading">
            <h2 id="security-heading">Password</h2>
            {profile.canChangePassword && <p>Update your password to keep your account secure.</p>}
            <p>
              Sign-in methods:{' '}
              {profile.signInMethods
                .map((method) => (method === 'emailPassword' ? 'Email and password' : 'Google'))
                .join(', ')}
            </p>
            {profile.canChangePassword && (
              <Button
                ref={changeTrigger}
                variant="secondary"
                label="Change password"
                onClick={() => setChangingPassword(true)}
              />
            )}
            {changingPassword && profile.canChangePassword && (
              <ChangePasswordDialog
                csrfToken={account.csrfToken}
                onClose={closePassword}
                onOutcome={onPasswordOutcome}
              />
            )}
          </section>
        </div>
      )}
    </WorkspaceShell>
  );
}
