'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  ChevronRight, Users, DoorOpen, Cog, Fuel, Briefcase, CalendarCheck2, ArrowRight, CircleCheck, TriangleAlert,
  Wrench, Info,
} from 'lucide-react';
import CarCard, { ColourDot, CarMedia } from '@/components/site/CarCard';
import AvailabilityCalendar, { busyDays, rangeIsFree } from '@/components/site/AvailabilityCalendar';
import { Loading } from '@/components/ui';
import { useCustomerApi } from '@/lib/useApi';
import { money, plural, daysBetween, date, todayISO, addDays } from '@/lib/format';

const INCLUDED = [
  'Free cancellation any time before pickup',
  'Price fixed when you book',
  'Return day not charged when you are on time',
  'Add protection, GPS, child seats and more at checkout',
];

function CarDetail() {
  const { id } = useParams();
  const params = useSearchParams();
  const router = useRouter();
  const { data: v, error, loading } = useCustomerApi(`/public/vehicles/${id}`);
  const [from, setFrom] = useState(params.get('from') || '');
  const [to, setTo] = useState(params.get('to') || '');

  useEffect(() => {
    if (!params.get('from')) {
      const t = todayISO();
      setFrom(addDays(t, 1));
      setTo(addDays(t, 4));
    }
  }, [params]);

  const busy = useMemo(() => busyDays(v?.busy), [v]);
  const days = from && to ? daysBetween(from, to) : 0;
  const free = days > 0 && rangeIsFree(busy, from, to) && !v?.inworkshop;

  if (loading && !v) return <div className="s-container"><Loading label="Loading car…" /></div>;
  if (error) {
    return (
      <div className="s-container s-section">
        <div className="empty">
          <div className="empty-icon"><TriangleAlert size={20} /></div>
          <div className="empty-title">{error.status === 404 ? 'This car is not available for rent' : 'Could not load this car'}</div>
          <div className="small">{error.status === 404 ? 'It may have been retired from the fleet.' : error.message}</div>
          <Link href="/cars" className="s-btn s-btn-sm" style={{ marginTop: 10 }}>Browse other cars</Link>
        </div>
      </div>
    );
  }
  if (!v) return null;

  const specs = [
    { icon: Users, label: 'Seats', value: v.seats },
    { icon: DoorOpen, label: 'Doors', value: v.doors },
    { icon: Cog, label: 'Gearbox', value: v.transmission },
    { icon: Fuel, label: 'Fuel', value: v.fueltype },
    { icon: Briefcase, label: 'Luggage', value: v.luggagecapacity != null ? plural(v.luggagecapacity, 'bag') : null },
    { icon: CalendarCheck2, label: 'Year', value: v.manufacturingyear },
  ].filter((s) => s.value);

  function book() {
    router.push(`/checkout?vehicle=${v.vehicleid}&from=${from}&to=${to}`);
  }

  return (
    <div className="s-container">
      <div className="s-page-head" style={{ paddingBottom: 20 }}>
        <nav className="s-crumbs">
          <Link href="/">Home</Link><ChevronRight />
          <Link href="/cars">Cars</Link><ChevronRight />
          <Link href={`/cars?categoryId=${v.categoryid}`}>{v.categoryname}</Link><ChevronRight />
          <span>{v.make} {v.model}</span>
        </nav>
      </div>

      <div className="s-detail">
        <div className="stack" style={{ gap: 26 }}>
          <div className="s-detail-head">
            <span className="s-car-class">{v.categoryname}</span>
            <h1>{v.make} {v.model}</h1>
            <div className="sub">
              <span className="row" style={{ gap: 6 }}><ColourDot colour={v.colour} /> {v.colour || 'Colour on request'}</span>
              {v.manufacturingyear && <>·<span>{v.manufacturingyear}</span></>}
              {v.transmission && <>·<span>{v.transmission}</span></>}
            </div>
          </div>
          <figure className="s-detail-photo">
            <CarMedia v={v} eager />
            {v.imageurl && <figcaption>Photo shows the {v.make} {v.model}. The colour and trim of this car may differ.</figcaption>}
          </figure>

          {v.inworkshop && (
            <div className="alert alert-amber"><Wrench /><div>This car is in for a service right now. You can still look at it, but booking opens again once it is back.</div></div>
          )}

          <div>
            <h2 style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.03em' }}>Specifications</h2>
            <div className="s-spec-grid">
              {specs.map((s) => (
                <div key={s.label} className="s-spec">
                  <span className="s-spec-icon"><s.icon /></span>
                  <div><span>{s.label}</span><b>{s.value}</b></div>
                </div>
              ))}
            </div>
          </div>

          <div className="s-section-card">
            <h2><CircleCheck /> Included with every booking</h2>
            <div className="s-included">
              {INCLUDED.map((i) => <div key={i}><CircleCheck /> {i}</div>)}
            </div>
            {v.categorydescription && <p className="muted" style={{ marginTop: 14, fontSize: 14 }}>{v.categoryname}: {v.categorydescription}.</p>}
          </div>

          <div className="s-section-card">
            <h2><CalendarCheck2 /> Availability</h2>
            <p className="muted small" style={{ marginTop: -6, marginBottom: 14 }}>Click a pickup day, then a return day. Struck-out days are already booked.</p>
            <AvailabilityCalendar busy={busy} from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t || ''); }} />
          </div>
        </div>

        <aside className="s-book-panel">
          <div className="s-book-panel-head">
            <div className="s-price">
              <b>{money(v.dailyrate)}<small> /day</small></b>
              <span>Return day not charged when on time</span>
            </div>
          </div>
          <div className="s-book-panel-body">
            <div className="s-date-pair">
              <div>
                <label htmlFor="d-from">Pickup</label>
                <input id="d-from" type="date" value={from} min={todayISO()} onChange={(e) => {
                  setFrom(e.target.value);
                  if (!to || e.target.value >= to) setTo(addDays(e.target.value, 1));
                }} />
              </div>
              <div>
                <label htmlFor="d-to">Return</label>
                <input id="d-to" type="date" value={to} min={from ? addDays(from, 1) : todayISO()} onChange={(e) => setTo(e.target.value)} />
              </div>
            </div>

            {days > 0 && (
              <div className="s-lines">
                <div><span className="muted">{money(v.dailyrate)} × {plural(days, 'day')}</span><span>{money(v.dailyrate * days)}</span></div>
                <div><span className="muted">Extras</span><span className="muted">Choose next</span></div>
                <div className="s-total"><span>Total so far</span><span>{money(v.dailyrate * days)}</span></div>
              </div>
            )}

            {days > 0 && !free && (
              <div className="alert alert-red">
                <TriangleAlert />
                <div>{v.inworkshop ? 'This car is in for a service and can be booked again once it is back. Choose a similar car below.' : `Already booked between ${date(from)} and ${date(to)}. Pick other dates in the calendar or choose a similar car below.`}</div>
              </div>
            )}
            {days > 0 && free && (
              <div className="alert alert-green"><CircleCheck /><div>Free for your dates: {date(from)} to {date(to)}.</div></div>
            )}

            <button className="s-btn s-btn-block" disabled={!free} onClick={book}>
              Continue to extras <ArrowRight />
            </button>
            <div className="s-note"><Info /> You won&apos;t pay anything yet. Our desk confirms your booking after checking your licence.</div>
          </div>
        </aside>
      </div>

      {v.similar?.length > 0 && (
        <section style={{ paddingBottom: 70 }}>
          <div className="s-head">
            <div>
              <span className="s-kicker">You may also like</span>
              <h2 style={{ fontSize: 30 }}>Similar cars</h2>
            </div>
          </div>
          <div className="s-car-grid">
            {v.similar.map((s) => <CarCard key={s.vehicleid} v={s} />)}
          </div>
        </section>
      )}
    </div>
  );
}

export default function CarPage() {
  return (
    <Suspense>
      <CarDetail />
    </Suspense>
  );
}
