import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from '../../../shared/theme/ThemeScope';
import { RegisterPage } from './RegisterPage';

function RegisterSpecimen({ fail = false }: { fail?: boolean }) {
  const [result, setResult] = useState('');
  return (
    <ThemeScope mode="public">
      <RegisterPage
        actions={{
          email: async () => {
            if (fail) throw new Error('synthetic');
          },
          google: async () => {
            if (fail) throw new Error('synthetic');
            return 'https://accounts.google.com/o/oauth2/v2/auth?synthetic=1';
          },
          redirect: () => setResult('Synthetic Google handoff'),
        }}
        onAuthenticated={async () => setResult('Synthetic session refresh')}
      />
      <p role="status" className={result ? undefined : 'mudra-visually-hidden'}>
        {result}
      </p>
    </ThemeScope>
  );
}

const meta = {
  title: 'Identity/Register',
  component: RegisterSpecimen,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof RegisterSpecimen>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Failure: Story = { args: { fail: true } };
