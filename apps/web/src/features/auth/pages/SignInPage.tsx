import { useRef, useState, type FormEvent } from 'react';
import { signIn, startGoogleSignIn, type SignInInput } from '../../../api/auth';
import { Announcement, Button, Link, Notice, TextInput } from '../../../shared/ui';
import { AuthLayout } from '../components/AuthLayout';
import { validateSignIn } from '../model/signInForm';

interface SignInActions {
  email: (input: SignInInput) => Promise<unknown>;
  google: () => Promise<string>;
  redirect: (url: string) => void;
}

const liveActions: SignInActions = {
  email: signIn,
  google: startGoogleSignIn,
  redirect: (url) => window.location.assign(url),
};

export function SignInPage({
  onAuthenticated,
  actions = liveActions,
  googleFailed = false,
}: {
  onAuthenticated: () => Promise<void>;
  actions?: SignInActions;
  googleFailed?: boolean;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<ReturnType<typeof validateSignIn>>({});
  const [feedback, setFeedback] = useState(
    googleFailed ? 'Google sign-in was not completed. Try again or use email.' : '',
  );
  const [pending, setPending] = useState<'email' | 'google' | null>(null);
  const busy = useRef(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const input = { email: email.trim(), password };
    const invalid = validateSignIn(input);
    setErrors(invalid);
    setFeedback('');
    if (invalid.email || invalid.password) {
      (invalid.email ? emailRef : passwordRef).current?.focus();
      return;
    }
    // Credentials stay in transient form/action state, never in mutation-cache variables.
    busy.current = true;
    setPending('email');
    setPassword('');
    try {
      await actions.email(input);
      await onAuthenticated();
    } catch {
      setFeedback('Unable to sign in. Check your email and password, or try again.');
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  async function handleGoogle() {
    if (busy.current) return;
    busy.current = true;
    setPending('google');
    setFeedback('');
    setPassword('');
    try {
      const url = await actions.google();
      actions.redirect(url);
    } catch {
      setFeedback('Google sign-in was not completed. Try again or use email.');
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  return (
    <AuthLayout>
      <Button
        variant="secondary"
        size="large"
        icon="google"
        label="Continue with Google"
        disabled={pending !== null}
        onClick={() => void handleGoogle()}
        {...(pending === 'google' ? { pendingLabel: 'Connecting…' } : {})}
      />
      <div className="mudra-auth-divider">or continue with email</div>
      <Announcement urgent message={feedback} />
      {feedback && <Notice title="Sign in unavailable" message={feedback} tone="error" />}
      <form noValidate onSubmit={(event) => void handleSubmit(event)}>
        <TextInput
          ref={emailRef}
          label="Email address"
          name="email"
          kind="email"
          autoComplete="username"
          placeholder="name@example.com"
          value={email}
          onValueChange={(value) => {
            setEmail(value);
            setErrors((current) => ({ ...current, email: undefined }));
          }}
          error={errors.email}
          disabled={pending !== null}
          required
          size="large"
        />
        <TextInput
          ref={passwordRef}
          label="Password"
          name="password"
          kind="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onValueChange={(value) => {
            setPassword(value);
            setErrors((current) => ({ ...current, password: undefined }));
          }}
          error={errors.password}
          disabled={pending !== null}
          labelAction={
            <Link href="/forgot-password" label="Forgot password?" background="canvas" />
          }
          allowPasswordReveal
          passwordRevealStyle="icon"
          required
          size="large"
        />
        <Button
          type="submit"
          icon="arrow"
          iconPosition="end"
          size="large"
          label="Sign in"
          disabled={pending !== null}
          {...(pending === 'email' ? { pendingLabel: 'Signing in…' } : {})}
        />
      </form>
    </AuthLayout>
  );
}
