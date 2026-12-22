import { presetNames } from '@mudra/design-tokens';
import { z } from 'zod';
import { normalizeThemeName, readThemeRevision } from './theme-rules.js';

const revision = z.string().refine((value) => {
  try {
    readThemeRevision(value);
    return true;
  } catch {
    return false;
  }
}, 'Invalid revision');

const name = z.string().refine((value) => {
  try {
    normalizeThemeName(value);
    return true;
  } catch {
    return false;
  }
}, 'Invalid theme name');

const preset = z.enum(presetNames);
const tokens = z.record(z.string(), z.unknown());
const preference = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('SYSTEM') }),
  z.strictObject({ mode: z.literal('PRESET'), presetId: preset }),
  z.strictObject({ mode: z.literal('CUSTOM'), customThemeId: z.uuid() }),
]);

// The token object is validated by the shared parser against the actual base
// preset in the domain/repository. Never accept these schemas alone as proof of
// valid token values, ownership, current revisions or deletion-fence admission.
export const createThemeRequest = z
  .strictObject({
    name,
    basePreset: preset,
    schemaVersion: z.literal(1),
    tokens,
    apply: z.boolean(),
    expectedPreferenceRevision: revision.optional(),
  })
  .refine((body) => !body.apply || body.expectedPreferenceRevision !== undefined, {
    path: ['expectedPreferenceRevision'],
    message: 'Preference revision required when applying',
  });

export const updateThemeRequest = z
  .strictObject({
    expectedRevision: revision,
    name,
    tokens,
    apply: z.boolean(),
    expectedPreferenceRevision: revision.optional(),
  })
  .refine((body) => !body.apply || body.expectedPreferenceRevision !== undefined, {
    path: ['expectedPreferenceRevision'],
    message: 'Preference revision required when applying',
  });

export const deleteThemeRequest = z.strictObject({
  expectedRevision: revision,
  expectedPreferenceRevision: revision,
  confirmed: z.literal(true),
});

export const changeThemePreferenceRequest = z.strictObject({
  expectedRevision: revision,
  preference,
});

// HTTP adapters must also validate transport, session-bound CSRF, rate limits,
// body bounds and safe error mapping before invoking the guarded repository.
export const themeIdParameter = z.uuid();
