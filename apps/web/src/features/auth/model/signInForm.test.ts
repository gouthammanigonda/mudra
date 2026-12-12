import { expect, test } from 'vitest';
import { validateSignIn } from './signInForm';

test('sign-in validates required fields without imposing signup policy', () => {
  expect(validateSignIn({ email: '', password: '' })).toHaveProperty('email');
  expect(validateSignIn({ email: 'sample@example.invalid', password: 'x' })).toEqual({});
  expect(validateSignIn({ email: 'invalid', password: 'x' })).toHaveProperty('email');
  expect(
    validateSignIn({ email: 'sample@example.invalid', password: 'x'.repeat(129) }),
  ).toHaveProperty('password');
});

test('password whitespace and Unicode are not trimmed or counted as UTF-16 units', () => {
  expect(validateSignIn({ email: ' sample@example.invalid ', password: ' ' })).toEqual({});
  expect(validateSignIn({ email: 'sample@example.invalid', password: '🙂'.repeat(128) })).toEqual(
    {},
  );
});
