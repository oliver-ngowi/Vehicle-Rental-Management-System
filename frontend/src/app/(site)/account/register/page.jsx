'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { UserPlus, TriangleAlert, LoaderCircle, Eye, EyeOff } from 'lucide-react';
import AuthArt from '@/components/site/AuthArt';
import { useCustomer } from '@/lib/providers';
import { safeNext } from '@/lib/format';

function Register() {
  const { register, customer, ready } = useCustomer();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'), '/account/profile?welcome=1');
  const [f, setF] = useState({ firstName: '', lastName: '', email: '', phoneNumber: '', address: '', password: '' });
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    if (ready && customer) router.replace(next);
  }, [ready, customer, next, router]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await register(f);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const strong = f.password.length >= 8;
  return (
    <div className="s-auth">
      <form className="s-auth-form" onSubmit={submit}>
        <div>
          <span className="s-kicker">Free account</span>
          <h1 style={{ marginTop: 8 }}>Create your account</h1>
          <p className="muted" style={{ marginTop: 6 }}>It takes a minute. You&apos;ll add your driving licence next.</p>
        </div>
        {error && <div className="alert alert-red" role="alert"><TriangleAlert /><div>{error}</div></div>}
        <div className="s-form-grid">
          <label className="field">
            <span className="label">First name</span>
            <input className="s-input" value={f.firstName} onChange={set('firstName')} maxLength={50} required autoComplete="given-name" autoFocus />
          </label>
          <label className="field">
            <span className="label">Last name</span>
            <input className="s-input" value={f.lastName} onChange={set('lastName')} maxLength={50} required autoComplete="family-name" />
          </label>
          <label className="field span-2">
            <span className="label">Email</span>
            <input className="s-input" type="email" value={f.email} onChange={set('email')} maxLength={100} required autoComplete="email" placeholder="you@example.com" />
          </label>
          <label className="field">
            <span className="label">Phone</span>
            <input className="s-input" type="tel" value={f.phoneNumber} onChange={set('phoneNumber')} maxLength={20} required autoComplete="tel" placeholder="+1 555 123 4567" />
          </label>
          <label className="field">
            <span className="label">Address <span className="muted">(optional)</span></span>
            <input className="s-input" value={f.address} onChange={set('address')} maxLength={150} autoComplete="street-address" />
          </label>
          <label className="field span-2">
            <span className="label">Password</span>
            <span style={{ position: 'relative' }}>
              <input className="s-input" type={show ? 'text' : 'password'} value={f.password} onChange={set('password')} minLength={8} maxLength={72} required autoComplete="new-password" />
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}
                style={{ position: 'absolute', right: 8, top: 9 }}>
                {show ? <EyeOff /> : <Eye />}
              </button>
            </span>
            <span className={`hint ${f.password && !strong ? 'text-red' : ''}`}>At least 8 characters.</span>
          </label>
        </div>
        <button className="s-btn s-btn-block" disabled={busy}>{busy ? <LoaderCircle className="spin" /> : <UserPlus />} Create account</button>
        <p className="muted center small">
          Already have an account? <Link className="s-link" href={`/login${params.get('next') ? `?next=${encodeURIComponent(params.get('next'))}` : ''}`}>Sign in</Link>
        </p>
      </form>
      <AuthArt title="Book in minutes." photo="/cars/volkswagen-polo.jpg" caption="Volkswagen Polo · Hatchback"
        perks={['See the full price before you book', 'Choose protection and extras online', 'Free cancellation before pickup']} />
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense>
      <Register />
    </Suspense>
  );
}
