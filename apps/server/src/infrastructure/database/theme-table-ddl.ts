import {
  dbProp001ThemeTableDdl,
  proposedDbProp001Keys,
} from './db-prop-001-migration-candidate.js';

// Single DDL source: re-export the registered 0021_custom_theme and 0022_theme_preference
// definitions without duplicating schema SQL or migration keys.
export const themeMigrationKeys = [proposedDbProp001Keys[0], proposedDbProp001Keys[1]] as const;

export const themeTableDdl = dbProp001ThemeTableDdl;
