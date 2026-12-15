import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import { moduleBoundariesRule } from './scripts/module-boundaries.mjs';

export default [
  {
    ignores: [
      '**/dist/**',
      'apps/web/dist-identity-acceptance/**',
      '**/coverage/**',
      '**/node_modules/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['apps/**/*.{ts,tsx}', 'packages/**/*.ts'],
    plugins: { mudra: { rules: { 'module-boundaries': moduleBoundariesRule } } },
    rules: { 'mudra/module-boundaries': 'error' },
  },
  { files: ['apps/web/**/*.{ts,tsx}'], languageOptions: { globals: globals.browser } },
  { files: ['apps/server/**/*.ts'], languageOptions: { globals: globals.node } },
];
