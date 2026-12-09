'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Search, UserPlus, Check, Minus, Plus, CalendarDays, CarFront, CircleCheck, ArrowRight, ArrowLeft,
  TriangleAlert, Layers, IdCard,
} from 'lucide-react';
import { RequirePermission } from '@/components/AppShell';
import { PageHeader, Card, Field, StatusBadge, Plate, EmptyState, Spinner, Segmented, Figures, SkeletonRows } from '@/components/ui';
import { CustomerFormModal } from '@/components/CustomerForm';
import { useApi, useDebounced } from '@/lib/useApi';
import { api } from '@/lib/api';
import { money, date, todayISO, addDays, daysBetween, plural } from '@/lib/format';

function Steps({ step }) {
  const items = ['Customer', 'Dates', 'Vehicles', 'Review'];
  return (
    <div className="steps">
      {items.map((label, i) => (
        <span key={label} className="row" style={{ gap: 8 }}>
          {i > 0 && <span className="step-sep" />}
          <span className={`step ${step === i ? 'active' : ''} ${step > i ? 'done' : ''}`}>
            <span className="step-num">{step > i ? <Check size={13} /> : i + 1}</span>
            {label}
          </span>
        </span>
      ))}
    </div>
  );
}

function NewBooking() {
  const params = useSearchParams();
  const [step, setStep] = useState(0);
  const [customer, setCustomer] = useState(null);
  const [custSearch, setCustSearch] = useState('');
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [pickupDate, setPickupDate] = useState(params.get('from') || todayISO());
  const [days, setDays] = useState(Math.max(1, daysBetween(params.get('from') || todayISO(), params.get('to') || addDays(todayISO(), 3))));
  const [categoryId, setCategoryId] = useState('');
  const [selected, setSelected] = useState(() => (params.get('vehicle') ? [Number(params.get('vehicle'))] : []));
  const [status, setStatus] = useState('Confirmed');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const returnDate = addDays(pickupDate, days);
  const q = useDebounced(custSearch);
  const customers = useApi('/customers', { search: q });
  const categories = useApi('/categories');
  const avail = useApi(days > 0 ? '/vehicles/availability' : null, { from: pickupDate, to: returnDate });

  // The full list of vehicles free for these dates; the category filter is applied on screen
  // so vehicles selected in another category stay selected.
  const available = useMemo(() => avail.data?.vehicles || [], [avail.data]);
  const shown = categoryId ? available.filter((v) => String(v.categoryid) === categoryId) : available;
  useEffect(() => {
    // After a date change, drop selected vehicles that are no longer free.
    if (avail.data && avail.data.from === pickupDate && avail.data.to === returnDate) {
      setSelected((s) => s.filter((id) => available.some((v) => v.vehicleid === id)));
    }
  }, [avail.data, available, pickupDate, returnDate]);
  const selectedVehicles = selected.map((id) => available.find((v) => v.vehicleid === id)).filter(Boolean);

  const licenceOk = customer && customer.expirydate && customer.expirydate >= returnDate;
  const vehicleDays = selectedVehicles.length * days;
  const total = selectedVehicles.reduce((s, v) => s + v.dailyrate * days, 0);

  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const res = await api('/bookings', {
        method: 'POST',
        body: { customerId: customer.customerid, vehicleIds: selected, pickupDate, expectedReturnDate: returnDate, status },
      });
      setResult(res);
    } catch (err) {
      setError(err.message);
      if (err.status === 409) avail.reload();
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <div className="page" style={{ maxWidth: 820 }}>
        <Card>
          <div className="stack" style={{ alignItems: 'center', textAlign: 'center', padding: '12px 0' }}>
            <span className="success-check"><CircleCheck /></span>
            <h1 className="page-title">{result.numberOfVehicles > 1 ? `${result.numberOfVehicles} bookings created` : 'Booking created'}</h1>
            <p className="muted">
              {customer.firstname} {customer.lastname} · {plural(result.numberOfVehicles, 'vehicle')} × {plural(result.numberOfDays, 'day')} ={' '}
              {plural(result.vehicleDays, 'vehicle-day')} · {money(result.totalAmount)}
            </p>
          </div>
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table className="table">
              <thead><tr><th>Booking</th><th>Vehicle</th><th>Dates</th><th className="num">Days</th><th className="num">Total</th><th>Status</th></tr></thead>
              <tbody>
                {result.bookings.map((b) => (
                  <tr key={b.bookingid}>
                    <td><Link className="mono strong" href={`/dashboard/bookings/${b.bookingid}`}>#{b.bookingid}</Link></td>
                    <td><Plate>{b.registrationnumber}</Plate> <span className="muted small">{b.make} {b.model}</span></td>
                    <td className="nowrap">{date(b.pickupdate)} → {date(b.expectedreturndate)}</td>
                    <td className="num">{b.planneddays}</td>
                    <td className="num">{money(b.totalamount)}</td>
                    <td><StatusBadge status={b.bookingstatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row" style={{ justifyContent: 'center', marginTop: 20 }}>
            <Link href={`/dashboard/bookings/${result.bookings[0].bookingid}`} className="btn">Open booking <ArrowRight /></Link>
            <button className="btn btn-outline" onClick={() => { setResult(null); setSelected([]); setStep(0); setCustomer(null); }}>New booking</button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="page">
      <PageHeader back={{ href: '/dashboard/bookings', label: 'Bookings' }} title="New booking" description="Choose the customer, the dates and one or more vehicles. Each vehicle gets its own booking." />
      <Steps step={step} />

      <div className="grid-main-side">
        <div className="stack">
          {step === 0 && (
            <Card
              title="Who is renting?"
              description="Select a registered customer. The licence must be valid until the return date."
              actions={<button className="btn btn-outline btn-sm" onClick={() => setShowNewCustomer(true)}><UserPlus /> New customer</button>}
            >
              <div className="stack-sm">
                <div className="input-icon">
                  <Search />
                  <input className="input" placeholder="Search name, phone, email or licence number" value={custSearch} onChange={(e) => setCustSearch(e.target.value)} autoFocus />
                </div>
                {customers.loading && !customers.data ? (
                  <SkeletonRows rows={4} />
                ) : customers.data?.length ? (
                  <div className="pick-list">
                    {customers.data.map((c) => (
                      <button key={c.customerid} type="button" className={`pick-item ${customer?.customerid === c.customerid ? 'selected' : ''}`} onClick={() => setCustomer(c)}>
                        <span className="avatar">{c.firstname[0]}{c.lastname[0]}</span>
                        <div className="grow">
                          <div className="cell-main">{c.firstname} {c.lastname}</div>
                          <div className="cell-sub">{c.phonenumber}{c.licensenumber ? ` · ${c.licensenumber}` : ''}</div>
                        </div>
                        <StatusBadge status={c.licensestatus} label={`Licence ${c.licensestatus.toLowerCase()}`} />
                        {customer?.customerid === c.customerid && <Check size={18} className="text-blue" />}
                      </button>
                    ))}
                  </div>
                ) : (
                  <EmptyState title="No customers found" action={<button className="btn btn-sm" onClick={() => setShowNewCustomer(true)}><UserPlus /> Register customer</button>} />
                )}
              </div>
            </Card>
          )}

          {step === 1 && (
            <Card title="When?" description="Set the pickup date and either the number of days or the return date.">
              <div className="form-grid">
                <Field label="Pickup date" required>
                  <input className="input" type="date" value={pickupDate} min={todayISO()} onChange={(e) => e.target.value && setPickupDate(e.target.value)} />
                </Field>
                <Field label="Number of days" required hint="1 day minimum; the return day is not charged">
                  <div className="stepper">
                    <button type="button" className="btn btn-outline btn-icon" onClick={() => setDays((d) => Math.max(1, d - 1))} aria-label="One day less"><Minus /></button>
                    <input className="input" type="number" min="1" max="365" value={days} onChange={(e) => setDays(Math.min(365, Math.max(1, Number(e.target.value) || 1)))} />
                    <button type="button" className="btn btn-outline btn-icon" onClick={() => setDays((d) => Math.min(365, d + 1))} aria-label="One day more"><Plus /></button>
                  </div>
                </Field>
                <Field label="Expected return date" className="span-2">
                  <input className="input" type="date" value={returnDate} min={addDays(pickupDate, 1)} onChange={(e) => e.target.value && setDays(Math.max(1, daysBetween(pickupDate, e.target.value)))} />
                </Field>
              </div>
              <div className="row-wrap" style={{ marginTop: 14 }}>
                <span className="small muted">Quick pick:</span>
                {[1, 3, 7, 14, 30].map((n) => (
                  <button key={n} type="button" className={`btn btn-sm ${days === n ? '' : 'btn-outline'}`} onClick={() => setDays(n)}>
                    {n === 7 ? '1 week' : n === 14 ? '2 weeks' : n === 30 ? '30 days' : plural(n, 'day')}
                  </button>
                ))}
              </div>
              {customer && !licenceOk && (
                <div className="alert alert-red" style={{ marginTop: 16 }}>
                  <TriangleAlert />
                  <div>{customer.licensestatus === 'Missing' ? 'This customer has no licence on file.' : `The licence expires on ${date(customer.expirydate)}, before the return date.`} Choose earlier dates or update the licence.</div>
                </div>
              )}
            </Card>
          )}

          {step === 2 && (
            <Card
              title="Which vehicles?"
              description={`${avail.data ? plural(shown.length, 'vehicle') : 'Vehicles'} free from ${date(pickupDate)} to ${date(returnDate)}. Select one or more.`}
              actions={
                <select className="select" style={{ width: 180 }} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  <option value="">All categories</option>
                  {(categories.data || []).map((c) => <option key={c.categoryid} value={c.categoryid}>{c.categoryname}</option>)}
                </select>
              }
            >
              {avail.loading && !avail.data ? (
                <SkeletonRows rows={3} />
              ) : shown.length ? (
                <div className="vehicle-grid">
                  {shown.map((v) => {
                    const on = selected.includes(v.vehicleid);
                    return (
                      <button key={v.vehicleid} type="button" className={`vehicle-card ${on ? 'selected' : ''}`} onClick={() => toggle(v.vehicleid)} aria-pressed={on}>
                        <span className="check">{on && <Check />}</span>
                        <span className="vc-name">{v.make} {v.model}</span>
                        <span className="row-wrap"><Plate>{v.registrationnumber}</Plate><span className="badge no-dot">{v.categoryname}</span></span>
                        <span className="small muted">{v.manufacturingyear || '—'} · {v.colour || '—'}{v.vehiclestatus === 'Rented' ? ' · back before pickup' : ''}</span>
                        <span className="between">
                          <span className="vc-rate">{money(v.dailyrate)} <small>/ day</small></span>
                          <span className="small strong">{money(v.dailyrate * days)}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <EmptyState icon={CarFront} title="No vehicles free for these dates">Try other dates or another category.</EmptyState>
              )}
            </Card>
          )}

          {step === 3 && (
            <Card title="Review" description="Check the details, then save.">
              <div className="stack">
                <Figures
                  items={[
                    { label: 'Number of vehicles', value: selectedVehicles.length, icon: CarFront },
                    { label: 'Number of days', value: days, icon: CalendarDays },
                    { label: 'Vehicle-days', value: vehicleDays, icon: Layers },
                    { label: 'Total', value: money(total), highlight: true },
                  ]}
                />
                <div className="table-wrap" style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
                  <table className="table">
                    <thead><tr><th>Vehicle</th><th className="num">Rate</th><th className="num">Days</th><th className="num">Subtotal</th></tr></thead>
                    <tbody>
                      {selectedVehicles.map((v) => (
                        <tr key={v.vehicleid}>
                          <td><span className="cell-main">{v.make} {v.model}</span> <Plate>{v.registrationnumber}</Plate></td>
                          <td className="num">{money(v.dailyrate)}</td>
                          <td className="num">{days}</td>
                          <td className="num strong">{money(v.dailyrate * days)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot><tr><td>{plural(selectedVehicles.length, 'vehicle')} × {plural(days, 'day')}</td><td /><td className="num">{vehicleDays}</td><td className="num">{money(total)}</td></tr></tfoot>
                  </table>
                </div>
                <Field label="Save as">
                  <Segmented options={[{ value: 'Confirmed', label: 'Confirmed (vehicle reserved)' }, { value: 'Pending', label: 'Pending (confirm later)' }]} value={status} onChange={setStatus} />
                </Field>
                {error && <div className="alert alert-red"><TriangleAlert /><div>{error}</div></div>}
              </div>
            </Card>
          )}

          <div className="between">
            <button className="btn btn-outline" disabled={step === 0} onClick={() => setStep((s) => s - 1)}><ArrowLeft /> Back</button>
            {step < 3 ? (
              <button
                className="btn"
                disabled={(step === 0 && !customer) || (step === 1 && !licenceOk) || (step === 2 && !selectedVehicles.length)}
                onClick={() => setStep((s) => s + 1)}
              >
                Continue <ArrowRight />
              </button>
            ) : (
              <button className="btn btn-accent" disabled={busy || !selectedVehicles.length} onClick={submit}>
                {busy ? <Spinner /> : <CircleCheck />} Create {selectedVehicles.length > 1 ? `${selectedVehicles.length} bookings` : 'booking'}
              </button>
            )}
          </div>
        </div>

        <div className="sticky-side">
          <Card title="Summary">
            <dl className="dl">
              <dt>Customer</dt>
              <dd>{customer ? `${customer.firstname} ${customer.lastname}` : <span className="muted">Not selected</span>}</dd>
              {customer && (<><dt>Licence</dt><dd><StatusBadge status={licenceOk ? 'Valid' : customer.licensestatus === 'Missing' ? 'Missing' : 'Expired'} label={licenceOk ? `Valid to ${date(customer.expirydate)}` : undefined} /></dd></>)}
              <div className="sep" />
              <dt>Pickup</dt><dd>{date(pickupDate)}</dd>
              <dt>Return</dt><dd>{date(returnDate)}</dd>
              <dt className="strong">Number of days</dt><dd className="strong">{days}</dd>
              <dt className="strong">Number of vehicles</dt><dd className="strong">{selectedVehicles.length}</dd>
              <dt>Vehicle-days</dt><dd>{vehicleDays}</dd>
              {selectedVehicles.length > 0 && <div className="sep" />}
              {selectedVehicles.map((v) => (
                <span key={v.vehicleid} style={{ display: 'contents' }}>
                  <dt className="small">{v.registrationnumber} · {days} × {money(v.dailyrate)}</dt>
                  <dd className="small">{money(v.dailyrate * days)}</dd>
                </span>
              ))}
              <div className="sep" />
              <dt className="total">Estimated total</dt><dd className="total">{money(total)}</dd>
            </dl>
            <p className="hint" style={{ marginTop: 12 }}>
              <IdCard size={12} style={{ verticalAlign: -2 }} /> Late returns are charged at the same daily rate for each extra day.
            </p>
          </Card>
        </div>
      </div>

      <CustomerFormModal
        open={showNewCustomer}
        onClose={() => setShowNewCustomer(false)}
        onSaved={(c) => { setShowNewCustomer(false); setCustomer(c); customers.reload(); }}
      />
    </div>
  );
}

export default function NewBookingPage() {
  return (
    <RequirePermission perm="editBookings">
      <Suspense>
        <NewBooking />
      </Suspense>
    </RequirePermission>
  );
}
