'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight, CalendarDays, CarFront, CircleCheck, ShieldCheck, BadgeDollarSign, Clock3, Smartphone,
  IdCard, Headset, Plus, Search,
} from 'lucide-react';
import CarCard, { CarMedia } from '@/components/site/CarCard';
import { extraIcon } from '@/components/site/extraIcons';
import { useCustomerApi } from '@/lib/useApi';
import { money, todayISO, addDays, daysBetween, plural } from '@/lib/format';

const FEATURES = [
  { icon: BadgeDollarSign, title: 'The price you see is the price you pay', text: 'Daily rate, extras and the full total are shown before you book. No surprise fees at the counter.' },
  { icon: CalendarDays, title: 'Live availability', text: 'Pick your dates and see right away which cars are free. Booked cars are clearly marked.', warm: true },
  { icon: Clock3, title: 'Free cancellation', text: 'Plans changed? Cancel from your account any time before pickup.' },
  { icon: ShieldCheck, title: 'Protection your way', text: 'Drive with the standard cover, or add Basic or Full protection to lower your excess to zero.', warm: true },
  { icon: Smartphone, title: 'Pay how you like', text: 'Card, mobile money or bank transfer online, or cash at the desk. Track every payment in your account.' },
  { icon: Headset, title: 'Help on the road', text: 'Add 24/7 roadside assistance for breakdowns, flat tyres and lockouts.', warm: true },
];

const STEPS = [
  { title: 'Choose your dates', text: 'Search by pickup and return date to see the cars that are free.' },
  { title: 'Pick a car & extras', text: 'Compare specs and prices, then add protection, GPS or child seats.' },
  { title: 'Book in your account', text: 'Add your driving licence once. We confirm the booking quickly.' },
  { title: 'Pick up & drive', text: 'Show your licence at the desk, get the keys and enjoy the trip.' },
];

const FAQ = [
  ['What do I need to rent a car?', 'A customer account and a driving licence that is valid until the day you return the car. Add the licence in My account. Bring the physical licence when you pick the car up.'],
  ['When is my booking confirmed?', 'Online bookings are received as requests. Our desk checks the car and your licence and confirms the booking. You can follow the status in My account.'],
  ['How are rental days counted?', 'Per 24-hour day, and the return day is not charged when you bring the car back on time: picking up on the 6th and returning on the 9th is 3 days. Returning late adds extra days at the same rate.'],
  ['Can I cancel?', 'Yes. You can cancel from My account any time before the car is picked up. If you already paid, the desk refunds your payment.'],
  ['How do I pay?', 'Pay at the desk, or report a card, mobile money or bank transfer payment in My account with its reference number. The cashier confirms it.'],
  ['What does the protection cover?', 'Basic Protection reduces your excess for damage. Full Protection brings the excess to zero and also covers theft, glass, tyres and windscreen.'],
];

export default function HomePage() {
  const router = useRouter();
  const fleet = useCustomerApi('/public/vehicles');
  const cats = useCustomerApi('/public/categories');
  const extras = useCustomerApi('/public/extras');

  const vehicles = useMemo(() => fleet.data?.vehicles || [], [fleet.data]);
  // One static featured car for the hero: the top-rate car that has a photo
  const hero = useMemo(() => {
    const withPhoto = vehicles.filter((v) => v.imageurl);
    return [...(withPhoto.length ? withPhoto : vehicles)].sort((a, b) => b.dailyrate - a.dailyrate)[0];
  }, [vehicles]);

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [categoryId, setCategoryId] = useState('');
  useEffect(() => {
    const t = todayISO();
    setFrom(addDays(t, 1));
    setTo(addDays(t, 4));
  }, []);
  const days = from && to ? daysBetween(from, to) : 0;

  function search(e) {
    e.preventDefault();
    const q = new URLSearchParams({ from, to, ...(categoryId ? { categoryId } : {}) });
    router.push(`/cars?${q}`);
  }

  // One featured car per category (the best value one)
  const featured = useMemo(() => {
    const best = new Map();
    for (const v of vehicles) if (!best.has(v.categoryid) || v.dailyrate < best.get(v.categoryid).dailyrate) best.set(v.categoryid, v);
    return [...best.values()].slice(0, 6);
  }, [vehicles]);
  const makes = useMemo(() => [...new Set(vehicles.map((v) => v.make))], [vehicles]);
  const minRate = vehicles.length ? Math.min(...vehicles.map((v) => v.dailyrate)) : null;

  return (
    <>
      {/* ---------------- Hero ---------------- */}
      <section className="s-hero">
        <div className="s-container">
          <div className="s-hero-grid">
            <div>
              <h1>Car hire for every trip</h1>
              <p className="s-hero-sub">
                Hatchbacks for the city, SUVs and vans for the family, pickups for the job. See the full price with
                extras before you book, and collect the keys at our desk.
              </p>
              <div className="s-hero-cta">
                <Link href="/cars" className="s-btn">
                  Browse the fleet <ArrowRight />
                </Link>
                <Link href="/account/register" className="s-btn s-btn-glass">
                  Create an account
                </Link>
              </div>
              <div className="s-hero-trust">
                <span><CircleCheck /> Free cancellation before pickup</span>
                <span><CircleCheck /> No hidden fees</span>
                <span><CircleCheck /> Pay online or at the desk</span>
              </div>
            </div>

            <div>
              {hero ? (
                <figure className="s-hero-photo">
                  <CarMedia v={hero} eager />
                  <figcaption>
                    <div>
                      <b>{hero.make} {hero.model}</b>
                      <span>{hero.categoryname}{hero.seats ? ` · ${hero.seats} seats` : ''}{hero.transmission ? ` · ${hero.transmission}` : ''}</span>
                    </div>
                    <div className="s-hero-photo-price">
                      <b>{money(hero.dailyrate)}</b>
                      <span>per day</span>
                    </div>
                  </figcaption>
                </figure>
              ) : (
                <div className="s-hero-photo skeleton" style={{ aspectRatio: '16 / 10' }} />
              )}
            </div>
          </div>

          <form className="s-search" onSubmit={search}>
            <div className="s-search-field">
              <label htmlFor="h-cat"><CarFront /> Car type</label>
              <select id="h-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Any type</option>
                {(cats.data || []).map((c) => (
                  <option key={c.categoryid} value={c.categoryid}>{c.categoryname}</option>
                ))}
              </select>
            </div>
            <div className="s-search-field">
              <label htmlFor="h-from"><CalendarDays /> Pickup</label>
              <input id="h-from" type="date" value={from} min={todayISO()} onChange={(e) => {
                setFrom(e.target.value);
                if (to && e.target.value >= to) setTo(addDays(e.target.value, 1));
              }} required />
            </div>
            <div className="s-search-field">
              <label htmlFor="h-to"><CalendarDays /> Return</label>
              <input id="h-to" type="date" value={to} min={from ? addDays(from, 1) : undefined} onChange={(e) => setTo(e.target.value)} required />
            </div>
            <div className="s-search-field">
              <label>Duration</label>
              <span style={{ fontSize: 15, fontWeight: 650 }}>{days > 0 ? plural(days, 'day') : '—'}</span>
              <span className="s-search-days">Return day not charged</span>
            </div>
            <button className="s-btn" disabled={days < 1}>
              <Search /> Find cars
            </button>
          </form>
        </div>
      </section>

      {/* ---------------- Brands ---------------- */}
      <section className="s-after-search">
        <div className="s-container">
          {makes.length > 0 && (
            <div className="s-makes" aria-label="Makes in our fleet">
              <span className="s-makes-label">Makes in our fleet</span>
              {makes.map((m) => <span key={m}>{m}</span>)}
            </div>
          )}
        </div>
      </section>

      {/* ---------------- Categories ---------------- */}
      <section className="s-section" id="categories">
        <div className="s-container">
          <div className="s-head">
            <div>
              <span className="s-kicker">Categories</span>
              <h2>A car for every kind of trip</h2>
              <p>From a quick city errand to a family road trip or a job site, choose the body type that fits.</p>
            </div>
            <Link href="/cars" className="s-btn s-btn-ghost">See all cars <ArrowRight /></Link>
          </div>
          <div className="s-cat-grid">
            {(cats.data || []).map((c) => {
              const sample = vehicles.find((v) => v.categoryid === c.categoryid && v.imageurl) || vehicles.find((v) => v.categoryid === c.categoryid);
              return (
                <Link key={c.categoryid} href={`/cars?categoryId=${c.categoryid}`} className="s-cat">
                  <div className="s-cat-media">{sample && <CarMedia v={sample} />}</div>
                  <div className="s-cat-body">
                    <h3>{c.categoryname}</h3>
                    <p>{c.description}</p>
                    <div className="s-cat-meta">
                      <span>{plural(c.vehiclecount, 'car')}{c.maxseats ? ` · up to ${c.maxseats} seats` : ''}</span>
                      <span>from <b>{money(c.fromrate)}</b> / day</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------------- Featured ---------------- */}
      <section className="s-section s-alt">
        <div className="s-container">
          <div className="s-head">
            <div>
              <span className="s-kicker">Popular picks</span>
              <h2>Best value in each class</h2>
              <p>Real cars from our fleet, with the lowest daily rate in each class.</p>
            </div>
            <Link href="/cars" className="s-btn s-btn-ghost">Browse all {vehicles.length || ''} cars <ArrowRight /></Link>
          </div>
          <div className="s-car-grid">
            {fleet.loading && !vehicles.length
              ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 360, borderRadius: 18 }} />)
              : featured.map((v) => <CarCard key={v.vehicleid} v={v} />)}
          </div>
          {fleet.error && <p className="muted center" style={{ marginTop: 20 }}>{fleet.error.message}</p>}
        </div>
      </section>

      {/* ---------------- Why us ---------------- */}
      <section className="s-section">
        <div className="s-container">
          <div className="s-head s-head-center">
            <span className="s-kicker">Why rent with us</span>
            <h2>Simple, honest car hire</h2>
            <p>We built online booking around the questions customers ask most.</p>
          </div>
          <div className="s-features">
            {FEATURES.map((f) => (
              <div key={f.title} className="s-feature">
                <span className={`s-feature-icon ${f.warm ? 'warm' : ''}`}><f.icon /></span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- How it works ---------------- */}
      <section className="s-section s-alt" id="how">
        <div className="s-container">
          <div className="s-head">
            <div>
              <span className="s-kicker">How it works</span>
              <h2>On the road in four steps</h2>
            </div>
            <Link href="/account/register" className="s-btn s-btn-ghost"><IdCard /> Create your account</Link>
          </div>
          <div className="s-steps">
            {STEPS.map((s) => (
              <div key={s.title} className="s-step">
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Extras ---------------- */}
      <section className="s-section" id="extras">
        <div className="s-container">
          <div className="s-head">
            <div>
              <span className="s-kicker">Extras & protection</span>
              <h2>Add what makes the trip easier</h2>
              <p>Choose extras when you book. Prices are fixed when you book, even if they change later.</p>
            </div>
          </div>
          <div className="s-extras">
            {(extras.data || []).map((x) => {
              const Icon = extraIcon(x.extraname, x.extratype);
              return (
                <div key={x.extraid} className="s-extra">
                  <span className="s-extra-icon"><Icon /></span>
                  <div>
                    <b>{x.extraname}</b>
                    <p>{x.description}</p>
                    <div className="s-extra-price">
                      {money(x.price)} <span className="muted">{x.pricetype === 'PerDay' ? 'per day' : 'per rental'}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------------- Stats ---------------- */}
      <section className="s-section-tight">
        <div className="s-container">
          <div className="s-stats">
            <div className="s-stat"><b>{vehicles.length || '—'}</b><span>cars ready to book</span></div>
            <div className="s-stat"><b>{cats.data?.length || '—'}</b><span>vehicle categories</span></div>
            <div className="s-stat"><b>{minRate ? money(minRate) : '—'}</b><span>lowest daily rate</span></div>
            <div className="s-stat"><b>Free</b><span>cancellation before pickup</span></div>
          </div>
        </div>
      </section>

      {/* ---------------- FAQ ---------------- */}
      <section className="s-section" id="faq">
        <div className="s-container">
          <div className="s-head s-head-center">
            <span className="s-kicker">FAQ</span>
            <h2>Good to know</h2>
          </div>
          <div className="s-faq">
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q} <Plus /></summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- CTA ---------------- */}
      <section className="s-container" style={{ paddingBottom: 40 }}>
        <div className="s-cta">
          <div>
            <h2>Ready when you are.</h2>
            <p>Create a free account, add your licence once, and book your next car in under two minutes.</p>
            <div className="s-hero-cta">
              <Link href="/account/register" className="s-btn s-btn-light">Create account <ArrowRight /></Link>
              <Link href="/cars" className="s-btn s-btn-glass">Browse cars</Link>
            </div>
          </div>
          {featured[1] && <div className="s-cta-photo"><CarMedia v={featured[1]} /></div>}
        </div>
      </section>
    </>
  );
}
