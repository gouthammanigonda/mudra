import { useRef, useState, type FormEvent } from 'react';
import { requestPasswordReset } from '../../../api/auth';
import { ApiError } from '../../../api/ApiError';
import { Announcement, Button, Link, Notice, TextInput } from '../../../shared/ui';
import { AuthLayout } from '../components/AuthLayout';
import { validateIdentityEmail } from '../model/signInForm';

export function ForgotPasswordPage({
  requestReset = requestPasswordReset,
}: { requestReset?: typeof requestPasswordReset } = {}) {
  const field = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [feedback, setFeedback] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [pending, setPending] = useState(false);
  const acknowledgement =
    'If an eligible account exists, we will send password reset instructions.';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const invalid = validateIdentityEmail(email);
    setError(invalid);
    setFeedback('');
    setAccepted(false);
    if (invalid) {
      field.current?.focus();
      return;
    }
    busy.current = true;
    setPending(true);
    try {
      await requestReset(email.trim());
      setAccepted(true);
    } catch (error) {
      setFeedback(
        error instanceof ApiError && error.status === 429
          ? 'Too many requests. Wait before trying again.'
          : 'Unable to request a reset link. Try again.',
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <AuthLayout
      variant="recovery"
      title="Reset your password."
      description="Enter your registered email address. We’ll send you a reset link."
    >
      <Announcement urgent message={feedback} />
      <Announcement message={accepted ? acknowledgement : ''} />
      {feedback && <Notice tone="error" title="Reset request unavailable" message={feedback} />}
      {accepted && <Notice tone="info" title="Request received" message={acknowledgement} />}
      <form noValidate onSubmit={(event) => void submit(event)}>
        <TextInput
          ref={field}
          label="Email address"
          name="email"
          kind="email"
          autoComplete="email"
          placeholder="name@example.com"
          value={email}
          error={error}
          disabled={pending}
          required
          onValueChange={(value) => {
            setEmail(value);
            setError(undefined);
            setAccepted(false);
            setFeedback('');
          }}
        />
        <Button
          type="submit"
          icon="arrow"
          iconPosition="end"
          label={accepted ? 'Request another reset link' : 'Send reset link'}
          {...(pending ? { pendingLabel: 'Requesting…' } : {})}
        />
      </form>
      <p className="mudra-auth-return">
        <Link href="/sign-in" label="← Back to sign in" background="canvas" />
      </p>
    </AuthLayout>
  );
}
