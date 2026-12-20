'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarDays, Search, SlidersHorizontal, ChevronRight, RotateCcw, SearchX, CircleCheck } from 'lucide-react';
import CarCard from '@/components/site/CarCard';
import { useCustomerApi, useDebounced } from '@/lib/useApi';
import { money, todayISO, addDays, daysBetween, plural, date } from '@/lib/format';
import { paintHex } from '@/lib/colours';

const SORTS = [
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'newest', label: 'Newest first' },
  { value: 'seats', label: 'Most seats' },
];

function Browse() {
  const router = useRouter();
  const params = useSearchParams();
  const get = (k) => params.get(k) || '';

  // Dates are typed locally and applied with the Search button
  const [from, setFrom] = useState(get('from'));
  const [to, setTo] = useState(get('to'));
  useEffect(() => {
    setFrom(get('from'));
    setTo(get('to'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const [maxRate, setMaxRate] = useState(get('maxRate'));
  const debouncedRate = useDebounced(maxRate, 350);
  const [showFilters, setShowFilters] = useState(false);

  function update(changes) {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === '' || v === null || v === undefined) q.delete(k);
      else q.set(k, v);
    }
    router.replace(`/cars?${q}`, { scroll: false });
  }
  useEffect(() => {
    if (debouncedRate !== get('maxRate')) update({ maxRate: debouncedRate });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedRate]);

  const query = {
    from: get('from'), to: get('to'), categoryId: get('categoryId'), transmission: get('transmission'),
    fuel: get('fuel'), minSeats: get('minSeats'), maxRate: get('maxRate'), colour: get('colour'), sort: get('sort') || 'price-asc',
  };
  const { data, error, loading } = useCustomerApi('/public/vehicles', query);
  const cats = useCustomerApi('/public/categories');
  const all = useCustomerApi('/public/vehicles'); // facets for the whole fleet

  const vehicles = data?.vehicles || [];
  const facets = all.data?.facets;
  const days = data?.days;
  const free = vehicles.filter((v) => v.available).length;
  const dateQuery = query.from && query.to ? `from=${query.from}&to=${query.to}` : '';
  const filtersOn = ['categoryId', 'transmission', 'fuel', 'minSeats', 'maxRate', 'colour'].filter((k) => get(k)).length;

  function search(e) {
    e.preventDefault();
    if (from && to && from < to) update({ from, to });
  }

  const priceMax = facets ? Math.ceil(facets.maxrate) : 200;
  const priceMin = facets ? Math.floor(facets.minrate) : 0;

  return (
    <div className="s-container">
      <div className="s-page-head">
        <nav className="s-crumbs"><Link href="/">Home</Link><ChevronRight /><span>Cars</span></nav>
        <h1>Find your car</h1>
        <p>
          {days
            ? `${plural(free, 'car')} free from ${date(query.from)} to ${date(query.to)} (${plural(days, 'day')}).`
            : 'Add your dates to see which cars are free and what the trip costs.'}
        </p>
      </div>

      <form className="s-searchbar" onSubmit={search}>
        <div className="s-search-field">
          <label htmlFor="c-from"><CalendarDays /> Pickup</label>
          <input id="c-from" type="date" value={from} min={todayISO()} onChange={(e) => {
            setFrom(e.target.value);
            if (!to || e.target.value >= to) setTo(addDays(e.target.value, 3));
          }} required />
        </div>
        <div className="s-search-field">
          <label htmlFor="c-to"><CalendarDays /> Return {from && to && from < to && <span className="muted">· {plural(daysBetween(from, to), 'day')}</span>}</label>
          <input id="c-to" type="date" value={to} min={from ? addDays(from, 1) : todayISO()} onChange={(e) => setTo(e.target.value)} required />
        </div>
        <button className="s-btn" disabled={!from || !to || from >= to}><Search /> Search</button>
      </form>

      <div className="s-browse">
        <aside className={`s-filters ${showFilters ? 'open' : ''}`} aria-label="Filters">
          <div>
            <div className="s-filter-title">
              Car type
              {filtersOn > 0 && (
                <button type="button" className="s-link" style={{ border: 0, background: 'none', cursor: 'pointer', textTransform: 'none', letterSpacing: 0 }}
                  onClick={() => { setMaxRate(''); update({ categoryId: '', transmission: '', fuel: '', minSeats: '', maxRate: '', colour: '' }); }}>
                  <RotateCcw /> Reset
                </button>
              )}
            </div>
            <div className="s-chips">
              <button type="button" className={`s-chip ${!query.categoryId ? 'active' : ''}`} onClick={() => update({ categoryId: '' })}>All</button>
              {(cats.data || []).map((c) => (
                <button type="button" key={c.categoryid} className={`s-chip ${query.categoryId === String(c.categoryid) ? 'active' : ''}`}
                  onClick={() => update({ categoryId: String(c.categoryid) })}>
                  {c.categoryname}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="s-filter-title">Gearbox</div>
            <div className="s-chips">
              {['', 'Automatic', 'Manual'].map((t) => (
                <button type="button" key={t || 'any'} className={`s-chip ${query.transmission === t ? 'active' : ''}`} onClick={() => update({ transmission: t })}>
                  {t || 'Any'}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="s-filter-title">Fuel</div>
            <div className="s-chips">
              {['', 'Petrol', 'Diesel', 'Hybrid', 'Electric'].map((t) => (
                <button type="button" key={t || 'any'} className={`s-chip ${query.fuel === t ? 'active' : ''}`} onClick={() => update({ fuel: t })}>
                  {t || 'Any'}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="s-filter-title">Seats</div>
            <div className="s-chips">
              {[['', 'Any'], ['5', '5+'], ['7', '7+'], ['12', '12+']].map(([v, l]) => (
                <button type="button" key={l} className={`s-chip ${query.minSeats === v ? 'active' : ''}`} onClick={() => update({ minSeats: v })}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="s-filter-title">
              Max price per day <span style={{ color: 'var(--foreground)', textTransform: 'none' }}>{maxRate ? money(maxRate) : 'Any'}</span>
            </div>
            <input className="s-range" type="range" min={priceMin} max={priceMax} step="1" value={maxRate || priceMax}
              onChange={(e) => setMaxRate(Number(e.target.value) >= priceMax ? '' : e.target.value)} aria-label="Maximum price per day" />
            <div className="between muted small"><span>{money(priceMin)}</span><span>{money(priceMax)}</span></div>
          </div>
          <div>
            <div className="s-filter-title">Colour {query.colour && <span style={{ color: 'var(--foreground)', textTransform: 'none' }}>{query.colour}</span>}</div>
            <div className="s-swatches">
              {(facets?.colours || []).map((c) => (
                <button key={c} type="button" title={c} aria-label={c} aria-pressed={query.colour === c}
                  className={`s-swatch s-swatch-light ${query.colour === c ? 'active' : ''}`} style={{ background: paintHex(c) }}
                  onClick={() => update({ colour: query.colour === c ? '' : c })} />
              ))}
            </div>
          </div>
        </aside>

        <section>
          <div className="s-results-bar">
            <div className="row">
              <button type="button" className="s-chip s-filter-toggle" onClick={() => setShowFilters((s) => !s)}>
                <SlidersHorizontal /> Filters{filtersOn ? ` (${filtersOn})` : ''}
              </button>
              <b>{loading && !data ? 'Loading…' : plural(vehicles.length, 'car')}</b>
              {days ? <span className="s-tag s-tag-green"><CircleCheck /> {free} free for your dates</span> : null}
            </div>
            <select className="select" style={{ width: 200, borderRadius: 999 }} value={query.sort} onChange={(e) => update({ sort: e.target.value })} aria-label="Sort">
              {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>

          {error && <div className="alert alert-red">{error.message}</div>}
          {!error && !loading && vehicles.length === 0 && (
            <div className="empty" style={{ border: '1px dashed var(--border)', borderRadius: 18 }}>
              <div className="empty-icon"><SearchX size={20} /></div>
              <div className="empty-title">No cars match these filters</div>
              <div className="small">Try another colour, price or car type.</div>
            </div>
          )}
          <div className="s-car-grid">
            {loading && !data
              ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 360, borderRadius: 18 }} />)
              : vehicles.map((v) => <CarCard key={v.vehicleid} v={v} days={days} query={dateQuery} />)}
          </div>
        </section>
      </div>
    </div>
  );
}

export default function CarsPage() {
  return (
    <Suspense>
      <Browse />
    </Suspense>
  );
}
