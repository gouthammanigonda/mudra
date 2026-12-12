import type { RegisterInput } from '../../../api/auth';
import { validateIdentityEmail } from './signInForm';
import { validateNewPassword } from '../../../shared/validation/newPassword';

export type RegisterForm = RegisterInput & { confirmPassword: string };
export type RegisterErrors = Partial<Record<keyof RegisterForm, string | undefined>>;

export function validateRegistration(input: RegisterForm): RegisterErrors {
  const errors: RegisterErrors = {};
  const nameLength = Array.from(input.name.trim()).length;
  if (nameLength < 1 || nameLength > 120) errors.name = 'Enter your name (1–120 characters).';
  const emailError = validateIdentityEmail(input.email);
  if (emailError) errors.email = emailError;

  const passwordErrors = validateNewPassword(input.password, input.confirmPassword);
  if (passwordErrors.password) errors.password = passwordErrors.password;
  if (passwordErrors.confirmation) errors.confirmPassword = passwordErrors.confirmation;
  return errors;
}
