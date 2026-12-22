import { createHmac, createSecretKey, timingSafeEqual } from 'node:crypto';
import { parseWireThemeTokens } from '@mudra/design-tokens';
import { z } from 'zod';
import { createThemeRequest, deleteThemeRequest, themeIdParameter } from './theme-requests.js';
import { normalizeThemeName, ThemeRuleError } from './theme-rules.js';

export type CreateThemeInput = z.input<typeof createThemeRequest>;
export type DeleteThemeInput = z.input<typeof deleteThemeRequest>;

// Match DB-05 canonical lowercase RFC 4122 UUIDv4 without importing infrastructure.
const canonicalUuidV4 = z
  .uuidv4()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
export const themeReplayReference = z.strictObject({ themeId: canonicalUuidV4 });
const keySchema = z.string().min(16).max(128);

export class ThemeReplayConflict extends Error {}

export function validThemeOperationKey(value: unknown): value is string {
  return (
    keySchema.safeParse(value).success &&
    typeof value === 'string' &&
    ![...value].some((char) => {
      const code = char.codePointAt(0)!;
      return code < 32 || code === 127 || (code >= 0xd800 && code <= 0xdfff) || char === ',';
    })
  );
}

// Internal candidate, dedicated injected shared-ledger secret. No environment fallback.
// Distinct versioned theme domains; cleanup must retain compatible scope derivation.
export function createThemeFingerprinter(secret: Uint8Array) {
  if (secret.byteLength !== 32) throw new Error('Invalid theme fingerprint secret');
  const key = createSecretKey(Buffer.from(secret));
  const digest = (domain: string, fields: readonly unknown[]) =>
    createHmac('sha256', key)
      .update(domain + '\0')
      .update(JSON.stringify(fields))
      .digest('hex');

  // Reuse exactly the same scope derivation during fenced account cleanup.
  function scopeDigest(accountId: string) {
    if (!accountId || accountId.length > 36) {
      throw new ThemeRuleError('validation', 'Invalid operation key');
    }
    return digest('mudra:theme:scope', ['v1', accountId, null]);
  }

  function identity(
    accountId: string,
    operation: 'theme-create' | 'theme-delete',
    operationKey: string,
  ) {
    if (!accountId || accountId.length > 36 || !validThemeOperationKey(operationKey)) {
      throw new ThemeRuleError('validation', 'Invalid operation key');
    }
    return {
      operation,
      scopeDigest: scopeDigest(accountId),
      keyDigest: digest('mudra:theme:key', ['v1', operationKey]),
    };
  }

  return {
    scopeDigest,
    create(accountId: string, operationKey: string, input: CreateThemeInput) {
      const parsed = createThemeRequest.safeParse(input);
      if (!parsed.success) throw new ThemeRuleError('validation', 'Invalid theme request');
      const body = parsed.data;
      const { name } = normalizeThemeName(body.name);
      let tokens;
      try {
        tokens = parseWireThemeTokens(body.basePreset, body.schemaVersion, body.tokens);
      } catch {
        throw new ThemeRuleError('validation', 'Invalid theme tokens or contrast');
      }
      const scope = identity(accountId, 'theme-create', operationKey);
      return {
        ...scope,
        requestFingerprint: digest('mudra:theme:fingerprint', [
          'v1',
          scope.operation,
          name,
          body.basePreset,
          body.schemaVersion,
          Object.entries(tokens).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
          body.apply,
          body.expectedPreferenceRevision ?? null,
        ]),
        input: {
          name,
          basePreset: body.basePreset,
          schemaVersion: body.schemaVersion,
          tokens,
          apply: body.apply,
          ...(body.expectedPreferenceRevision === undefined
            ? {}
            : { expectedPreferenceRevision: body.expectedPreferenceRevision }),
        },
      };
    },
    remove(accountId: string, operationKey: string, id: string, input: DeleteThemeInput) {
      const parsed = deleteThemeRequest.safeParse(input);
      if (!themeIdParameter.safeParse(id).success || !parsed.success) {
        throw new ThemeRuleError('validation', 'Invalid theme deletion');
      }
      const scope = identity(accountId, 'theme-delete', operationKey);
      return {
        ...scope,
        requestFingerprint: digest('mudra:theme:fingerprint', [
          'v1',
          scope.operation,
          id,
          parsed.data.expectedRevision,
          parsed.data.expectedPreferenceRevision,
          parsed.data.confirmed,
        ]),
        input: parsed.data,
      };
    },
  };
}

export function requireThemeReplayFingerprint(stored: string, incoming: string) {
  const hex = /^[0-9a-f]{64}$/;
  if (!hex.test(stored) || !hex.test(incoming)) throw new Error('Invalid stored fingerprint');
  if (!timingSafeEqual(Buffer.from(stored, 'hex'), Buffer.from(incoming, 'hex'))) {
    throw new ThemeReplayConflict('Conflicting operation key');
  }
}
