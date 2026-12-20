'use client';

import { useEffect, useState } from 'react';
import { TriangleAlert, Info } from 'lucide-react';
import { Modal, Field, Spinner, Segmented, Alert } from './ui';
import { useApi } from '@/lib/useApi';
import { useToast } from '@/lib/providers';
import { api } from '@/lib/api';
import { todayISO } from '@/lib/format';

/** Create (optionally for a fixed vehicle) or update a maintenance record. */
export function MaintenanceFormModal({ open, onClose, onSaved, record, vehicleId }) {
  const toast = useToast();
  const vehicles = useApi(open && !record && !vehicleId ? '/vehicles' : null);
  const [f, setF] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setF(
      record
        ? { maintenanceDate: record.maintenancedate, maintenanceType: record.maintenancetype, description: record.description, cost: record.cost, maintenanceStatus: record.maintenancestatus }
        : { vehicleId: vehicleId || '', maintenanceDate: todayISO(), maintenanceType: 'Service', description: '', cost: 0, maintenanceStatus: 'Pending' },
    );
  }, [open, record, vehicleId]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = { ...f, cost: Number(f.cost || 0) };
      if (record) await api(`/maintenance/${record.maintenanceid}`, { method: 'PUT', body });
      else await api('/maintenance', { method: 'POST', body: { ...body, vehicleId: Number(f.vehicleId) } });
      toast(record ? 'Maintenance record updated.' : 'Maintenance recorded.');
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const bookable = (vehicles.data || []).filter((v) => v.vehiclestatus !== 'Rented');

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={record ? `Maintenance #${record.maintenanceid} · ${record.registrationnumber}` : 'Log maintenance'}
      description="Open work (Pending or In Progress) puts the vehicle in Maintenance. Completing the last open job makes it Available again."
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancel</button><button className="btn" form="maint-form" disabled={busy}>{busy && <Spinner />} Save</button></>}
    >
      <form id="maint-form" onSubmit={submit} className="stack">
        {error && <div className="alert alert-red"><TriangleAlert /><div>{error}</div></div>}
        <div className="form-grid">
          {!record && !vehicleId && (
            <Field label="Vehicle" required className="span-2" hint="Vehicles out on rent are not listed; record their return first.">
              <select className="select" value={f.vehicleId || ''} onChange={set('vehicleId')} required>
                <option value="" disabled>Choose a vehicle…</option>
                {bookable.map((v) => <option key={v.vehicleid} value={v.vehicleid}>{v.registrationnumber} · {v.make} {v.model} ({v.vehiclestatus})</option>)}
              </select>
            </Field>
          )}
          <Field label="Type" className="span-2">
            <Segmented full options={['Service', 'Repair', 'Inspection']} value={f.maintenanceType} onChange={(v) => setF({ ...f, maintenanceType: v })} />
          </Field>
          <Field label="Date" required><input className="input" type="date" value={f.maintenanceDate || ''} onChange={set('maintenanceDate')} required /></Field>
          <Field label="Cost" hint="0 if not known yet"><input className="input" type="number" min="0" step="0.01" value={f.cost ?? 0} onChange={set('cost')} /></Field>
          <Field label="Description" required className="span-2"><textarea className="textarea" value={f.description || ''} onChange={set('description')} required minLength={3} placeholder="Work done or problem found" /></Field>
          <Field label="Status" className="span-2">
            <Segmented full options={['Pending', 'In Progress', 'Completed']} value={f.maintenanceStatus} onChange={(v) => setF({ ...f, maintenanceStatus: v })} />
          </Field>
        </div>
        {record && record.maintenancestatus !== 'Completed' && f.maintenanceStatus === 'Completed' && (
          <Alert tone="green" icon={Info}>Saving as Completed returns {record.registrationnumber} to Available if no other work is open.</Alert>
        )}
      </form>
    </Modal>
  );
}
