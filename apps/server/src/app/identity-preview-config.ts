import { isIP } from 'node:net';
import { z } from 'zod';

const key = z.string().regex(/^[0-9a-f]{64}$/);
const schema = z.object({
  NODE_ENV: z.literal('production'),
  MUDRA_PREVIEW_ENABLED: z.literal('1'),
  MUDRA_PUBLIC_ORIGIN: z.string().min(1),
  MUDRA_AUTH_SECRET: key,
  MUDRA_GATE_KEY: key,
  MUDRA_RATE_KEY: key,
  MUDRA_CSRF_KEY: key,
  MUDRA_GOOGLE_ID: z.string().regex(/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/),
  MUDRA_GOOGLE_SECRET: z.string().min(1),
  MUDRA_RESEND_KEY: z.string().min(1),
  MUDRA_RESEND_FROM: z.email().max(254),
});

export function loadIdentityPreviewConfig(env: NodeJS.ProcessEnv = process.env) {
  const result = schema.safeParse(env);
  if (!result.success) throw new Error('Invalid identity preview configuration');
  const config = result.data;
  const origin = new URL(config.MUDRA_PUBLIC_ORIGIN);
  if (
    origin.protocol !== 'https:' ||
    origin.origin !== config.MUDRA_PUBLIC_ORIGIN ||
    origin.port ||
    isIP(origin.hostname) ||
    !origin.hostname.includes('.') ||
    origin.hostname.endsWith('.localhost') ||
    origin.hostname.endsWith('.') ||
    !origin.hostname
      .split('.')
      .every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
    config.MUDRA_RESEND_FROM.toLowerCase().endsWith('@resend.dev') ||
    config.MUDRA_GOOGLE_SECRET.trim() !== config.MUDRA_GOOGLE_SECRET ||
    config.MUDRA_RESEND_KEY.trim() !== config.MUDRA_RESEND_KEY ||
    new Set([
      config.MUDRA_AUTH_SECRET,
      config.MUDRA_GATE_KEY,
      config.MUDRA_RATE_KEY,
      config.MUDRA_CSRF_KEY,
    ]).size !== 4
  ) {
    throw new Error('Invalid identity preview configuration');
  }
  return {
    origin: origin.origin,
    secret: config.MUDRA_AUTH_SECRET,
    gateKey: Buffer.from(config.MUDRA_GATE_KEY, 'hex'),
    rateKey: Buffer.from(config.MUDRA_RATE_KEY, 'hex'),
    csrfKey: Buffer.from(config.MUDRA_CSRF_KEY, 'hex'),
    google: { clientId: config.MUDRA_GOOGLE_ID, clientSecret: config.MUDRA_GOOGLE_SECRET },
    resend: { apiKey: config.MUDRA_RESEND_KEY, from: config.MUDRA_RESEND_FROM },
  };
}
