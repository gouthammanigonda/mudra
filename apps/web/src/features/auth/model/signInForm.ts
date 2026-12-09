import type { SignInInput } from '../../../api/auth';

export function validateSignIn(input: SignInInput) {
  const email = input.email.trim();
  const errors: { email?: string | undefined; password?: string | undefined } = {};
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid email address.';
  }
  // Existing accounts use the sign-in contract, not the new-password policy.
  const length = Array.from(input.password).length;
  if (length < 1 || length > 128) errors.password = 'Enter your password (1–128 characters).';
  return errors;
}
