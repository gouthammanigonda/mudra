import type { Preview } from '@storybook/react-vite';
import '../src/shared/styles/fonts';
import '../src/shared/styles/global.scss';
import '../src/shared/ui/core.scss';

const preview: Preview = {
  parameters: {
    layout: 'fullscreen',
  },
};

export default preview;
