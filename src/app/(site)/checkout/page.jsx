'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Check, ChevronLeft, ArrowRight, Minus, Plus, CircleCheck, CircleX, TriangleAlert, IdCard, LogIn, UserPlus,
  PartyPopper, CalendarDays, Info, ShieldCheck, LoaderCircle,
} from 'lucide-react';
import { extraIcon } from '@/components/site/extraIcons';
import LicenceForm from '@/components/site/LicenceForm';
import { Loading } from '@/components/ui';
import { customerApi } from '@/lib/api';
import { CarMedia } from '@/components/site/CarCard';
import { useCustomerApi, useDebounced } from '@/lib/useApi';
import { useCustomer } from '@/lib/providers';
import { money, plural, date, daysBetween } from '@/lib/format';
import { paintHex } from '@/lib/colours';

const STEPS = ['Protection', 'Extras', 'Your details', 'Review'];
const PLAN_POINTS = {
  none: [['yes', 'Cover set out in your rental agreement'], ['no', 'You pay the full excess if the car is damaged'], ['no', 'Glass and tyres not covered']],
  'Basic Protection': [['yes', 'Collision damage waiver'], ['yes', 'Excess reduced to 500'], ['no', 'Glass and tyres not covered']],
  'Full Protection': [['yes', 'Zero excess, nothing to pay for damage'], ['yes', 'Theft, glass, tyres and windscreen'], ['yes', 'The worry-free choice']],
};
const STORE = 'vrms_checkout';

function Checkout() {
  const params = useSearchParams();
  const router = useRouter();
  const vehicleId = params.get('vehicle');
  const from = params.get('from');
  const to = params.get('to');
  const { customer, ready, refresh } = useCustomer();

  const vehicle = useCustomerApi(vehicleId ? `/public/vehicles/${vehicleId}` : null);
  const extrasList = useCustomerApi('/public/extras');
  const me = useCustomerApi(customer ? '/customer/me' : null);

  const [step, setStep] = useState(0);
  const [plan, setPlan] = useState(null); // ExtraID of the protection plan, or null
  const [qty, setQty] = useState({}); // ExtraID -> quantity
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);

  // Keep the choices across the sign-in / sign-up detour. Saving waits until
  // the saved choices have been restored; otherwise the first save would
  // overwrite them with the empty defaults before they are read.
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE) || 'null');
      if (saved && saved.vehicleId === vehicleId && saved.from === from && saved.to === to) {
        setPlan(saved.plan);
        setQty(saved.qty || {});
        setStep(saved.step || 0);
      }
    } catch { /* ignore */ }
    setRestored(true);
  }, [vehicleId, from, to]);
  useEffect(() => {
    if (restored && !done) sessionStorage.setItem(STORE, JSON.stringify({ vehicleId, from, to, plan, qty, step }));
  }, [restored, vehicleId, from, to, plan, qty, step, done]);

  const protection = (extrasList.data || []).filter((x) => x.extratype === 'Protection');
  const addons = (extrasList.data || []).filter((x) => x.extratype !== 'Protection');
  const selected = useMemo(() => {
    const list = Object.entries(qty).filter(([, n]) => n > 0).map(([extraId, quantity]) => ({ extraId: Number(extraId), quantity }));
    if (plan) list.push({ extraId: plan, quantity: 1 });
    return list;
  }, [qty, plan]);

  // Server-side price: the same formula the booking will be billed with
  const body = useDebounced(JSON.stringify({ vehicleId: Number(vehicleId), pickupDate: from, returnDate: to, extras: selected }), 200);
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  useEffect(() => {
    if (!vehicleId || !from || !to) return;
    let stale = false;
    customerApi('/public/quote', { method: 'POST', body: JSON.parse(body), auth: false })
      .then((q) => { if (!stale) { setQuote(q); setQuoteError(''); } })
      .catch((e) => { if (!stale) setQuoteError(e.message); });
    return () => { stale = true; };
  }, [body, vehicleId, from, to]);

  if (!vehicleId || !from || !to) {
    return (
      <div className="s-container s-section">
        <div className="empty">
          <div className="empty-icon"><CalendarDays size={20} /></div>
          <div className="empty-title">Choose a car and dates first</div>
          <Link href="/cars" className="s-btn s-btn-sm">Browse cars</Link>
        </div>
      </div>
    );
  }
  if (done) return <Success booking={done} />;
  if ((vehicle.loading && !vehicle.data) || (extrasList.loading && !extrasList.data)) return <div className="s-container"><Loading label="Preparing your booking…" /></div>;
  if (vehicle.error) {
    return <div className="s-container s-section"><div className="alert alert-red"><TriangleAlert /><div>{vehicle.error.message}</div></div></div>;
  }
  const v = vehicle.data;
  const days = daysBetween(from, to);
  const profile = me.data?.customer;
  const licenceOk = profile && profile.licensenumber && profile.expirydate >= to;
  const unavailable = quote && quote.available === false;

  const setN = (x, n) => setQty((q) => ({ ...q, [x.extraid]: Math.max(0, Math.min(x.maxquantity, n)) }));

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      const b = await customerApi('/customer/bookings', { method: 'POST', body: { vehicleId: Number(vehicleId), pickupDate: from, returnDate: to, extras: selected } });
      sessionStorage.removeItem(STORE);
      setDone(b);
      refresh();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const next = `/checkout?vehicle=${vehicleId}&from=${from}&to=${to}`;
  const canNext = step !== 2 || (customer && licenceOk);

  return (
    <div className="s-container">
      <div className="s-page-head" style={{ paddingBottom: 22 }}>
        <Link href={`/cars/${vehicleId}?from=${from}&to=${to}`} className="s-crumbs"><ChevronLeft /> Back to the car</Link>
        <h1>Complete your booking</h1>
        <p>{v.make} {v.model} · {date(from)} → {date(to)} · {plural(days, 'day')}</p>
      </div>

      <div className="s-checkout">
        <div>
          <div className="s-progress">
            {STEPS.map((s, i) => (
              <button key={s} type="button" className={`s-progress-step ${i === step ? 'active' : ''} ${i < step ? 'done' : ''}`}
                onClick={() => i < step && setStep(i)} style={{ cursor: i < step ? 'pointer' : 'default' }}>
                <i>{i < step ? <Check /> : i + 1}</i>{s}
              </button>
            ))}
          </div>

          {unavailable && (
            <div className="alert alert-red" style={{ marginBottom: 16 }}>
              <TriangleAlert /><div>{quote.inWorkshop ? 'This car is in for a service, so it cannot be booked right now.' : 'This car was just booked by someone else for these dates.'} <Link href={`/cars?from=${from}&to=${to}`} className="s-link">See cars that are free</Link></div>
            </div>
          )}

          {step === 0 && (
            <div className="s-panel">
              <h2>How would you like to be protected?</h2>
              <p>Choose a protection plan for {plural(days, 'day')}. You can only pick one.</p>
              <div className="s-plans">
                <PlanCard active={!plan} onClick={() => setPlan(null)} title="No added protection" price={0} points={PLAN_POINTS.none} />
                {protection.map((x) => (
                  <PlanCard key={x.extraid} active={plan === x.extraid} onClick={() => setPlan(x.extraid)} title={x.extraname}
                    price={x.price} perDay={x.pricetype === 'PerDay'} points={PLAN_POINTS[x.extraname] || [['yes', x.description]]}
                    badge={x.extraname === 'Full Protection' ? 'Most popular' : null} />
                ))}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="s-panel">
              <h2>Add extras</h2>
              <p>Everything is optional. Prices are fixed when you book.</p>
              <div className="s-addon-list">
                {addons.map((x) => {
                  const Icon = extraIcon(x.extraname, x.extratype);
                  const n = qty[x.extraid] || 0;
                  const amount = x.pricetype === 'PerDay' ? x.price * days : x.price;
                  return (
                    <div key={x.extraid} className={`s-addon ${n ? 'on' : ''}`}>
                      <span className="s-extra-icon"><Icon /></span>
                      <div className="s-addon-info">
                        <b>{x.extraname}</b>
                        <p>{x.description}</p>
                      </div>
                      <div className="s-addon-price">
                        <b>{money(x.price)}</b>
                        <span className="muted">{x.pricetype === 'PerDay' ? `/day · ${money(amount)} total` : 'per rental'}</span>
                      </div>
                      {x.maxquantity > 1 ? (
                        <div className="s-qty" aria-label={`${x.extraname} quantity`}>
                          <button type="button" onClick={() => setN(x, n - 1)} disabled={!n} aria-label="Fewer"><Minus /></button>
                          <span>{n}</span>
                          <button type="button" onClick={() => setN(x, n + 1)} disabled={n >= x.maxquantity} aria-label="More"><Plus /></button>
                        </div>
                      ) : (
                        <button type="button" role="switch" aria-checked={!!n} aria-label={x.extraname} className={`s-toggle ${n ? 'on' : ''}`} onClick={() => setN(x, n ? 0 : 1)} />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="s-panel">
              <h2>Your details</h2>
              {!ready ? <Loading /> : !customer ? (
                <div className="stack" style={{ marginTop: 16 }}>
                  <p className="muted">Sign in or create a free account to finish. Your choices are saved.</p>
                  <div className="row-wrap" style={{ gap: 10 }}>
                    <Link href={`/login?next=${encodeURIComponent(next)}`} className="s-btn"><LogIn /> Sign in</Link>
                    <Link href={`/account/register?next=${encodeURIComponent(next)}`} className="s-btn s-btn-ghost"><UserPlus /> Create an account</Link>
                  </div>
                </div>
              ) : !profile ? <Loading /> : (
                <div className="stack" style={{ marginTop: 16, gap: 18 }}>
                  <div className="s-lines" style={{ padding: 16, borderRadius: 14, background: 'var(--muted-2)', border: '1px solid var(--border)' }}>
                    <div><span className="muted">Name</span><b>{profile.firstname} {profile.lastname}</b></div>
                    <div><span className="muted">Email</span><span>{profile.email}</span></div>
                    <div><span className="muted">Phone</span><span>{profile.phonenumber}</span></div>
                  </div>
                  {licenceOk ? (
                    <div className="alert alert-green"><IdCard /><div>Driving licence <b className="mono">{profile.licensenumber}</b> is valid until {date(profile.expirydate)}. Bring it when you pick up the car.</div></div>
                  ) : (
                    <div className="stack">
                      <div className="alert alert-amber">
                        <TriangleAlert />
                        <div>
                          {profile.licensenumber
                            ? <>Your licence expires on {date(profile.expirydate)}, before this rental ends. Please enter your renewed licence.</>
                            : <>Add your driving licence to continue. It must be valid until {date(to)}.</>}
                        </div>
                      </div>
                      <LicenceForm profile={profile} onSaved={() => me.reload()} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="s-panel">
              <h2>Review and confirm</h2>
              <p>Check everything below. You can still cancel for free until pickup.</p>
              <div className="s-lines" style={{ marginTop: 18 }}>
                <div><span className="muted">Car</span><b>{v.make} {v.model} ({v.colour})</b></div>
                <div><span className="muted">Pickup</span><span>{date(from)}</span></div>
                <div><span className="muted">Return</span><span>{date(to)}</span></div>
                <div><span className="muted">Driver</span><span>{profile?.firstname} {profile?.lastname}</span></div>
                <div><span className="muted">Protection</span><span>{protection.find((x) => x.extraid === plan)?.extraname || 'No added protection'}</span></div>
              </div>
              <label className="row" style={{ marginTop: 20, alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}>
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ marginTop: 3, width: 16, height: 16, accentColor: 'var(--s-accent)' }} />
                <span className="small">I will bring a valid driving licence at pickup. I understand that late returns are charged as extra days at the same daily rate, and that the booking is confirmed by the rental desk.</span>
              </label>
              {error && <div className="alert alert-red" style={{ marginTop: 16 }}><TriangleAlert /><div>{error}</div></div>}
            </div>
          )}

          <div className="between" style={{ marginTop: 18 }}>
            <button type="button" className="s-btn s-btn-ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0 || busy}><ChevronLeft /> Back</button>
            {step < 3 ? (
              <button type="button" className="s-btn" onClick={() => setStep((s) => s + 1)} disabled={!canNext || unavailable}>
                Continue <ArrowRight />
              </button>
            ) : (
              <button type="button" className="s-btn s-btn-warm" onClick={confirm} disabled={!agree || busy || unavailable || !licenceOk}>
                {busy ? <LoaderCircle className="spin" /> : <ShieldCheck />} Request booking
              </button>
            )}
          </div>
        </div>

        <aside className="s-summary" style={{ '--paint': paintHex(v.colour) }}>
          <div className="s-summary-media"><CarMedia v={v} eager /></div>
          <div className="s-summary-body">
            <div>
              <b style={{ fontSize: 17 }}>{v.make} {v.model}</b>
              <div className="muted small">{v.categoryname} · {v.colour} · {v.transmission}</div>
            </div>
            <div className="s-date-pair">
              <div><label>Pickup</label><b>{date(from)}</b></div>
              <div><label>Return</label><b>{date(to)}</b></div>
            </div>
            {quoteError && <div className="alert alert-red"><TriangleAlert /><div>{quoteError}</div></div>}
            {quote && (
              <div className="s-lines">
                <div><span className="muted">{money(quote.vehicle.dailyRate)} × {plural(quote.days, 'day')}</span><span>{money(quote.rentalAmount)}</span></div>
                {quote.extras.map((x) => (
                  <div key={x.extraId}>
                    <span className="muted">{x.quantity > 1 ? `${x.quantity} × ` : ''}{x.name}{x.priceType === 'PerDay' ? ` (${plural(quote.days, 'day')})` : ''}</span>
                    <span>{money(x.amount)}</span>
                  </div>
                ))}
                <div className="s-total"><span>Total</span><span>{money(quote.total)}</span></div>
              </div>
            )}
            <div className="s-note">{quote?.available === false ? <CircleX style={{ color: 'var(--red)' }} /> : <CircleCheck />} {quote?.available === false ? 'Not available for these dates' : 'Free cancellation until pickup'}</div>
            <div className="s-note"><Info style={{ color: 'var(--muted-foreground)' }} /> Nothing is charged now. Pay online from My account or at the desk.</div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function PlanCard({ active, onClick, title, price, perDay, points, badge }) {
  return (
    <button type="button" className={`s-plan ${active ? 'active' : ''}`} onClick={onClick} aria-pressed={active}>
      {badge && <span className="s-plan-badge">{badge}</span>}
      <span className="s-radio" />
      <h3>{title}</h3>
      <div className="s-plan-price">{price ? money(price) : 'Free'}{price && perDay ? <small> /day</small> : null}</div>
      <ul>
        {points.map(([kind, text]) => (
          <li key={text} className={kind}>{kind === 'yes' ? <CircleCheck /> : <CircleX />}{text}</li>
        ))}
      </ul>
    </button>
  );
}

function Success({ booking: b }) {
  return (
    <div className="s-container">
      <div className="s-success">
        <div className="s-success-icon"><PartyPopper /></div>
        <h1>Booking request sent!</h1>
        <p className="muted" style={{ marginTop: 10, fontSize: 16 }}>
          Your {b.make} {b.model} is reserved for you while our desk confirms it. Follow the status in My account.
        </p>
        <div className="s-ref">Booking #{b.bookingid}</div>
        <div className="s-lines" style={{ textAlign: 'left', marginTop: 26, padding: 20, borderRadius: 18, border: '1px solid var(--border)', background: 'var(--s-card)' }}>
          <div><span className="muted">Dates</span><span>{date(b.pickupdate)} → {date(b.expectedreturndate)} ({plural(b.planneddays, 'day')})</span></div>
          <div><span className="muted">Car hire</span><span>{money(b.rentalamount)}</span></div>
          <div><span className="muted">Extras</span><span>{money(b.extrasamount)}</span></div>
          <div className="s-total"><span>Total</span><span>{money(b.totalamount)}</span></div>
        </div>
        <div className="hero-cta" style={{ marginTop: 26 }}>
          <Link href={`/account/bookings/${b.bookingid}`} className="s-btn">View booking <ArrowRight /></Link>
          <Link href="/cars" className="s-btn s-btn-ghost">Book another car</Link>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense>
      <Checkout />
    </Suspense>
  );
}
