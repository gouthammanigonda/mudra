import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ApiError } from '../../../api/ApiError';
import { ThemeScope } from '../../../shared/theme/ThemeScope';
import type { SessionState } from '../model/sessionState';
import { ForgotPasswordPage } from './ForgotPasswordPage';
import { ResetPasswordPage } from './ResetPasswordPage';
import { VerifyEmailPage } from './VerifyEmailPage';

const session: SessionState = {
  kind: 'unverified',
  account: {
    user: {
      id: 'synthetic',
      name: 'Alex Morgan',
      email: 'alex@example.invalid',
      emailVerified: false,
    },
    session: { expiresAt: '2099-01-01T00:00:00Z' },
    csrfToken: 'synthetic-story-only',
  },
};

function RecoverySpecimen({
  screen = 'forgot',
  failure = false,
  unavailable = false,
  confirm = false,
}: {
  screen?: 'forgot' | 'reset' | 'verify';
  failure?: boolean;
  unavailable?: boolean;
  confirm?: boolean;
}) {
  const [link] = useState(() => ({
    token: unavailable ? null : 'synthetic-story-only',
  }));
  const action = async () => {
    if (failure)
      throw new ApiError(
        screen === 'forgot' ? 'RATE_LIMITED' : 'LINK_UNAVAILABLE',
        screen === 'forgot' ? 429 : 400,
      );
  };
  return (
    <ThemeScope mode="public">
      {screen === 'forgot' ? (
        <ForgotPasswordPage requestReset={action} />
      ) : screen === 'reset' ? (
        <ResetPasswordPage link={link} confirmReset={action} refresh={async () => {}} />
      ) : (
        <VerifyEmailPage
          link={confirm ? link : null}
          session={session}
          refresh={async () => {}}
          logout={async () => false}
          actions={{ confirm: action, resend: action }}
        />
      )}
    </ThemeScope>
  );
}

const meta = {
  title: 'Identity/Recovery',
  component: RecoverySpecimen,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof RecoverySpecimen>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Forgot: Story = {};
export const ForgotFailure: Story = { args: { failure: true } };
export const Reset: Story = { args: { screen: 'reset' } };
export const ResetUnavailable: Story = { args: { screen: 'reset', unavailable: true } };
export const ResetExpired: Story = { args: { screen: 'reset', failure: true } };
export const Verify: Story = { args: { screen: 'verify' } };
export const VerifyLink: Story = { args: { screen: 'verify', confirm: true } };
export const VerifyExpired: Story = { args: { screen: 'verify', confirm: true, failure: true } };
