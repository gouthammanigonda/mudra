import type { StorybookConfig } from '@storybook/react-vite';

// Full-screen fixtures are retained only for existing automated regression tests.
const testFixtures = process.env.MUDRA_SCREEN_TEST_FIXTURES === '1';
const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: [
    '../src/app/**/*.stories.tsx',
    '../src/shared/ui/**/*.stories.tsx',
    '../src/shared/pdf/**/*.stories.tsx',
    '../src/app/showcase/**/*.stories.tsx',
    ...(testFixtures
      ? ['../src/features/**/*.stories.tsx']
      : ['../src/features/documents/components/DocumentPatterns.stories.tsx']),
  ],
  staticDirs: ['../public'],
};

export default config;
