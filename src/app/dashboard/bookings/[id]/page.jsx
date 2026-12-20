'use client';

import { Fragment, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  CircleCheck, Ban, KeyRound, Undo2, Wallet, Pencil, CalendarDays, Gauge, CarFront, Phone, Mail, IdCard,
  Fuel, TriangleAlert, Clock, Hourglass,
} from 'lucide-react';
import { RequirePermission } from '@/components/AppShell';
import {
  PageHeader, Card, ErrorState, Loading, BookingStatus, StatusBadge, Plate, Figures, ConfirmDialog, Alert, EmptyState,
} from '@/components/ui';
import { HandoverModal, ReturnModal, PaymentModal, EditBookingModal } from '@/components/BookingModals';
import { useApi } from '@/lib/useApi';
import { useAuth, useToast } from '@/lib/providers';
import { api } from '@/lib/api';
import { money, date, num, plural, todayISO } from '@/lib/format';

function Timeline({ b }) {
  const r = b.rental;
  const steps = [
    { label: 'Booked', when: b.bookingdate, done: true, by: b.employeename },
    { label: b.bookingstatus === 'Cancelled' ? 'Cancelled' : 'Confirmed', done: b.bookingstatus !== 'Pending', cancelled: b.bookingstatus === 'Cancelled' },
    { label: 'Handed over', when: r?.actualpickupdate, done: !!r, by: r?.employeename },
    { label: 'Returned', when: r?.actualreturndate, done: r?.rentalstatus === 'Completed' },
  ];
  return (
    <div className="stack-sm">
      {steps.map((s, i) => (
        <div key={s.label} className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <span
              className="step-num"
              style={
                s.cancelled
                  ? { background: 'var(--red-soft)', color: 'var(--red)', borderColor: 'var(--red-border)' }
                  : s.done
                    ? { background: 'var(--green-soft)', color: 'var(--green)', borderColor: 'var(--green-border)' }
                    : undefined
              }
            >
              {s.cancelled ? <Ban size={12} /> : s.done ? <CircleCheck size={13} /> : i + 1}
            </span>
            {i < steps.length - 1 && <span style={{ width: 1, height: 18, background: 'var(--border)' }} />}
          </div>
          <div className="grow" style={{ paddingTop: 2 }}>
            <div className={s.done ? 'strong' : 'muted'}>{s.label}</div>
            {(s.when || s.by) && <div className="cell-sub">{s.when && date(s.when)}{s.by && ` · ${s.by}`}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

function BookingDetail() {
  const { id } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const { data: b, error, loading, reload } = useApi(`/bookings/${id}`);
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);

  if (loading && !b) return <Loading />;
  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;

  const r = b.rental;
  const live = ['Pending', 'Confirmed'].includes(b.bookingstatus) && !r;
  const today = todayISO();
  const licenceExpired = !b.customer.expirydate || b.customer.expirydate < b.expectedreturndate;
  const close = () => setModal(null);
  const done = () => { setModal(null); reload(); };

  async function action(path, message) {
    setBusy(true);
    try {
      await api(`/bookings/${b.bookingid}/${path}`, { method: 'POST' });
      toast(message);
      setModal(null);
      reload();
    } catch (err) {
      toast(err.message, 'error', 'Could not update booking');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <PageHeader
        back={{ href: '/dashboard/bookings', label: 'Bookings' }}
        title={
          <span className="row" style={{ gap: 12 }}>
            Booking #{b.bookingid} <BookingStatus b={b} />
            {b.bookingchannel === 'Online' && <span className="badge badge-violet no-dot">Booked online</span>}
          </span>
        }
        description={`${b.customername} · ${b.make} ${b.model} (${b.registrationnumber}) · booked ${date(b.bookingdate)} ${b.bookingchannel === 'Online' ? 'by the customer on the website' : `by ${b.employeename}`}`}
        actions={
          <>
            {can('editBookings') && live && (
              <button className="btn btn-outline" onClick={() => setModal('edit')}><Pencil /> Change</button>
            )}
            {can('editBookings') && live && (
              <button className="btn btn-outline" onClick={() => setModal('cancel')}><Ban /> Cancel</button>
            )}
            {can('recordPayments') && b.bookingstatus !== 'Cancelled' && (
              <button className="btn btn-outline" onClick={() => setModal('pay')}><Wallet /> Record payment</button>
            )}
            {can('recordPayments') && b.bookingstatus === 'Cancelled' && b.totalpaid > b.totalrefunded && (
              <button className="btn btn-outline" onClick={() => setModal('pay')}><Undo2 /> Record refund</button>
            )}
            {can('editBookings') && b.bookingstatus === 'Pending' && (
              <button className="btn btn-accent" disabled={busy} onClick={() => action('confirm', 'Booking confirmed.')}><CircleCheck /> Confirm booking</button>
            )}
            {can('handleRentals') && b.bookingstatus === 'Confirmed' && !r && (
              <button className="btn btn-accent" disabled={b.pickupdate > today} title={b.pickupdate > today ? `Handover opens on ${date(b.pickupdate)}` : undefined} onClick={() => setModal('handover')}>
                <KeyRound /> Hand over vehicle
              </button>
            )}
            {can('handleRentals') && r?.rentalstatus === 'Active' && (
              <button className="btn btn-accent" onClick={() => setModal('return')}><Undo2 /> Record return</button>
            )}
          </>
        }
      />

      <div className="stack" style={{ gap: 20 }}>
        {b.isoverdue && (
          <Alert tone="red">
            <b>Overdue.</b> Expected back on {date(b.expectedreturndate)}. Each extra day is charged at {money(b.agreeddailyrate)}.
          </Alert>
        )}
        {live && licenceExpired && (
          <Alert tone="red" icon={IdCard}>
            The customer&apos;s licence is missing or expires before {date(b.expectedreturndate)}. Update it before handover.
          </Alert>
        )}
        {b.bookingstatus === 'Confirmed' && !r && b.pickupdate > today && (
          <Alert tone="blue" icon={Clock}>Confirmed. The vehicle can be handed over from {date(b.pickupdate)}.</Alert>
        )}

        <Figures
          items={[
            { label: 'Days booked', value: b.planneddays, icon: CalendarDays },
            { label: 'Days rented', value: b.actualdays ?? '—', icon: Gauge },
            { label: 'Extra days', value: b.extradays, icon: Hourglass },
            { label: 'Daily rate', value: money(b.agreeddailyrate) },
            { label: 'Total', value: money(b.totalamount) },
            { label: 'Balance due', value: money(b.balancedue), highlight: b.balancedue > 0 && b.bookingstatus !== 'Cancelled' },
          ]}
        />

        <div className="grid-main-side">
          <div className="stack" style={{ gap: 20 }}>
            <Card title="Rental" description="Handover and return details">
              {r ? (
                <div className="grid-2">
                  <dl className="dl">
                    <dt>Picked up</dt><dd>{date(r.actualpickupdate)}</dd>
                    <dt>Odometer out</dt><dd>{num(r.pickupmileage)} km</dd>
                    <dt>Fuel out</dt><dd>{r.pickupfuellevel || '—'}</dd>
                    <dt>Handled by</dt><dd>{r.employeename}</dd>
                  </dl>
                  <dl className="dl">
                    <dt>Returned</dt><dd>{r.actualreturndate ? date(r.actualreturndate) : <StatusBadge status={b.isoverdue ? 'Overdue' : 'Active'} label={b.isoverdue ? 'Overdue' : 'Still out'} />}</dd>
                    <dt>Odometer in</dt><dd>{r.returnmileage != null ? `${num(r.returnmileage)} km` : '—'}</dd>
                    <dt>Fuel in</dt><dd>{r.returnfuellevel || '—'}</dd>
                    <dt>Condition</dt><dd>{r.returncondition ? <StatusBadge status={r.returncondition} /> : '—'}</dd>
                    {r.returnmileage != null && (<><dt>Distance</dt><dd>{num(r.returnmileage - r.pickupmileage)} km</dd></>)}
                  </dl>
                </div>
              ) : (
                <EmptyState icon={KeyRound} title="Not handed over yet">
                  {b.bookingstatus === 'Pending' ? 'Confirm the booking first. Only confirmed bookings can be handed over.' : b.bookingstatus === 'Cancelled' ? 'This booking was cancelled.' : `Planned pickup on ${date(b.pickupdate)}.`}
                </EmptyState>
              )}
            </Card>

            <Card flush title="Payments" description={`${plural(b.payments.length, 'transaction')} · ${money(b.totalpaid)} paid${b.totalrefunded ? ` · ${money(b.totalrefunded)} refunded` : ''}`}>
              {b.payments.length ? (
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>Date</th><th>Method</th><th>Reference</th><th>Status</th><th className="num">Amount</th></tr></thead>
                    <tbody>
                      {b.payments.map((p) => (
                        <tr key={p.paymentid}>
                          <td>{date(p.paymentdate)}</td>
                          <td>{p.paymentmethod}</td>
                          <td className="mono small">{p.referencenumber || '—'}</td>
                          <td><StatusBadge status={p.paymentstatus} /></td>
                          <td className={`num strong ${p.paymentstatus === 'Refunded' ? 'text-red' : ''}`}>{p.paymentstatus === 'Refunded' ? '−' : ''}{money(p.amountpaid)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState icon={Wallet} title="No payments yet" />
              )}
            </Card>
          </div>

          <div className="stack" style={{ gap: 20 }}>
            <Card title="Charges">
              <dl className="dl">
                <dt>Pickup</dt><dd>{date(b.pickupdate)}</dd>
                <dt>Expected return</dt><dd>{date(b.expectedreturndate)}</dd>
                <div className="sep" />
                <dt>{plural(b.planneddays, 'day')} × {money(b.agreeddailyrate)}</dt><dd>{money(b.planneddays * b.agreeddailyrate)}</dd>
                {b.extradays > 0 && (<><dt className="text-red">Late: {plural(b.extradays, 'day')} × {money(b.agreeddailyrate)}</dt><dd className="text-red">{money(b.extradays * b.agreeddailyrate)}</dd></>)}
                {(b.extras || []).map((x) => (
                  <Fragment key={x.extraid}>
                    <dt>
                      {x.quantity > 1 ? `${x.quantity} × ` : ''}{x.extraname}
                      <span className="muted small"> · {x.pricetype === 'PerDay' ? `${money(x.unitprice)}/day × ${plural(b.chargeabledays, 'day')}` : 'per rental'}</span>
                    </dt>
                    <dd>{money(x.amount)}</dd>
                  </Fragment>
                ))}
                {b.bookingstatus === 'Cancelled' && (
                  <><dt>Cancelled</dt><dd>−{money(b.planneddays * b.agreeddailyrate + (b.extras || []).reduce((s, x) => s + x.amount, 0))}</dd></>
                )}
                <div className="sep" />
                <dt className="total">Total</dt><dd className="total">{money(b.totalamount)}</dd>
                <dt>Paid</dt><dd>{b.totalpaid > 0 ? `−${money(b.totalpaid)}` : money(0)}</dd>
                {b.totalrefunded > 0 && (<><dt>Refunded</dt><dd>+{money(b.totalrefunded)}</dd></>)}
                <dt className="total">Balance</dt><dd className={`total ${b.balancedue > 0 ? 'text-red' : ''}`}>{money(b.balancedue)}</dd>
              </dl>
              {b.currentdailyrate !== b.agreeddailyrate && (
                <p className="hint" style={{ marginTop: 12 }}>The vehicle&apos;s rate is now {money(b.currentdailyrate)}/day; this booking keeps its agreed rate.</p>
              )}
            </Card>

            <Card title="Progress"><Timeline b={b} /></Card>

            <Card title="Customer" actions={can('viewCustomers') && <Link className="btn btn-ghost btn-sm" href={`/dashboard/customers/${b.customerid}`}>Profile</Link>}>
              <div className="stack-sm">
                <div className="strong">{b.customer.firstname} {b.customer.lastname}</div>
                <div className="row small muted"><Phone size={14} /> {b.customer.phonenumber}</div>
                {b.customer.email && <div className="row small muted"><Mail size={14} /> {b.customer.email}</div>}
                <div className="row small muted"><IdCard size={14} /> {b.customer.licensenumber ? `${b.customer.licensenumber} · class ${b.customer.licenseclass} · expires ${date(b.customer.expirydate)}` : 'No licence on file'}</div>
              </div>
            </Card>

            <Card title="Vehicle" actions={<Link className="btn btn-ghost btn-sm" href={`/dashboard/vehicles/${b.vehicleid}`}>Details</Link>}>
              <div className="stack-sm">
                <div className="between"><span className="strong">{b.make} {b.model}</span><Plate>{b.registrationnumber}</Plate></div>
                <div className="row small muted"><CarFront size={14} /> {b.categoryname} · now <StatusBadge status={b.vehiclestatus} /></div>
                {b.lastmileage != null && <div className="row small muted"><Fuel size={14} /> Last odometer {num(b.lastmileage)} km</div>}
              </div>
            </Card>
          </div>
        </div>
      </div>

      <HandoverModal booking={b} open={modal === 'handover'} onClose={close} onDone={done} />
      <ReturnModal booking={b} open={modal === 'return'} onClose={close} onDone={done} />
      <PaymentModal booking={b} open={modal === 'pay'} onClose={close} onDone={done} />
      <EditBookingModal booking={b} open={modal === 'edit'} onClose={close} onDone={done} />
      <ConfirmDialog
        open={modal === 'cancel'}
        onClose={close}
        busy={busy}
        title={`Cancel booking #${b.bookingid}?`}
        confirmLabel="Cancel booking"
        onConfirm={() => action('cancel', 'Booking cancelled. It stays in the history.')}
      >
        <span className="row" style={{ alignItems: 'flex-start' }}><TriangleAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          The booking is kept in the history with status Cancelled. {b.totalpaid > 0 && `${money(b.totalpaid)} has been paid; record a refund afterwards if needed.`}
        </span>
      </ConfirmDialog>
    </div>
  );
}

export default function BookingDetailPage() {
  return (
    <RequirePermission perm="viewBookings">
      <BookingDetail />
    </RequirePermission>
  );
}
