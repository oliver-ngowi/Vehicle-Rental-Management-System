'use client';

import { useEffect, useState } from 'react';
import { KeyRound, Undo2, Wallet, TriangleAlert, Info, CalendarDays, Gauge } from 'lucide-react';
import { Modal, Field, FuelPicker, Segmented, Spinner, Alert, Figures } from './ui';
import { api } from '@/lib/api';
import { useToast } from '@/lib/providers';
import { money, num, todayISO, daysBetween, addDays, plural, date } from '@/lib/format';
import { useApi } from '@/lib/useApi';

function ErrorLine({ error }) {
  if (!error) return null;
  return (
    <div className="alert alert-red" style={{ marginBottom: 14 }}>
      <TriangleAlert />
      <div>{error}</div>
    </div>
  );
}

/* ---------------- Handover (check-out) ---------------- */
export function HandoverModal({ booking, open, onClose, onDone }) {
  const toast = useToast();
  const [form, setForm] = useState({ actualPickupDate: todayISO(), pickupMileage: '', pickupFuelLevel: 'Full' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setForm({ actualPickupDate: todayISO(), pickupMileage: booking.lastmileage ?? '', pickupFuelLevel: 'Full' });
      setError('');
    }
  }, [open, booking.lastmileage]);

  const licenceOk = booking.customer?.expirydate && booking.customer.expirydate >= booking.expectedreturndate;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/rentals', {
        method: 'POST',
        body: { bookingId: booking.bookingid, ...form, pickupMileage: Number(form.pickupMileage) },
      });
      toast(`${booking.registrationnumber} handed over to ${booking.customername}.`, 'success', 'Vehicle handed over');
      onDone();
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
      title="Hand over vehicle"
      description={`${booking.make} ${booking.model} (${booking.registrationnumber}) to ${booking.customername}`}
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn" form="handover-form" disabled={busy || !licenceOk}>
            {busy ? <Spinner /> : <KeyRound />} Confirm handover
          </button>
        </>
      }
    >
      <form id="handover-form" onSubmit={submit} className="stack">
        <ErrorLine error={error} />
        {licenceOk ? (
          <Alert tone="green" icon={Info}>
            Licence <b>{booking.customer.licensenumber}</b> (class {booking.customer.licenseclass}) is valid until{' '}
            {date(booking.customer.expirydate)}. Check it against the physical card.
          </Alert>
        ) : (
          <Alert tone="red">The customer&apos;s licence is missing or expires before the return date. Update the licence first.</Alert>
        )}
        <div className="form-grid">
          <Field label="Actual pickup date" required>
            <input className="input" type="date" value={form.actualPickupDate} min={booking.pickupdate} max={todayISO()} onChange={(e) => setForm({ ...form, actualPickupDate: e.target.value })} required />
          </Field>
          <Field label="Odometer at pickup (km)" required hint={booking.lastmileage != null ? `Last recorded: ${num(booking.lastmileage)} km` : 'No previous reading'}>
            <input className="input" type="number" min={booking.lastmileage ?? 0} value={form.pickupMileage} onChange={(e) => setForm({ ...form, pickupMileage: e.target.value })} required />
          </Field>
          <Field label="Fuel level at pickup" className="span-2">
            <FuelPicker value={form.pickupFuelLevel} onChange={(v) => setForm({ ...form, pickupFuelLevel: v })} />
          </Field>
        </div>
        <div className="hint">
          Due back {date(booking.expectedreturndate)} · {plural(booking.planneddays, 'day')} at {money(booking.agreeddailyrate)}/day
        </div>
      </form>
    </Modal>
  );
}

/* ---------------- Return (check-in) ---------------- */
export function ReturnModal({ booking, open, onClose, onDone }) {
  const toast = useToast();
  const rental = booking.rental;
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && rental) {
      setForm({ actualReturnDate: todayISO(), returnMileage: '', returnFuelLevel: rental.pickupfuellevel || 'Full', returnCondition: 'Good', notes: '' });
      setError('');
    }
  }, [open, rental]);

  if (!rental) return null;
  const actualDays = Math.max(1, daysBetween(rental.actualpickupdate, form.actualReturnDate || todayISO()));
  const chargeable = Math.max(booking.planneddays, actualDays);
  const extraDays = Math.max(0, actualDays - booking.planneddays);
  const total = chargeable * booking.agreeddailyrate;
  const balance = total - booking.totalpaid + booking.totalrefunded;
  const distance = form.returnMileage !== '' ? Number(form.returnMileage) - rental.pickupmileage : null;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/rentals/${rental.rentalid}/return`, {
        method: 'POST',
        body: { ...form, returnMileage: Number(form.returnMileage) },
      });
      toast(
        form.returnCondition === 'Good'
          ? `${booking.registrationnumber} is back and available.`
          : `${booking.registrationnumber} is back. A maintenance job was opened.`,
        'success',
        'Return recorded',
      );
      onDone();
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
      title="Record vehicle return"
      description={`${booking.registrationnumber} · picked up ${date(rental.actualpickupdate)} at ${num(rental.pickupmileage)} km, fuel ${rental.pickupfuellevel || '—'}`}
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn" form="return-form" disabled={busy}>
            {busy ? <Spinner /> : <Undo2 />} Record return
          </button>
        </>
      }
    >
      <form id="return-form" onSubmit={submit} className="stack">
        <ErrorLine error={error} />
        <div className="form-grid">
          <Field label="Actual return date" required>
            <input className="input" type="date" value={form.actualReturnDate || ''} min={rental.actualpickupdate} max={todayISO()} onChange={(e) => setForm({ ...form, actualReturnDate: e.target.value })} required />
          </Field>
          <Field label="Odometer at return (km)" required hint={distance !== null && distance >= 0 ? `${num(distance)} km driven` : `Must be at least ${num(rental.pickupmileage)} km`}>
            <input className="input" type="number" min={rental.pickupmileage} value={form.returnMileage ?? ''} onChange={(e) => setForm({ ...form, returnMileage: e.target.value })} required />
          </Field>
          <Field label="Fuel level at return" className="span-2" hint={`At pickup: ${rental.pickupfuellevel || '—'}`}>
            <FuelPicker value={form.returnFuelLevel} onChange={(v) => setForm({ ...form, returnFuelLevel: v })} />
          </Field>
          <Field label="Condition" className="span-2">
            <Segmented full options={['Good', 'Damaged', 'Needs Inspection']} value={form.returnCondition} onChange={(v) => setForm({ ...form, returnCondition: v })} />
          </Field>
          {form.returnCondition !== 'Good' && (
            <Field label="Describe the damage or issue" className="span-2" hint="A maintenance job is opened and the vehicle goes to Maintenance.">
              <textarea className="textarea" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="e.g. Scratch on the rear bumper, warning light on" />
            </Field>
          )}
        </div>
        <Figures
          items={[
            { label: 'Days booked', value: booking.planneddays, icon: CalendarDays },
            { label: 'Days rented', value: actualDays, icon: Gauge },
            { label: 'Extra days', value: extraDays, unit: extraDays ? `× ${money(booking.agreeddailyrate)}` : '' },
            { label: 'Balance due', value: money(balance), highlight: balance > 0 },
          ]}
        />
        {extraDays > 0 && (
          <Alert tone="amber">
            Returned {plural(extraDays, 'day')} late. The charge rises to {plural(chargeable, 'day')} × {money(booking.agreeddailyrate)} = <b>{money(total)}</b>.
          </Alert>
        )}
        {actualDays < booking.planneddays && (
          <div className="hint">Early return: the booked {plural(booking.planneddays, 'day')} are still charged.</div>
        )}
      </form>
    </Modal>
  );
}

/* ---------------- Payment ---------------- */
const METHODS = ['Cash', 'Mobile Money', 'Card', 'Bank'];

export function PaymentModal({ open, onClose, onDone, booking: fixedBooking }) {
  const toast = useToast();
  const [bookingId, setBookingId] = useState('');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { data: found } = useApi(open && !fixedBooking ? '/bookings' : null, { search, pageSize: 8 });
  const { data: picked } = useApi(open && !fixedBooking && bookingId ? `/bookings/${bookingId}` : null);
  const booking = fixedBooking || picked;

  useEffect(() => {
    if (!open) return;
    setError('');
    setBookingId('');
    setSearch('');
    setForm({ amountPaid: '', paymentMethod: 'Cash', paymentStatus: 'Paid', referenceNumber: '', paymentDate: todayISO() });
  }, [open]);
  useEffect(() => {
    if (booking) {
      const refund = booking.bookingstatus === 'Cancelled';
      setForm((f) => ({
        ...f,
        paymentStatus: refund ? 'Refunded' : 'Paid',
        amountPaid: refund
          ? Math.max(0, booking.totalpaid - booking.totalrefunded) || ''
          : booking.balancedue > 0 ? booking.balancedue : '',
      }));
    }
  }, [booking]);

  async function submit(e) {
    e.preventDefault();
    if (!booking) return setError('Choose a booking first.');
    setBusy(true);
    setError('');
    try {
      await api('/payments', { method: 'POST', body: { bookingId: booking.bookingid, ...form, amountPaid: Number(form.amountPaid) } });
      toast(`${money(form.amountPaid)} recorded for booking #${booking.bookingid}.`, 'success', form.paymentStatus === 'Refunded' ? 'Refund recorded' : 'Payment recorded');
      onDone?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const cancelled = booking?.bookingstatus === 'Cancelled';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={cancelled ? 'Record refund' : 'Record payment'}
      description={booking ? `Booking #${booking.bookingid} · ${booking.customername} · ${booking.registrationnumber}` : 'Find the booking this payment is for'}
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn" form="payment-form" disabled={busy || !booking}>
            {busy ? <Spinner /> : <Wallet />} Save
          </button>
        </>
      }
    >
      <form id="payment-form" onSubmit={submit} className="stack">
        <ErrorLine error={error} />
        {!fixedBooking && !booking && (
          <div className="stack-sm">
            <input className="input" placeholder="Search by customer, plate or booking number" value={search} onChange={(e) => setSearch(e.target.value)} autoFocus />
            <div className="pick-list" style={{ maxHeight: 260 }}>
              {(found?.data || []).map((b) => (
                <button type="button" key={b.bookingid} className="pick-item" onClick={() => setBookingId(String(b.bookingid))}>
                  <span className="mono strong">#{b.bookingid}</span>
                  <div className="grow">
                    <div className="cell-main">{b.customername}</div>
                    <div className="cell-sub">{b.registrationnumber} · {date(b.pickupdate)} · {b.bookingstatus}</div>
                  </div>
                  <span className={b.balancedue > 0 ? 'text-red strong' : 'muted'}>{money(b.balancedue)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {booking && (
          <>
            <Figures
              items={[
                { label: 'Total', value: money(booking.totalamount) },
                { label: 'Paid', value: money(booking.totalpaid - booking.totalrefunded) },
                { label: 'Balance', value: money(booking.balancedue), highlight: booking.balancedue > 0 },
              ]}
            />
            {!fixedBooking && (
              <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setBookingId('')}>
                Choose a different booking
              </button>
            )}
            <div className="form-grid">
              <Field label="Amount" required>
                <input className="input" type="number" step="0.01" min="0.01" value={form.amountPaid} onChange={(e) => setForm({ ...form, amountPaid: e.target.value })} required />
              </Field>
              <Field label="Payment date" required>
                <input className="input" type="date" value={form.paymentDate} max={todayISO()} onChange={(e) => setForm({ ...form, paymentDate: e.target.value })} required />
              </Field>
              <Field label="Method" className="span-2">
                <Segmented full options={METHODS} value={form.paymentMethod} onChange={(v) => setForm({ ...form, paymentMethod: v })} />
              </Field>
              <Field label="Status">
                <select className="select" value={form.paymentStatus} onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })} disabled={cancelled}>
                  {(cancelled ? ['Refunded'] : ['Paid', 'Pending', 'Refunded']).map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Reference number" hint={form.paymentMethod === 'Cash' ? 'Optional for cash' : 'Transaction / receipt reference'} required={form.paymentMethod !== 'Cash' && form.paymentStatus === 'Paid'}>
                <input className="input" value={form.referenceNumber} onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })} placeholder={form.paymentMethod === 'Mobile Money' ? 'e.g. QK7H2LM9' : 'e.g. TXN-104233'} />
              </Field>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}

/* ---------------- Edit dates / vehicle ---------------- */
export function EditBookingModal({ booking, open, onClose, onDone }) {
  const toast = useToast();
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const days = daysBetween(form.pickupDate, form.expectedReturnDate);
  const { data: avail } = useApi(open && days > 0 ? '/vehicles/availability' : null, { from: form.pickupDate, to: form.expectedReturnDate });

  useEffect(() => {
    if (open) {
      setForm({ vehicleId: booking.vehicleid, pickupDate: booking.pickupdate, expectedReturnDate: booking.expectedreturndate });
      setError('');
    }
  }, [open, booking]);

  const options = avail?.vehicles || [];
  const includesCurrent = options.some((v) => v.vehicleid === booking.vehicleid);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/bookings/${booking.bookingid}`, { method: 'PUT', body: { ...form, vehicleId: Number(form.vehicleId) } });
      toast('Booking updated.');
      onDone();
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
      title="Change booking"
      description="Change the dates or the vehicle. Availability is checked again."
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn" form="edit-booking-form" disabled={busy || days < 1}>
            {busy && <Spinner />} Save changes
          </button>
        </>
      }
    >
      <form id="edit-booking-form" onSubmit={submit} className="stack">
        <ErrorLine error={error} />
        <div className="form-grid">
          <Field label="Pickup date" required>
            <input className="input" type="date" value={form.pickupDate || ''} min={todayISO()} onChange={(e) => setForm({ ...form, pickupDate: e.target.value, expectedReturnDate: days > 0 ? addDays(e.target.value, days) : form.expectedReturnDate })} />
          </Field>
          <Field label="Number of days" required>
            <input className="input" type="number" min="1" max="365" value={days > 0 ? days : ''} onChange={(e) => setForm({ ...form, expectedReturnDate: addDays(form.pickupDate, Math.max(1, Number(e.target.value) || 1)) })} />
          </Field>
          <Field label="Expected return date" className="span-2" required>
            <input className="input" type="date" value={form.expectedReturnDate || ''} min={form.pickupDate ? addDays(form.pickupDate, 1) : undefined} onChange={(e) => setForm({ ...form, expectedReturnDate: e.target.value })} />
          </Field>
          <Field label="Vehicle" className="span-2" hint={avail ? `${options.length} vehicles free for these dates` : ''}>
            <select className="select" value={form.vehicleId || ''} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}>
              {!includesCurrent && <option value={booking.vehicleid}>{booking.registrationnumber} · {booking.make} {booking.model} (current)</option>}
              {options.map((v) => (
                <option key={v.vehicleid} value={v.vehicleid}>
                  {v.registrationnumber} · {v.make} {v.model} · {money(v.dailyrate)}/day
                </option>
              ))}
            </select>
          </Field>
        </div>
      </form>
    </Modal>
  );
}
