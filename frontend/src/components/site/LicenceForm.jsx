'use client';

import { useState } from 'react';
import { TriangleAlert, LoaderCircle, Save } from 'lucide-react';
import { customerApi } from '@/lib/api';
import { useToast } from '@/lib/providers';
import { todayISO } from '@/lib/format';

/** Add or update the signed-in customer's driving licence. */
export default function LicenceForm({ profile, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({
    licenseNumber: profile?.licensenumber || '',
    licenseClass: profile?.licenseclass || 'B',
    issueDate: profile?.issuedate || '',
    expiryDate: profile?.expirydate || '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const saved = await customerApi('/customer/license', { method: 'PUT', body: f });
      toast('Driving licence saved.');
      onSaved?.(saved);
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
        <label className="field">
          <span className="label">Licence number</span>
          <input className="s-input mono" value={f.licenseNumber} onChange={set('licenseNumber')} maxLength={40} required placeholder="DL-12345678" style={{ textTransform: 'uppercase' }} />
        </label>
        <label className="field">
          <span className="label">Licence class</span>
          <input className="s-input" value={f.licenseClass} onChange={set('licenseClass')} maxLength={30} required placeholder="B" />
        </label>
        <label className="field">
          <span className="label">Issue date</span>
          <input className="s-input" type="date" value={f.issueDate} max={todayISO()} onChange={set('issueDate')} required />
        </label>
        <label className="field">
          <span className="label">Expiry date</span>
          <input className="s-input" type="date" value={f.expiryDate} min={f.issueDate || undefined} onChange={set('expiryDate')} required />
        </label>
      </div>
      <p className="hint">We check the physical licence when you pick up the car.</p>
      <div>
        <button className="s-btn" disabled={busy}>{busy ? <LoaderCircle className="spin" /> : <Save />} Save licence</button>
      </div>
    </form>
  );
}
