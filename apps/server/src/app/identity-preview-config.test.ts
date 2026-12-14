import { expect, test } from 'vitest';
import { loadIdentityPreviewConfig } from './identity-preview-config.js';

const fixture = {
  NODE_ENV: 'production',
  MUDRA_PREVIEW_ENABLED: '1',
  MUDRA_PUBLIC_ORIGIN: 'https://mudra.example.invalid',
  MUDRA_AUTH_SECRET: '1'.repeat(64),
  MUDRA_GATE_KEY: '2'.repeat(64),
  MUDRA_RATE_KEY: '3'.repeat(64),
  MUDRA_CSRF_KEY: '4'.repeat(64),
  MUDRA_GOOGLE_ID: 'fixture.apps.googleusercontent.com',
  MUDRA_GOOGLE_SECRET: 'synthetic-google',
  MUDRA_RESEND_KEY: 'synthetic-mail',
  MUDRA_RESEND_FROM: 'no-reply@example.invalid',
};

test('loads explicit production preview settings with independent persistent keys', () => {
  const config = loadIdentityPreviewConfig(fixture);
  expect(config.origin).toBe(fixture.MUDRA_PUBLIC_ORIGIN);
  expect(config.gateKey.toString('hex')).toBe(fixture.MUDRA_GATE_KEY);
  expect(config.rateKey.toString('hex')).toBe(fixture.MUDRA_RATE_KEY);
  expect(config.csrfKey.toString('hex')).toBe(fixture.MUDRA_CSRF_KEY);
});

test('fails closed on incomplete or unsafe preview configuration', () => {
  for (const override of [
    { NODE_ENV: 'development' },
    { MUDRA_PREVIEW_ENABLED: '0' },
    { MUDRA_PUBLIC_ORIGIN: 'http://mudra.example.invalid' },
    { MUDRA_PUBLIC_ORIGIN: 'https://127.0.0.1' },
    { MUDRA_PUBLIC_ORIGIN: 'https://mudra.example.invalid:3443' },
    { MUDRA_PUBLIC_ORIGIN: 'https://mudra.example.invalid/path' },
    { MUDRA_PUBLIC_ORIGIN: 'https://localhost' },
    { MUDRA_GATE_KEY: fixture.MUDRA_AUTH_SECRET },
    { MUDRA_CSRF_KEY: 'short' },
    { MUDRA_RESEND_FROM: 'onboarding@resend.dev' },
    { MUDRA_GOOGLE_ID: '' },
    { MUDRA_RESEND_KEY: '' },
  ]) {
    expect(() => loadIdentityPreviewConfig({ ...fixture, ...override })).toThrow();
  }
});
