'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ChevronLeft, CalendarDays, Receipt, Wallet, TriangleAlert, Ban, Send, LoaderCircle, Info, KeyRound, Gauge, Fuel,
  CircleCheck,
} from 'lucide-react';
import AccountShell, { TripBadge } from '@/components/site/AccountShell';
import { CarMedia } from '@/components/site/CarCard';
import { ColourDot } from '@/components/site/CarCard';
import { Loading, ConfirmDialog, StatusBadge, Segmented } from '@/components/ui';
import { customerApi } from '@/lib/api';
import { useCustomerApi } from '@/lib/useApi';
import { useToast } from '@/lib/providers';
import { money, date, plural, num } from '@/lib/format';

function Track({ b }) {
  if (b.bookingstatus === 'Cancelled') {
    return (
      <div className="s-status-track" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div className="s-status-step done">Requested · {date(b.bookingdate)}</div>
        <div className="s-status-step cancelled current">Cancelled</div>
      </div>
    );
  }
  const steps = [
    { label: 'Requested', when: b.bookingdate, done: true },
    { label: 'Confirmed', done: ['Confirmed', 'Completed'].includes(b.bookingstatus) },
    { label: 'Picked up', when: b.actualpickupdate, done: !!b.actualpickupdate },
    { label: 'Returned', when: b.actualreturndate, done: !!b.actualreturndate },
  ];
  const current = steps.filter((s) => s.done).length - 1;
  return (
    <div className="s-status-track">
      {steps.map((s, i) => (
        <div key={s.label} className={`s-status-step ${s.done ? 'done' : ''} ${i === current ? 'current' : ''}`}>
          {s.label}{s.when ? ` · ${date(s.when, { noYear: true })}` : ''}
        </div>
      ))}
    </div>
  );
}

function PayForm({ b, onPaid }) {
  const toast = useToast();
  const open = Math.max(0, Math.round((b.balancedue - b.pendingpayments) * 100) / 100);
  const [f, setF] = useState({ paymentMethod: 'Mobile Money', amountPaid: String(open), referenceNumber: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const updated = await customerApi(`/customer/bookings/${b.bookingid}/payments`, {
        method: 'POST',
        body: { ...f, amountPaid: Number(f.amountPaid) },
      });
      toast('Payment sent. The cashier will confirm it shortly.');
      onPaid(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="stack">
      <p className="muted small">
        Paid by card, mobile money or bank transfer? Enter the amount and the transaction reference. The cashier checks it
        and marks it as paid. Cash is paid at the desk.
      </p>
      {error && <div className="alert alert-red"><TriangleAlert /><div>{error}</div></div>}
      <Segmented full options={['Mobile Money', 'Card', 'Bank']} value={f.paymentMethod} onChange={(m) => setF({ ...f, paymentMethod: m })} />
      <div className="s-form-grid">
        <label className="field">
          <span className="label">Amount</span>
          <input className="s-input" type="number" min="0.01" max={open} step="0.01" value={f.amountPaid} onChange={(e) => setF({ ...f, amountPaid: e.target.value })} required />
          <span className="hint">Up to {money(open)}</span>
        </label>
        <label className="field">
          <span className="label">Reference number</span>
          <input className="s-input mono" value={f.referenceNumber} onChange={(e) => setF({ ...f, referenceNumber: e.target.value })} maxLength={60} required placeholder="e.g. QK7XH2LM9P" />
        </label>
      </div>
      <div><button className="s-btn" disabled={busy || open <= 0}>{busy ? <LoaderCircle className="spin" /> : <Send />} Send payment details</button></div>
    </form>
  );
}

function Detail() {
  const { id } = useParams();
  const toast = useToast();
  const { data, error, loading, reload } = useCustomerApi(`/customer/bookings/${id}`);
  const [b, setB] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const booking = b && b.bookingid === Number(id) ? b : data;

  if (loading && !booking) return <Loading />;
  if (error) {
    return (
      <div className="alert alert-red"><TriangleAlert /><div>{error.status === 404 ? 'We could not find this booking in your account.' : error.message}</div></div>
    );
  }
  if (!booking) return null;
  const open = Math.round((booking.balancedue - booking.pendingpayments) * 100) / 100;

  async function cancel() {
    setBusy(true);
    try {
      setB(await customerApi(`/customer/bookings/${booking.bookingid}/cancel`, { method: 'POST' }));
      toast('Your booking has been cancelled.');
      setConfirmCancel(false);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Link href="/account" className="s-crumbs"><ChevronLeft /> All bookings</Link>

      <div className="s-section-card s-booking-head">
        <div className="s-booking-head-top">
          <div>
            <div className="row-wrap" style={{ gap: 10, marginBottom: 8 }}><TripBadge b={booking} /><span className="muted small">Booking #{booking.bookingid}</span></div>
            <h1>{booking.make} {booking.model}</h1>
            <div className="s-booking-sub">
              <span className="row" style={{ gap: 6 }}><ColourDot colour={booking.colour} /> {booking.colour}</span>·<span>{booking.categoryname}</span>
              {booking.registrationnumber && <>·<span className="plate" style={{ color: '#111', background: '#fde047', borderColor: '#ca8a04' }}>{booking.registrationnumber}</span></>}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.04em' }}>{money(booking.totalamount)}</div>
            <div className="muted small">{booking.bookingstatus === 'Cancelled' ? 'cancelled' : 'total'}</div>
          </div>
        </div>
        <div className="s-booking-photo"><CarMedia v={booking} eager /></div>
      </div>

      <div className="s-section-card">
        <h2><CalendarDays /> Trip</h2>
        <Track b={booking} />
        <div className="s-lines" style={{ marginTop: 18 }}>
          <div><span className="muted">Pickup</span><b>{date(booking.pickupdate)}</b></div>
          <div><span className="muted">Return</span><b>{date(booking.expectedreturndate)}</b></div>
          <div><span className="muted">Days booked</span><span>{plural(booking.planneddays, 'day')}</span></div>
          {booking.extradays > 0 && <div><span className="text-red">Late return</span><span className="text-red">+{plural(booking.extradays, 'day')}</span></div>}
        </div>
        {booking.bookingstatus === 'Pending' && (
          <div className="alert alert-blue" style={{ marginTop: 16 }}><Info /><div>Our desk will check the car and your licence and confirm this booking. You don&apos;t need to do anything.</div></div>
        )}
        {booking.bookingstatus === 'Confirmed' && !booking.rentalstatus && (
          <div className="alert alert-green" style={{ marginTop: 16 }}><CircleCheck /><div>Confirmed! Bring your driving licence to the desk on {date(booking.pickupdate)} to collect the keys.</div></div>
        )}
      </div>

      {booking.rental && (
        <div className="s-section-card">
          <h2><KeyRound /> Handover</h2>
          <div className="s-lines">
            <div><span className="muted">Picked up</span><span>{date(booking.rental.actualpickupdate)}</span></div>
            <div><span className="muted"><Gauge size={14} style={{ verticalAlign: -2 }} /> Odometer at pickup</span><span>{num(booking.rental.pickupmileage)} km</span></div>
            {booking.rental.pickupfuellevel && <div><span className="muted"><Fuel size={14} style={{ verticalAlign: -2 }} /> Fuel at pickup</span><span>{booking.rental.pickupfuellevel}</span></div>}
            {booking.rental.actualreturndate && (
              <>
                <div><span className="muted">Returned</span><span>{date(booking.rental.actualreturndate)}</span></div>
                <div><span className="muted">Odometer at return</span><span>{num(booking.rental.returnmileage)} km ({num(booking.rental.returnmileage - booking.rental.pickupmileage)} km driven)</span></div>
                {booking.rental.returnfuellevel && <div><span className="muted">Fuel at return</span><span>{booking.rental.returnfuellevel}</span></div>}
              </>
            )}
          </div>
        </div>
      )}

      <div className="s-section-card">
        <h2><Receipt /> Price</h2>
        <div className="s-lines">
          <div><span className="muted">{money(booking.agreeddailyrate)} × {plural(booking.chargeabledays, 'day')}</span><span>{money(booking.bookingstatus === 'Cancelled' ? 0 : booking.rentalamount)}</span></div>
          {booking.extras.map((x) => (
            <div key={x.extraid}>
              <span className="muted">{x.quantity > 1 ? `${x.quantity} × ` : ''}{x.extraname}{x.pricetype === 'PerDay' ? ` (${money(x.unitprice)}/day)` : ''}</span>
              <span>{money(booking.bookingstatus === 'Cancelled' ? 0 : x.amount)}</span>
            </div>
          ))}
          <div className="s-total"><span>Total</span><span>{money(booking.totalamount)}</span></div>
          <div><span className="muted">Paid</span><span className="text-green">{money(booking.totalpaid - booking.totalrefunded)}</span></div>
          {booking.pendingpayments > 0 && <div><span className="muted">Waiting for confirmation</span><span className="text-amber">{money(booking.pendingpayments)}</span></div>}
          <div><b>{booking.balancedue < 0 ? 'Refund due to you' : 'Left to pay'}</b><b>{money(Math.abs(booking.balancedue))}</b></div>
        </div>
      </div>

      <div className="s-section-card">
        <h2><Wallet /> Payments</h2>
        {booking.payments.length === 0 ? <p className="muted small">No payments yet.</p> : (
          <div className="table-wrap" style={{ border: '1px solid var(--border)', borderRadius: 12, marginBottom: 18 }}>
            <table className="table">
              <thead><tr><th>Date</th><th>Method</th><th>Reference</th><th>Status</th><th className="num">Amount</th></tr></thead>
              <tbody>
                {booking.payments.map((pm) => (
                  <tr key={pm.paymentid}>
                    <td>{date(pm.paymentdate)}</td>
                    <td>{pm.paymentmethod}</td>
                    <td className="mono muted">{pm.referencenumber || '—'}</td>
                    <td><StatusBadge status={pm.paymentstatus} label={pm.paymentstatus === 'Pending' ? 'Checking' : undefined} /></td>
                    <td className="num">{money(pm.amountpaid)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {booking.bookingstatus !== 'Cancelled' && open > 0 && <PayForm key={booking.payments.length} b={booking} onPaid={(u) => setB(u)} />}
        {booking.bookingstatus !== 'Cancelled' && open <= 0 && booking.totalamount > 0 && (
          <div className="alert alert-green"><CircleCheck /><div>{booking.pendingpayments > 0 ? 'Your payment covers the total. It will show as paid once the cashier confirms it.' : 'This booking is fully paid. Thank you!'}</div></div>
        )}
        {booking.bookingstatus === 'Cancelled' && booking.totalpaid - booking.totalrefunded > 0 && (
          <div className="alert alert-blue"><Info /><div>You paid {money(booking.totalpaid - booking.totalrefunded)} for this cancelled booking. The desk will refund it.</div></div>
        )}
      </div>

      {booking.cancancel && (
        <div className="s-section-card">
          <h2><Ban /> Change of plans?</h2>
          <p className="muted small">You can cancel for free until the car is picked up. To change dates, cancel and book again, or call the desk.</p>
          <div style={{ marginTop: 14 }}><button className="btn btn-outline" style={{ color: 'var(--red)' }} onClick={() => setConfirmCancel(true)}><Ban /> Cancel booking</button></div>
        </div>
      )}

      <ConfirmDialog open={confirmCancel} onClose={() => setConfirmCancel(false)} onConfirm={cancel} busy={busy} title="Cancel this booking?" confirmLabel="Yes, cancel it">
        Your {booking.make} {booking.model} for {date(booking.pickupdate)} to {date(booking.expectedreturndate)} will be released for other customers.
        {booking.totalpaid > 0 && ' Any payment you made will be refunded by the desk.'}
      </ConfirmDialog>
    </>
  );
}

export default function BookingPage() {
  return (
    <AccountShell>
      <Detail />
    </AccountShell>
  );
}
