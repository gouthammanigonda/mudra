import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: [
      ...configDefaults.exclude,
      'tests/browser/**',
      'tests/identity-browser/**',
      'storybook-static/**',
    ],
  },
});
