import type { Meta, StoryObj } from '@storybook/react-vite';
import { useRef, useState } from 'react';
import { Button } from '../../../shared/ui';
import { ThemeScope } from '../../../shared/theme/ThemeScope';
import { SignInPage } from './SignInPage';

function SignInSpecimen({ fail = false, hold = false }: { fail?: boolean; hold?: boolean }) {
  const [result, setResult] = useState('');
  const [requests, setRequests] = useState(0);
  const release = useRef<(() => void) | null>(null);
  return (
    <ThemeScope mode="public">
      <SignInPage
        actions={{
          email: async () => {
            setRequests((count) => count + 1);
            if (hold)
              await new Promise<void>((resolve) => {
                release.current = resolve;
              });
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
      {hold && (
        <aside aria-label="Synthetic request controls">
          <p>Requests: {requests}</p>
          <Button
            label="Resolve synthetic request"
            onClick={() => {
              release.current?.();
              release.current = null;
            }}
          />
        </aside>
      )}
    </ThemeScope>
  );
}

const meta = {
  title: 'Identity/Sign in',
  component: SignInSpecimen,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof SignInSpecimen>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Failure: Story = { args: { fail: true } };

export const Pending: Story = { args: { hold: true } };
