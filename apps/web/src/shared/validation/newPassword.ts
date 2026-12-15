export function validateNewPassword(password: string, confirmation: string) {
  const length = Array.from(password).length;
  return {
    password: length < 12 || length > 128 ? 'Use 12–128 characters.' : undefined,
    confirmation: !confirmation || confirmation !== password ? 'Passwords must match.' : undefined,
  };
}
