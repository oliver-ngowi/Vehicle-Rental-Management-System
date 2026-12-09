'use client';

import { useState } from 'react';
import { Lock, TriangleAlert } from 'lucide-react';
import { PageHeader, Card, Field, Spinner } from '@/components/ui';
import { useAuth, useToast } from '@/lib/providers';
import { api } from '@/lib/api';

export default function AccountPage() {
  const { user } = useAuth();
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
      await api('/auth/change-password', { method: 'POST', body: { currentPassword: f.currentPassword, newPassword: f.newPassword } });
      toast('Password changed.');
      setF({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page" style={{ maxWidth: 720 }}>
      <PageHeader title="My account" description={`${user.firstName} ${user.lastName} · ${user.email} · ${user.role}`} />
      <Card title="Change password" description="Use at least 8 characters.">
        <form onSubmit={submit} className="stack" style={{ maxWidth: 400 }}>
          {error && <div className="alert alert-red"><TriangleAlert /><div>{error}</div></div>}
          <Field label="Current password"><input className="input" type="password" autoComplete="current-password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} required /></Field>
          <Field label="New password"><input className="input" type="password" autoComplete="new-password" minLength={8} value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} required /></Field>
          <Field label="Confirm new password"><input className="input" type="password" autoComplete="new-password" minLength={8} value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} required /></Field>
          <button className="btn" style={{ alignSelf: 'flex-start' }} disabled={busy}>{busy ? <Spinner /> : <Lock />} Change password</button>
        </form>
      </Card>
    </div>
  );
}
