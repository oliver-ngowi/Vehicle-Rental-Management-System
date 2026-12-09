'use client';

import { useEffect, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { Modal, Field, Spinner } from './ui';
import { useApi } from '@/lib/useApi';
import { useToast } from '@/lib/providers';
import { api } from '@/lib/api';

const COLOURS = ['White', 'Silver', 'Grey', 'Black', 'Blue', 'Navy', 'Red', 'Maroon', 'Green', 'Yellow', 'Orange', 'Brown', 'Beige', 'Gold'];
const EMPTY = {
  categoryId: '', registrationNumber: '', make: '', model: '', manufacturingYear: '', colour: '', dailyRate: '',
  seats: '', doors: '', transmission: '', fuelType: '', luggageCapacity: '', imageUrl: '',
};
const intOrNull = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

export function VehicleFormModal({ open, onClose, onSaved, vehicle }) {
  const toast = useToast();
  const categories = useApi(open ? '/categories' : null);
  const [f, setF] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setF(
      vehicle
        ? {
            categoryId: vehicle.categoryid, registrationNumber: vehicle.registrationnumber, make: vehicle.make, model: vehicle.model,
            manufacturingYear: vehicle.manufacturingyear ?? '', colour: vehicle.colour ?? '', dailyRate: vehicle.dailyrate,
            seats: vehicle.seats ?? '', doors: vehicle.doors ?? '', transmission: vehicle.transmission ?? '', fuelType: vehicle.fueltype ?? '',
            luggageCapacity: vehicle.luggagecapacity ?? '', imageUrl: vehicle.imageurl ?? '',
          }
        : EMPTY,
    );
  }, [open, vehicle]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const body = {
      ...f,
      categoryId: Number(f.categoryId),
      dailyRate: Number(f.dailyRate),
      manufacturingYear: intOrNull(f.manufacturingYear),
      // Empty showroom fields are sent as null (not set)
      seats: intOrNull(f.seats),
      doors: intOrNull(f.doors),
      luggageCapacity: intOrNull(f.luggageCapacity),
      transmission: f.transmission || null,
      fuelType: f.fuelType || null,
      imageUrl: f.imageUrl?.trim() || null,
    };
    try {
      const saved = await api(vehicle ? `/vehicles/${vehicle.vehicleid}` : '/vehicles', { method: vehicle ? 'PUT' : 'POST', body });
      toast(vehicle ? 'Vehicle updated.' : `${saved.registrationnumber} added to the fleet.`);
      onSaved(saved);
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
      title={vehicle ? 'Edit vehicle' : 'Add vehicle'}
      description={vehicle ? 'Changing the daily rate does not change existing bookings.' : 'New vehicles start as Available.'}
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancel</button><button className="btn" form="vehicle-form" disabled={busy}>{busy && <Spinner />} Save</button></>}
    >
      <form id="vehicle-form" onSubmit={submit} className="stack">
        {error && <div className="alert alert-red"><TriangleAlert /><div>{error}</div></div>}
        <div className="form-grid">
          <Field label="Registration number" required><input className="input" value={f.registrationNumber || ''} onChange={set('registrationNumber')} maxLength={20} required style={{ textTransform: 'uppercase' }} /></Field>
          <Field label="Category" required>
            <select className="select" value={f.categoryId || ''} onChange={set('categoryId')} required>
              <option value="" disabled>Choose…</option>
              {(categories.data || []).map((c) => <option key={c.categoryid} value={c.categoryid}>{c.categoryname}</option>)}
            </select>
          </Field>
          <Field label="Make" required><input className="input" value={f.make || ''} onChange={set('make')} maxLength={40} required placeholder="Toyota" /></Field>
          <Field label="Model" required><input className="input" value={f.model || ''} onChange={set('model')} maxLength={40} required placeholder="Corolla" /></Field>
          <Field label="Manufacturing year"><input className="input" type="number" min="1950" max={new Date().getFullYear() + 1} value={f.manufacturingYear ?? ''} onChange={set('manufacturingYear')} /></Field>
          <Field label="Colour" hint="Customers see the car painted in this colour">
            <input className="input" value={f.colour || ''} onChange={set('colour')} maxLength={30} list="vehicle-colours" placeholder="White, Silver, Red…" />
            <datalist id="vehicle-colours">{COLOURS.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Daily rate" required hint="Must be greater than zero" className="span-2"><input className="input" type="number" step="0.01" min="0.01" value={f.dailyRate ?? ''} onChange={set('dailyRate')} required /></Field>

          <div className="form-section-title span-2">Shown on the customer website</div>
          <Field label="Seats"><input className="input" type="number" min="1" max="60" value={f.seats ?? ''} onChange={set('seats')} /></Field>
          <Field label="Doors"><input className="input" type="number" min="1" max="6" value={f.doors ?? ''} onChange={set('doors')} /></Field>
          <Field label="Gearbox">
            <select className="select" value={f.transmission || ''} onChange={set('transmission')}>
              <option value="">Not set</option><option>Automatic</option><option>Manual</option>
            </select>
          </Field>
          <Field label="Fuel">
            <select className="select" value={f.fuelType || ''} onChange={set('fuelType')}>
              <option value="">Not set</option><option>Petrol</option><option>Diesel</option><option>Hybrid</option><option>Electric</option>
            </select>
          </Field>
          <Field label="Luggage (bags)"><input className="input" type="number" min="0" max="30" value={f.luggageCapacity ?? ''} onChange={set('luggageCapacity')} /></Field>
          <Field label="Photo address" hint="Optional: https://… or /images/… (a file in frontend/public). Without a photo, customers see an illustration in the car's colour.">
            <input className="input" value={f.imageUrl || ''} onChange={set('imageUrl')} maxLength={500} placeholder="https://…" />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
