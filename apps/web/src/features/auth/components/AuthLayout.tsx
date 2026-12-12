import type { ReactNode } from 'react';
import { Link, Typography } from '../../../shared/ui';
import './authLayout.scss';

function Brand() {
  return (
    <span className="mudra-auth-brand" aria-label="Mudra">
      mudra<span>.</span>
    </span>
  );
}

// Static artwork transcribed from the approved UI-001 HTML, not its prototype behavior.
function AuthArtwork() {
  return (
    <section className="mudra-auth-art" aria-label="Mudra brand">
      <Brand />
      <div className="mudra-auth-art-head">
        <Typography role="eyebrow" as="p">
          YOUR DOCUMENTS. YOUR NEXT MOVE.
        </Typography>
        <p className="mudra-auth-art-title">
          Make your
          <br />
          mark<span>.</span>
        </p>
        <p>Less paperwork. More progress. Sign and send documents with confidence.</p>
      </div>
      <svg
        className="mudra-auth-illustration"
        viewBox="0 0 360 280"
        aria-hidden="true"
        focusable="false"
      >
        <circle cx="188" cy="137" r="110" fill="var(--primary)" opacity=".13" />
        <g transform="translate(80 45) rotate(-12 95 100)">
          <rect fill="var(--primary)" height="214" rx="12" width="180" x="12" y="5" />
          <rect
            fill="var(--surface)"
            height="214"
            rx="12"
            stroke="var(--text)"
            strokeWidth="1.5"
            width="180"
            x="0"
            y="15"
          />
          <path
            d="M25 52H146M25 70H146M25 88H104M25 120H146M25 138H118"
            opacity=".55"
            stroke="var(--muted)"
            strokeLinecap="round"
            strokeWidth="3"
          />
          <path
            d="M22 190Q43 133 52 183T86 166Q97 147 99 183T146 173"
            fill="none"
            stroke="var(--primary)"
            strokeLinecap="round"
            strokeWidth="4"
          />
          <path d="M25 202H145" stroke="var(--muted)" strokeDasharray="3 5" />
        </g>
        <g transform="translate(249 170) rotate(12)">
          <rect fill="var(--text)" height="77" rx="22" width="77" />
          <path
            d="M16 47V26L37 44L58 26V47M17 57H57"
            fill="none"
            stroke="var(--canvas)"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="5"
          />
        </g>
        <path
          d="M273 24v24m-12-12h24M48 225v18m-9-9h18"
          stroke="var(--primary)"
          strokeLinecap="round"
          strokeWidth="3"
        />
      </svg>
      <div className="mudra-auth-art-footer">
        <span>THE ART OF GETTING THINGS DONE.</span>
        <span>01 / IMPRINT</span>
      </div>
    </section>
  );
}

export function AuthLayout({
  children,
  variant = 'sign-in',
  title,
  description,
}: {
  children: ReactNode;
  variant?: 'sign-in' | 'register' | 'recovery';
  title?: string;
  description?: string;
}) {
  const registration = variant === 'register';
  return (
    <div className="mudra-auth-shell">
      <AuthArtwork />
      <main className="mudra-auth-main">
        <header className="mudra-auth-top">
          <Brand />
          <span>
            {variant === 'recovery' ? (
              <Link href="/sign-in" label="Sign in" background="canvas" />
            ) : registration ? (
              <>
                Already have an account?{' '}
                <Link href="/sign-in" label="Sign in" background="canvas" />
              </>
            ) : (
              <>
                New to Mudra? <Link href="/register" label="Create account" background="canvas" />
              </>
            )}
          </span>
        </header>
        <section className="mudra-auth-form" aria-labelledby="auth-title">
          <Typography as="p" role="eyebrow">
            WELCOME TO MUDRA
          </Typography>
          <Typography id="auth-title" as="h1" role="page-title">
            {title ?? (registration ? 'Make it yours.' : 'Welcome back.')}
          </Typography>
          <p className="mudra-auth-subtitle">
            {description ??
              (registration
                ? 'Create an account to send, sign and manage documents.'
                : 'Sign in to pick up where you left off.')}
          </p>
          {children}
        </section>
        <footer className="mudra-auth-bottom">MUDRA / IMPRINT</footer>
      </main>
    </div>
  );
}
