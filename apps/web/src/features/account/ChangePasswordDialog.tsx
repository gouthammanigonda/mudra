import { useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/ApiError';
import { changePassword } from '../../api/auth';
import { Announcement, Button, Dialog, Notice, TextInput } from '../../shared/ui';
import { validateNewPassword } from '../../shared/validation/newPassword';

export type PasswordOutcome = 'changed' | 'uncertain';

export function ChangePasswordDialog({
  csrfToken,
  onClose,
  onOutcome,
}: {
  csrfToken: string;
  onClose: () => void;
  onOutcome: (outcome: PasswordOutcome) => void;
}) {
  const busy = useRef(false);
  const currentField = useRef<HTMLInputElement>(null);
  const passwordField = useRef<HTMLInputElement>(null);
  const confirmationField = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<{
    current?: string | undefined;
    password?: string | undefined;
    confirmation?: string | undefined;
  }>({});
  const [feedback, setFeedback] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const currentLength = Array.from(current).length;
    const invalid = {
      current:
        currentLength < 1 || currentLength > 128
          ? 'Enter your current password (1–128 characters).'
          : undefined,
      ...validateNewPassword(password, confirmation),
    };
    setErrors(invalid);
    setFeedback('');
    if (invalid.current || invalid.password || invalid.confirmation) {
      (invalid.current
        ? currentField
        : invalid.password
          ? passwordField
          : confirmationField
      ).current?.focus();
      return;
    }

    busy.current = true;
    setPending(true);
    setCurrent('');
    setPassword('');
    setConfirmation('');
    try {
      await changePassword(current, password, csrfToken);
      onOutcome('changed');
    } catch (error) {
      if (error instanceof ApiError && error.code === 'INVALID_CREDENTIALS') {
        setFeedback('The current password is incorrect.');
      } else if (error instanceof ApiError && error.status === 429) {
        setFeedback('Too many attempts. Wait before trying again.');
      } else {
        // Recheck the session after an ambiguous write before offering another attempt.
        onOutcome('uncertain');
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <Dialog open title="Change password" pending={pending} onClose={onClose}>
      <Announcement urgent message={feedback} />
      {feedback && <Notice tone="error" title="Could not change password" message={feedback} />}
      <form className="mudra-profile-form" noValidate onSubmit={(event) => void submit(event)}>
        <TextInput
          ref={currentField}
          name="current-password"
          label="Current password"
          kind="password"
          autoComplete="current-password"
          value={current}
          error={errors.current}
          onValueChange={(value) => {
            setCurrent(value);
            setErrors({});
          }}
          required
          disabled={pending}
          allowPasswordReveal
          passwordRevealStyle="icon"
        />
        <TextInput
          ref={passwordField}
          name="new-password"
          label="New password"
          kind="password"
          autoComplete="new-password"
          value={password}
          error={errors.password}
          hint="Use 12–128 characters."
          onValueChange={(value) => {
            setPassword(value);
            setErrors({});
          }}
          required
          disabled={pending}
          allowPasswordReveal
          passwordRevealStyle="icon"
        />
        <TextInput
          ref={confirmationField}
          name="confirm-password"
          label="Confirm password"
          kind="password"
          autoComplete="new-password"
          value={confirmation}
          error={errors.confirmation}
          onValueChange={(value) => {
            setConfirmation(value);
            setErrors({});
          }}
          required
          disabled={pending}
          allowPasswordReveal
          passwordRevealStyle="icon"
        />
        <div className="mudra-profile-actions">
          <Button variant="secondary" label="Cancel" disabled={pending} onClick={onClose} />
          <Button
            type="submit"
            label="Change password"
            {...(pending ? { pendingLabel: 'Changing…' } : {})}
          />
        </div>
      </form>
    </Dialog>
  );
}
