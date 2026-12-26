import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: [
    '../src/app/**/*.stories.tsx',
    '../src/shared/ui/**/*.stories.tsx',
    '../src/features/**/*.stories.tsx',
    '../src/shared/pdf/**/*.stories.tsx',
  ],
  staticDirs: ['../public'],
};

export default config;
