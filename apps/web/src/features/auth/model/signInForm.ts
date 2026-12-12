import type { SignInInput } from '../../../api/auth';

export function validateIdentityEmail(input: string): string | undefined {
  const email = input.trim();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email)) {
    return 'Enter a valid email address.';
  }
}

export function validateSignIn(input: SignInInput) {
  const errors: { email?: string | undefined; password?: string | undefined } = {};
  const emailError = validateIdentityEmail(input.email);
  if (emailError) errors.email = emailError;
  // Existing accounts use the sign-in contract, not the new-password policy.
  const length = Array.from(input.password).length;
  if (length < 1 || length > 128) errors.password = 'Enter your password (1–128 characters).';
  return errors;
}
