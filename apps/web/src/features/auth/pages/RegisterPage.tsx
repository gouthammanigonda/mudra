import { useRef, useState, type FormEvent } from 'react';
import { registerAccount, startGoogleSignIn, type RegisterInput } from '../../../api/auth';
import { Announcement, Button, Notice, TextInput } from '../../../shared/ui';
import { AuthLayout } from '../components/AuthLayout';
import {
  validateRegistration,
  type RegisterErrors,
  type RegisterForm,
} from '../model/registerForm';

interface RegisterActions {
  email: (input: RegisterInput) => Promise<unknown>;
  google: () => Promise<string>;
  redirect: (url: string) => void;
}

const liveActions: RegisterActions = {
  email: registerAccount,
  google: startGoogleSignIn,
  redirect: (url) => window.location.assign(url),
};

const fields = [
  {
    key: 'name',
    label: 'Full name',
    placeholder: 'Alex Morgan',
    kind: 'text',
    autoComplete: 'name',
  },
  {
    key: 'email',
    label: 'Email address',
    placeholder: 'name@example.com',
    kind: 'email',
    autoComplete: 'email',
  },
  {
    key: 'password',
    label: 'Password',
    placeholder: 'Create a password',
    kind: 'password',
    autoComplete: 'new-password',
  },
  {
    key: 'confirmPassword',
    label: 'Confirm password',
    placeholder: 'Repeat your password',
    kind: 'password',
    autoComplete: 'new-password',
  },
] as const;

export function RegisterPage({
  onAuthenticated,
  actions = liveActions,
}: {
  onAuthenticated: () => Promise<void>;
  actions?: RegisterActions;
}) {
  const [form, setForm] = useState<RegisterForm>({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [feedback, setFeedback] = useState('');
  const [pending, setPending] = useState<'email' | 'google' | null>(null);
  const busy = useRef(false);
  const inputs = useRef<Partial<Record<keyof RegisterForm, HTMLInputElement | null>>>({});

  function update(key: keyof RegisterForm, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({
      ...current,
      [key]: undefined,
      ...(key === 'password' ? { confirmPassword: undefined } : {}),
    }));
  }

  function clearPasswords() {
    setForm((current) => ({ ...current, password: '', confirmPassword: '' }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const invalid = validateRegistration(form);
    setErrors(invalid);
    setFeedback('');
    const firstInvalid = fields.find(({ key }) => invalid[key]);
    if (firstInvalid) {
      inputs.current[firstInvalid.key]?.focus();
      return;
    }
    busy.current = true;
    setPending('email');
    const input = { name: form.name.trim(), email: form.email.trim(), password: form.password };
    clearPasswords();
    try {
      await actions.email(input);
      // Signup may commit even if email delivery fails; only the fresh session drives navigation.
      await onAuthenticated();
    } catch {
      setFeedback('Unable to create your account. Check your details or try again.');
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
    clearPasswords();
    try {
      actions.redirect(await actions.google());
    } catch {
      setFeedback('Google sign-in was not completed. Try again or use email.');
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  return (
    <AuthLayout variant="register">
      <Button
        variant="secondary"
        size="large"
        icon="google"
        label="Continue with Google"
        disabled={pending !== null}
        onClick={() => void handleGoogle()}
        {...(pending === 'google' ? { pendingLabel: 'Connecting…' } : {})}
      />
      <div className="mudra-auth-divider">or create with email</div>
      <Announcement urgent message={feedback} />
      {feedback && <Notice title="Registration unavailable" message={feedback} tone="error" />}
      <form noValidate onSubmit={(event) => void handleSubmit(event)}>
        {fields.map(({ key, label, placeholder, kind, autoComplete }) => (
          <TextInput
            key={key}
            ref={(element) => {
              inputs.current[key] = element;
            }}
            name={key}
            label={label}
            placeholder={placeholder}
            kind={kind}
            autoComplete={autoComplete}
            value={form[key]}
            onValueChange={(value) => update(key, value)}
            error={errors[key]}
            hint={key === 'password' ? 'Use 12–128 characters.' : undefined}
            disabled={pending !== null}
            required
            size="large"
            allowPasswordReveal={kind === 'password'}
            passwordRevealStyle="icon"
          />
        ))}
        <Button
          type="submit"
          icon="arrow"
          iconPosition="end"
          size="large"
          label="Create account"
          disabled={pending !== null}
          {...(pending === 'email' ? { pendingLabel: 'Creating account…' } : {})}
        />
      </form>
    </AuthLayout>
  );
}
