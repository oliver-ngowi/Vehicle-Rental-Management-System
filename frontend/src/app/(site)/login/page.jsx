'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import {
  LogIn, TriangleAlert, LoaderCircle, Info, Mail, Lock, Eye, EyeOff, UserRound, ShieldCheck, ClipboardList, Wallet, Wrench,
} from 'lucide-react';
import AuthArt from '@/components/site/AuthArt';
import useRoleSignIn from '@/lib/useRoleSignIn';

/*
 * ONE SIGN-IN PAGE FOR EVERYONE (/login)
 * The API checks the account's role and sends the person where they belong:
 *   Customer -> /account (bookings)   Administrator / staff -> /dashboard
 */

const SHOW_DEMO = process.env.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS !== 'false';
const DEMO_PASSWORD = 'Password123!';
const DEMO = [
  { email: 'james.carter@example.com', role: 'Customer', goes: 'My bookings', icon: UserRound },
  { email: 'admin@vrms.test', role: 'Administrator', goes: 'Admin dashboard', icon: ShieldCheck },
  { email: 'officer@vrms.test', role: 'Rental Officer', goes: 'Bookings & handovers', icon: ClipboardList },
  { email: 'cashier@vrms.test', role: 'Cashier', goes: 'Payments', icon: Wallet },
  { email: 'mechanic@vrms.test', role: 'Maintenance Officer', goes: 'Fleet & repairs', icon: Wrench },
];

function SignIn() {
  const { email, setEmail, password, setPassword, error, busy, submit, otherSession, next } = useRoleSignIn();
  const [show, setShow] = useState(false);
  const registerHref = `/account/register${next ? `?next=${encodeURIComponent(next)}` : ''}`;

  return (
    <div className="s-auth">
      <form className="s-auth-form" onSubmit={submit}>
        <div>
          <h1>Sign in</h1>
          <p className="muted" style={{ marginTop: 6 }}>
            Customers go to their bookings. Staff and administrators go to the dashboard.
          </p>
        </div>

        {otherSession && (
          <div className="alert alert-blue" role="status">
            <Info />
            <div>
              You are signed in as {otherSession.kind === 'staff' ? 'staff' : 'a customer'} ({otherSession.name}), but that
              page needs {otherSession.need}.{' '}
              <Link className="s-link" href={otherSession.href}>
                {otherSession.kind === 'staff' ? 'Open the dashboard' : 'Go to my account'}
              </Link>{' '}
              or sign in with another account.
            </div>
          </div>
        )}
        {error && <div className="alert alert-red" role="alert"><TriangleAlert /><div>{error}</div></div>}

        <label className="field">
          <span className="label">Email address</span>
          <span className="s-login-input">
            <Mail />
            <input className="s-input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
              required autoFocus placeholder="you@example.com" />
          </span>
        </label>
        <label className="field">
          <span className="label">Password</span>
          <span className="s-login-input">
            <Lock />
            <input className="s-input s-input-pw" type={show ? 'text' : 'password'} autoComplete="current-password" value={password}
              onChange={(e) => setPassword(e.target.value)} required placeholder="Your password" />
            <button type="button" className="s-login-eye" onClick={() => setShow((v) => !v)}
              aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff /> : <Eye />}
            </button>
          </span>
        </label>

        <button className="s-btn s-btn-block" disabled={busy}>
          {busy ? <LoaderCircle className="spin" /> : <LogIn />} Sign in
        </button>

        <div className="s-login-divider"><span>New customer?</span></div>
        <Link href={registerHref} className="s-btn s-btn-ghost s-btn-block">Create an account</Link>

        {SHOW_DEMO && (
          <details className="s-login-demo">
            <summary>Demo accounts <span className="muted small">password {DEMO_PASSWORD}</span></summary>
            <div className="s-login-demo-list">
              {DEMO.map((d) => (
                <button key={d.email} type="button" disabled={busy}
                  onClick={(e) => {
                    setEmail(d.email);
                    setPassword(DEMO_PASSWORD);
                    submit(e, { email: d.email, password: DEMO_PASSWORD });
                  }}>
                  <d.icon />
                  <span className="grow">
                    <b>{d.role}</b>
                    <small>{d.email}</small>
                  </span>
                  <small className="s-login-demo-goes">{d.goes}</small>
                </button>
              ))}
            </div>
          </details>
        )}

        <p className="muted small">
          Booked at our desk before? Ask the desk to turn on online access. Staff accounts are created by the administrator.
        </p>
      </form>
      <AuthArt
        title="Rent with confidence."
        photo="/cars/toyota-land-cruiser-prado.jpg"
        caption="Toyota Land Cruiser Prado · SUV"
        perks={['The full price before you book', 'Free cancellation before pickup', 'Pay online or at the desk']}
      />
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense>
      <SignIn />
    </Suspense>
  );
}
