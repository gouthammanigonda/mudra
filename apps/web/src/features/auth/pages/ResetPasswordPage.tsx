import { useRef, useState, type FormEvent } from 'react';
import { resetPassword } from '../../../api/auth';
import { ApiError } from '../../../api/ApiError';
import { Announcement, Button, Link, Notice, TextInput } from '../../../shared/ui';
import { AuthLayout } from '../components/AuthLayout';
import { validateNewPassword } from '../../../shared/validation/newPassword';

export function ResetPasswordPage({
  link,
  refresh,
  confirmReset = resetPassword,
}: {
  link: { token: string | null } | null;
  refresh: () => Promise<void>;
  confirmReset?: typeof resetPassword;
}) {
  const busy = useRef(false);
  const passwordField = useRef<HTMLInputElement>(null);
  const confirmationField = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<ReturnType<typeof validateNewPassword>>();
  const [result, setResult] = useState<'success' | 'unavailable' | 'uncertain'>();
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !link?.token) return;
    const invalid = validateNewPassword(password, confirmation);
    setErrors(invalid);
    if (invalid.password || invalid.confirmation) {
      (invalid.password ? passwordField : confirmationField).current?.focus();
      return;
    }
    busy.current = true;
    setPending(true);
    const token = link.token;
    link.token = null;
    setPassword('');
    setConfirmation('');
    try {
      await confirmReset(token, password);
      setResult('success');
      await refresh();
    } catch (error) {
      setResult(
        error instanceof ApiError && error.code === 'LINK_UNAVAILABLE'
          ? 'unavailable'
          : 'uncertain',
      );
      if (!(error instanceof ApiError && error.code === 'LINK_UNAVAILABLE')) await refresh();
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <AuthLayout
      variant="recovery"
      title="A fresh start."
      description="Choose a new password for your account. Reset links are valid for 30 minutes."
    >
      <Announcement message={result === 'success' ? 'Password reset.' : ''} />
      {result === 'success' ? (
        <Notice tone="success" title="Password reset" message="Sign in with your new password." />
      ) : pending || link?.token ? (
        <form noValidate onSubmit={(event) => void submit(event)}>
          <TextInput
            ref={passwordField}
            name="new-password"
            label="New password"
            placeholder="Enter a new password"
            kind="password"
            autoComplete="new-password"
            value={password}
            hint="Use 12–128 characters."
            error={errors?.password}
            allowPasswordReveal
            passwordRevealStyle="icon"
            required
            disabled={pending}
            onValueChange={(value) => {
              setPassword(value);
              setErrors(undefined);
            }}
          />
          <TextInput
            ref={confirmationField}
            name="confirm-password"
            label="Confirm password"
            placeholder="Repeat your new password"
            kind="password"
            autoComplete="new-password"
            value={confirmation}
            error={errors?.confirmation}
            allowPasswordReveal
            passwordRevealStyle="icon"
            required
            disabled={pending}
            onValueChange={(value) => {
              setConfirmation(value);
              setErrors(undefined);
            }}
          />
          <Button
            type="submit"
            icon="arrow"
            iconPosition="end"
            label="Reset password"
            {...(pending ? { pendingLabel: 'Resetting…' } : {})}
          />
        </form>
      ) : (
        <>
          <Notice
            tone="error"
            title={
              result === 'uncertain' ? 'Reset could not be confirmed' : 'Reset link unavailable'
            }
            message={
              result === 'uncertain'
                ? 'Try signing in with the new password or request a new link.'
                : 'Open the link from your email or request a new one.'
            }
          />
          <Link href="/forgot-password" label="Request a new link" background="canvas" />
        </>
      )}
      <p className="mudra-auth-return">
        <Link href="/sign-in" label="Back to sign in" background="canvas" />
      </p>
    </AuthLayout>
  );
}
