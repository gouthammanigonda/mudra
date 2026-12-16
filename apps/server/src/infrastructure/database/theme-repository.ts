import { parseWireThemeTokens, presetNames, type Preset } from '@mudra/design-tokens';
import { sql } from 'kysely';
import type { Pool } from 'mysql2';
import {
  withAccountAuthority,
  type AccountAuthorityScope,
} from '../../domains/identity/account-authority.js';
import {
  readLockedSessionClock,
  type SessionIdentity,
} from '../../domains/identity/session-activity.js';
import {
  defaultThemePreference,
  normalizeThemeName,
  planPreferenceChange,
  planThemeUpdate,
  readThemeRevision,
  type CustomTheme,
  type Preference,
  type PreferenceChoice,
} from '../../domains/themes/theme-rules.js';

type Db = AccountAuthorityScope['db'];
type ThemeRow = {
  id: string;
  name: string;
  name_normalized: string;
  base_preset: string;
  schema_version: number;
  revision: string;
  tokens: unknown;
};
type PreferenceRow = {
  mode: string;
  preset_id: string | null;
  custom_theme_id: string | null;
  revision: string;
};

function invalidStoredState(): never {
  throw new Error('Stored theme state requires reconciliation');
}

function preset(value: string): Preset {
  const match = presetNames.find((name) => name === value);
  if (!match) return invalidStoredState();
  return match;
}

function storedRevision(value: string): string {
  if (readThemeRevision(value) === 0n) return invalidStoredState();
  return value;
}

function decodeTheme(row: ThemeRow): CustomTheme {
  const name = normalizeThemeName(row.name);
  if (name.name !== row.name || name.normalized !== row.name_normalized) {
    return invalidStoredState();
  }
  const basePreset = preset(row.base_preset);
  const tokens: unknown = typeof row.tokens === 'string' ? JSON.parse(row.tokens) : row.tokens;
  return {
    id: row.id,
    name: row.name,
    basePreset,
    schemaVersion: 1,
    revision: storedRevision(row.revision),
    tokens: parseWireThemeTokens(basePreset, row.schema_version, tokens),
  };
}

function decodePreference(row: PreferenceRow | undefined, themes: CustomTheme[]): Preference {
  if (!row) return defaultThemePreference();
  const revision = storedRevision(row.revision);
  if (row.mode === 'SYSTEM' && row.preset_id === null && row.custom_theme_id === null) {
    return { mode: 'SYSTEM', revision };
  }
  if (row.mode === 'PRESET' && row.preset_id !== null && row.custom_theme_id === null) {
    return { mode: 'PRESET', presetId: preset(row.preset_id), revision };
  }
  if (
    row.mode === 'CUSTOM' &&
    row.preset_id === null &&
    row.custom_theme_id !== null &&
    themes.some((theme) => theme.id === row.custom_theme_id)
  ) {
    return { mode: 'CUSTOM', customThemeId: row.custom_theme_id, revision };
  }
  return invalidStoredState();
}

// Caller holds the account authority lock on this pinned connection.
async function readSnapshot(db: Db, userId: string) {
  try {
    const themes = await sql<ThemeRow>`SELECT id, name, name_normalized, base_preset,
      schema_version, CAST(revision AS CHAR) AS revision, tokens
      FROM custom_theme WHERE user_id = ${userId} AND BINARY user_id = BINARY ${userId}
      ORDER BY id LIMIT 4 FOR UPDATE`.execute(db);
    if (themes.rows.length > 3) return invalidStoredState();
    const decoded = themes.rows.map(decodeTheme);
    const preference = await sql<PreferenceRow>`SELECT mode, preset_id, custom_theme_id,
      CAST(revision AS CHAR) AS revision FROM theme_preference
      WHERE user_id = ${userId} AND BINARY user_id = BINARY ${userId} FOR UPDATE`.execute(db);
    if (preference.rows.length > 1) return invalidStoredState();
    return {
      themes: decoded,
      preference: decodePreference(preference.rows[0], decoded),
      schemaVersion: 1 as const,
    };
  } catch {
    // Stored-data failures are not client validation failures.
    return invalidStoredState();
  }
}

async function writePreference(db: Db, userId: string, current: Preference, next: Preference) {
  if (current === next) return;
  const presetId = next.mode === 'PRESET' ? next.presetId : null;
  const customId = next.mode === 'CUSTOM' ? next.customThemeId : null;
  if (current.revision === '0') {
    await sql`INSERT INTO theme_preference
      (user_id, mode, preset_id, custom_theme_id, revision, updated_at)
      VALUES (${userId}, ${next.mode}, ${presetId}, ${customId}, ${next.revision}, UTC_TIMESTAMP(3))`.execute(
      db,
    );
    return;
  }
  const result = await sql`UPDATE theme_preference SET mode = ${next.mode},
    preset_id = ${presetId}, custom_theme_id = ${customId}, revision = ${next.revision},
    updated_at = UTC_TIMESTAMP(3)
    WHERE user_id = ${userId} AND BINARY user_id = BINARY ${userId}
      AND revision = ${current.revision}`.execute(db);
  if (result.numAffectedRows !== 1n) return invalidStoredState();
}

// Internal trusted session identity only; passive operations never touch activity.
async function guarded<T>(
  pool: Pool,
  session: SessionIdentity,
  work: (scope: AccountAuthorityScope) => Promise<T>,
): Promise<{ kind: 'denied' } | { kind: 'authorized'; value: T }> {
  const expired = new Error('Theme session expired');
  try {
    return await withAccountAuthority(pool, { userId: session.userId, session }, async (scope) => {
      const value = await work(scope);
      if (!(await readLockedSessionClock(scope.connection, session))) throw expired;
      return value;
    });
  } catch (error) {
    if (error === expired) return { kind: 'denied' };
    throw error;
  }
}

export function readThemes(pool: Pool, session: SessionIdentity) {
  return guarded(pool, session, ({ db }) => readSnapshot(db, session.userId));
}

export function changeThemePreference(
  pool: Pool,
  session: SessionIdentity,
  expectedRevision: string,
  choice: PreferenceChoice,
) {
  return guarded(pool, session, async ({ db }) => {
    const snapshot = await readSnapshot(db, session.userId);
    const next = planPreferenceChange(
      snapshot.themes,
      snapshot.preference,
      expectedRevision,
      choice,
    );
    await writePreference(db, session.userId, snapshot.preference, next);
    return next;
  });
}

export function updateTheme(
  pool: Pool,
  session: SessionIdentity,
  id: string,
  input: Parameters<typeof planThemeUpdate>[3],
) {
  return guarded(pool, session, async ({ db }) => {
    const snapshot = await readSnapshot(db, session.userId);
    const next = planThemeUpdate(snapshot.themes, snapshot.preference, id, input);
    const current = snapshot.themes.find((theme) => theme.id === id);
    if (!current) return invalidStoredState();
    if (current !== next.theme) {
      const { name, normalized } = normalizeThemeName(next.theme.name);
      const result = await sql`UPDATE custom_theme SET name = ${name},
        name_normalized = ${normalized}, tokens = ${JSON.stringify(next.theme.tokens)},
        revision = ${next.theme.revision}, updated_at = UTC_TIMESTAMP(3)
        WHERE id = ${id} AND user_id = ${session.userId}
          AND BINARY user_id = BINARY ${session.userId} AND revision = ${current.revision}`.execute(
        db,
      );
      if (result.numAffectedRows !== 1n) return invalidStoredState();
    }
    await writePreference(db, session.userId, snapshot.preference, next.preference);
    return next;
  });
}

// No create/delete command wiring until a shared durable replay participant exists.
