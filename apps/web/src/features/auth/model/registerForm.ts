import type { RegisterInput } from '../../../api/auth';
import { validateSignIn } from './signInForm';

export type RegisterForm = RegisterInput & { confirmPassword: string };
export type RegisterErrors = Partial<Record<keyof RegisterForm, string | undefined>>;

export function validateRegistration(input: RegisterForm): RegisterErrors {
  const errors: RegisterErrors = {};
  const nameLength = Array.from(input.name.trim()).length;
  if (nameLength < 1 || nameLength > 120) errors.name = 'Enter your name (1–120 characters).';
  const emailError = validateSignIn(input).email;
  if (emailError) errors.email = emailError;

  // New credentials use the approved Unicode code-point policy; never alter the password.
  const length = Array.from(input.password).length;
  if (length < 12 || length > 128) errors.password = 'Use 12–128 characters.';
  if (!input.confirmPassword || input.confirmPassword !== input.password) {
    errors.confirmPassword = 'Passwords must match.';
  }
  return errors;
}
