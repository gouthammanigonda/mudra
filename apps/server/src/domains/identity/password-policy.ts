import { z } from 'zod';

const minimum = 12;
const maximum = 128;

// Zod's pinned string length checks count code points; never trim or normalize a password.
export const newPasswordSchema = z.string().min(minimum).max(maximum);
export const currentPasswordSchema = z.string().min(1).max(maximum);

// The internal ceiling accommodates supplementary characters; only the controlled
// application schemas admit input. This pinned-library compatibility candidate requires CI.
export const libraryPasswordLimits = {
  minPasswordLength: minimum,
  maxPasswordLength: maximum * 2,
};
