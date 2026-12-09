'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { UserRound, IdCard, Lock, Save, LoaderCircle, TriangleAlert, PartyPopper, ArrowRight, Pencil } from 'lucide-react';
import AccountShell from '@/components/site/AccountShell';
import LicenceForm from '@/components/site/LicenceForm';
import { Loading, StatusBadge } from '@/components/ui';
import { customerApi } from '@/lib/api';
import { useCustomerApi } from '@/lib/useApi';
import { useCustomer, useToast } from '@/lib/providers';
import { date } from '@/lib/format';

function DetailsForm({ profile, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({
    firstName: profile.firstname, lastName: profile.lastname, email: profile.email, phoneNumber: profile.phonenumber, address: profile.address || '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onSaved(await customerApi('/customer/profile', { method: 'PUT', body: f }));
      toast('Your details were saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="stack">
      {error && <div className="alert alert-red"><TriangleAlert /><div>{error}</div></div>}
      <div className="s-form-grid">
        <label className="field"><span className="label">First name</span><input className="s-input" value={f.firstName} onChange={set('firstName')} maxLength={50} required /></label>
        <label className="field"><span className="label">Last name</span><input className="s-input" value={f.lastName} onChange={set('lastName')} maxLength={50} required /></label>
        <label className="field"><span className="label">Email (used to sign in)</span><input className="s-input" type="email" value={f.email} onChange={set('email')} maxLength={100} required /></label>
        <label className="field"><span className="label">Phone</span><input className="s-input" type="tel" value={f.phoneNumber} onChange={set('phoneNumber')} maxLength={20} required /></label>
        <label className="field span-2"><span className="label">Address</span><input className="s-input" value={f.address} onChange={set('address')} maxLength={150} /></label>
      </div>
      <div><button className="s-btn" disabled={busy}>{busy ? <LoaderCircle className="spin" /> : <Save />} Save details</button></div>
    </form>
  );
}

function PasswordForm() {
  const toast = useToast();
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    if (f.newPassword !== f.confirm) return setError('The new passwords do not match.');
    setBusy(true);
    setError('');
    try {
      await customerApi('/customer/change-password', { method: 'POST', body: { currentPassword: f.currentPassword, newPassword: f.newPassword } });
      toast('Password changed.');
      setF({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
    return undefined;
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form onSubmit={submit} className="stack">
      {error && <div className="alert alert-red"><TriangleAlert /><div>{error}</div></div>}
      <div className="s-form-grid">
        <label className="field span-2"><span className="label">Current password</span><input className="s-input" type="password" value={f.currentPassword} onChange={set('currentPassword')} required autoComplete="current-password" /></label>
        <label className="field"><span className="label">New password</span><input className="s-input" type="password" value={f.newPassword} onChange={set('newPassword')} minLength={8} maxLength={72} required autoComplete="new-password" /></label>
        <label className="field"><span className="label">Repeat new password</span><input className="s-input" type="password" value={f.confirm} onChange={set('confirm')} minLength={8} maxLength={72} required autoComplete="new-password" /></label>
      </div>
      <div><button className="s-btn s-btn-ghost" disabled={busy}>{busy ? <LoaderCircle className="spin" /> : <Lock />} Change password</button></div>
    </form>
  );
}

function Profile() {
  const params = useSearchParams();
  const { setCustomer } = useCustomer();
  const me = useCustomerApi('/customer/me');
  const [profile, setProfile] = useState(null);
  const [editLicence, setEditLicence] = useState(false);
  useEffect(() => {
    if (me.data) setProfile(me.data.customer);
  }, [me.data]);
  if (!profile) return <Loading />;

  const saved = (p) => {
    setProfile(p);
    setCustomer(p);
    setEditLicence(false);
  };
  const hasLicence = !!profile.licensenumber;

  return (
    <>
      {params.get('welcome') && (
        <div className="s-welcome">
          <div>
            <h1>Welcome aboard, {profile.firstname}!</h1>
            <p>Your account is ready. Add your driving licence below and you can book right away.</p>
          </div>
          <PartyPopper size={44} />
        </div>
      )}

      <div className="s-section-card">
        <h2><IdCard /> Driving licence</h2>
        {hasLicence && !editLicence ? (
          <div className="grid-2" style={{ alignItems: 'center' }}>
            <div className="s-licence-card">
              <div className="between">
                <b>DRIVING LICENCE</b>
                <StatusBadge status={profile.licensestatus} />
              </div>
              <div>
                <small>Number</small>
                <div className="mono">{profile.licensenumber}</div>
              </div>
              <div className="between">
                <div><small>Holder</small>{profile.firstname} {profile.lastname}</div>
                <div><small>Class</small>{profile.licenseclass}</div>
                <div><small>Expires</small>{date(profile.expirydate)}</div>
              </div>
            </div>
            <div className="stack-sm">
              <p className="muted small">
                {profile.licensestatus === 'Valid' && 'Your licence is valid. Bookings must end before it expires.'}
                {profile.licensestatus === 'Expiring' && 'Your licence expires soon. Bookings must end before it expires, so renew it when you can.'}
                {profile.licensestatus === 'Expired' && 'Your licence has expired. Enter your renewed licence to book again.'}
              </p>
              <div><button className="btn btn-outline" onClick={() => setEditLicence(true)}><Pencil /> Update licence</button></div>
              <Link href="/cars" className="s-link">Book a car <ArrowRight /></Link>
            </div>
          </div>
        ) : (
          <>
            {!hasLicence && <p className="muted small" style={{ marginTop: -6, marginBottom: 14 }}>You need a valid licence on file to book. Enter it exactly as printed on the card.</p>}
            <LicenceForm profile={profile} onSaved={saved} />
          </>
        )}
      </div>

      <div className="s-section-card">
        <h2><UserRound /> Personal details</h2>
        <DetailsForm profile={profile} onSaved={saved} />
      </div>

      <div className="s-section-card">
        <h2><Lock /> Password</h2>
        <PasswordForm />
      </div>
    </>
  );
}

export default function ProfilePage() {
  return (
    <AccountShell>
      <Suspense>
        <Profile />
      </Suspense>
    </AccountShell>
  );
}
