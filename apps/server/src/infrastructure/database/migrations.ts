import { Migrator, type MigrationProvider } from 'kysely';
import type { createDatabase } from './database.js';

// Register reviewed migrations here in sortable order. Auth schema comes first.
// No application DDL is included in the engineering foundation.
export const reviewedMigrations: MigrationProvider = {
  async getMigrations() {
    return {};
  },
};

export async function migrateDatabase(
  db: ReturnType<typeof createDatabase>,
  provider: MigrationProvider = reviewedMigrations,
) {
  const result = await new Migrator({ db, provider }).migrateToLatest();
  if (result.error || result.results?.some((entry) => entry.status === 'Error')) {
    throw new Error('Database migration failed; inspect controlled migration evidence');
  }
  return result.results ?? [];
}
