import { expect, test } from 'vitest';
import { validateRegistration } from './registerForm';

const valid = {
  name: 'Synthetic',
  email: 'new@example.invalid',
  password: '🙂'.repeat(12),
  confirmPassword: '🙂'.repeat(12),
};

test('registration validates each required field and password confirmation', () => {
  expect(validateRegistration(valid)).toEqual({});
  expect(
    validateRegistration({ name: ' ', email: 'invalid', password: 'short', confirmPassword: 'x' }),
  ).toEqual({
    name: expect.any(String),
    email: expect.any(String),
    password: expect.any(String),
    confirmPassword: expect.any(String),
  });
});

test('new password limits count Unicode code points and preserve exact whitespace', () => {
  for (const length of [12, 128]) {
    const password = '🙂'.repeat(length);
    expect(validateRegistration({ ...valid, password, confirmPassword: password })).toEqual({});
  }
  for (const length of [11, 129]) {
    const password = '🙂'.repeat(length);
    expect(validateRegistration({ ...valid, password, confirmPassword: password })).toHaveProperty(
      'password',
    );
  }
  const password = '  exact password  ';
  expect(validateRegistration({ ...valid, password, confirmPassword: password })).toEqual({});
  expect(
    validateRegistration({ ...valid, password, confirmPassword: password.trim() }),
  ).toHaveProperty('confirmPassword');
});
