'use client';

import { useEffect, useState } from 'react';
import { TriangleAlert, UserPlus, Save } from 'lucide-react';
import { Modal, Field, Spinner } from './ui';
import { api } from '@/lib/api';
import { useToast } from '@/lib/providers';
import { todayISO } from '@/lib/format';

const EMPTY = {
  firstName: '', lastName: '', phoneNumber: '', email: '', address: '',
  licenseNumber: '', issueDate: '', expiryDate: '', licenseClass: 'B',
};

/** Create or edit a customer together with their driving licence. */
export function CustomerFormModal({ open, onClose, onSaved, customer }) {
  const toast = useToast();
  const [f, setF] = useState(EMPTY);
  const [withLicence, setWithLicence] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const editing = !!customer;

  useEffect(() => {
    if (!open) return;
    setError('');
    if (customer) {
      setF({
        firstName: customer.firstname, lastName: customer.lastname, phoneNumber: customer.phonenumber,
        email: customer.email || '', address: customer.address || '',
        licenseNumber: customer.licensenumber || '', issueDate: customer.issuedate || '',
        expiryDate: customer.expirydate || '', licenseClass: customer.licenseclass || 'B',
      });
      setWithLicence(true);
    } else {
      setF(EMPTY);
      setWithLicence(true);
    }
  }, [open, customer]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const details = { firstName: f.firstName, lastName: f.lastName, phoneNumber: f.phoneNumber, email: f.email || null, address: f.address || null };
    const licence = withLicence && f.licenseNumber
      ? { licenseNumber: f.licenseNumber, issueDate: f.issueDate, expiryDate: f.expiryDate, licenseClass: f.licenseClass }
      : null;
    try {
      let saved;
      if (editing) {
        saved = await api(`/customers/${customer.customerid}`, { method: 'PUT', body: details });
        if (licence) saved = await api(`/customers/${customer.customerid}/license`, { method: 'PUT', body: licence });
      } else {
        saved = await api('/customers', { method: 'POST', body: { ...details, license: licence } });
      }
      toast(editing ? 'Customer updated.' : `${saved.firstname} ${saved.lastname} registered.`);
      onSaved?.(saved);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editing ? 'Edit customer' : 'Register customer'}
      description="Contact details and the driving licence are stored separately."
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn" form="customer-form" disabled={busy}>
            {busy ? <Spinner /> : editing ? <Save /> : <UserPlus />} {editing ? 'Save changes' : 'Register customer'}
          </button>
        </>
      }
    >
      <form id="customer-form" onSubmit={submit} className="stack">
        {error && (
          <div className="alert alert-red"><TriangleAlert /><div>{error}</div></div>
        )}
        <div className="form-section-title">Customer</div>
        <div className="form-grid">
          <Field label="First name" required><input className="input" value={f.firstName} onChange={set('firstName')} maxLength={50} required autoFocus /></Field>
          <Field label="Last name" required><input className="input" value={f.lastName} onChange={set('lastName')} maxLength={50} required /></Field>
          <Field label="Phone number" required><input className="input" type="tel" value={f.phoneNumber} onChange={set('phoneNumber')} maxLength={20} required /></Field>
          <Field label="Email" hint="Optional, must be unique"><input className="input" type="email" value={f.email} onChange={set('email')} maxLength={100} /></Field>
          <Field label="Address" className="span-2"><input className="input" value={f.address} onChange={set('address')} maxLength={150} /></Field>
        </div>

        <div className="between">
          <div className="form-section-title">Driving licence</div>
          {!editing && (
            <label className="row small" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={withLicence} onChange={(e) => setWithLicence(e.target.checked)} /> Add licence now
            </label>
          )}
        </div>
        {withLicence && (
          <div className="form-grid">
            <Field label="Licence number" required={withLicence}><input className="input" value={f.licenseNumber} onChange={set('licenseNumber')} maxLength={40} required={withLicence} /></Field>
            <Field label="Licence class" required hint="Permitted vehicle class, e.g. B, C1, D"><input className="input" value={f.licenseClass} onChange={set('licenseClass')} maxLength={30} required={withLicence} /></Field>
            <Field label="Issue date" required><input className="input" type="date" value={f.issueDate} max={todayISO()} onChange={set('issueDate')} required={withLicence} /></Field>
            <Field label="Expiry date" required hint="Must be later than the issue date"><input className="input" type="date" value={f.expiryDate} min={f.issueDate || undefined} onChange={set('expiryDate')} required={withLicence} /></Field>
          </div>
        )}
        {!withLicence && <p className="hint">A customer without a licence on file cannot be booked.</p>}
      </form>
    </Modal>
  );
}
