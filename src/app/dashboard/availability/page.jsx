'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarRange, ChevronLeft, ChevronRight, CarFront, Minus, Plus, ClipboardList } from 'lucide-react';
import { RequirePermission } from '@/components/AppShell';
import { PageHeader, Card, Field, Plate, EmptyState, SkeletonRows, ErrorState, StatusBadge } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { useAuth } from '@/lib/providers';
import { money, date, todayISO, addDays, daysBetween, plural, LOCALE } from '@/lib/format';

const DAYS = 14;

function FleetPlanner() {
  const router = useRouter();
  const [from, setFrom] = useState(addDays(todayISO(), -2));
  const { data, error, loading } = useApi('/vehicles/timeline', { from, days: DAYS });
  const today = todayISO();
  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => addDays(from, i)), [from]);
  const cols = `200px repeat(${DAYS}, minmax(52px, 1fr))`;

  return (
    <Card
      flush
      title="Fleet planner"
      description="Every vehicle's bookings and rentals over two weeks. Click a bar to open the booking."
      actions={
        <div className="row">
          <button className="btn btn-outline btn-icon btn-sm" onClick={() => setFrom(addDays(from, -7))} aria-label="Previous week"><ChevronLeft /></button>
          <button className="btn btn-outline btn-sm" onClick={() => setFrom(addDays(todayISO(), -2))}>Today</button>
          <button className="btn btn-outline btn-icon btn-sm" onClick={() => setFrom(addDays(from, 7))} aria-label="Next week"><ChevronRight /></button>
        </div>
      }
    >
      <div className="legend" style={{ padding: '0 20px 14px' }}>
        <span><i className="tl-confirmed" /> Confirmed</span>
        <span><i className="tl-pending" /> Pending</span>
        <span><i className="tl-active" /> On rent</span>
        <span><i className="tl-overdue" /> Overdue</span>
        <span><i className="tl-completed" /> Returned</span>
        <span><i className="tl-maint" /> In maintenance</span>
      </div>
      <ErrorState error={error} />
      {loading && !data ? (
        <SkeletonRows rows={8} />
      ) : data ? (
        <div className="timeline">
          <div className="tl-grid" style={{ gridTemplateColumns: cols }}>
            <div className="tl-head" style={{ textAlign: 'left', paddingLeft: 14, position: 'sticky', left: 0 }}>Vehicle</div>
            {days.map((d) => {
              const dt = new Date(`${d}T00:00:00`);
              return (
                <div key={d} className={`tl-head ${d === today ? 'today' : ''}`}>
                  <span className="dow">{dt.toLocaleDateString(LOCALE, { weekday: 'short' })}</span>
                  {dt.getDate()}
                </div>
              );
            })}
            {data.vehicles.map((v) => {
              const events = data.events.filter((e) => e.vehicleid === v.vehicleid);
              const maint = v.vehiclestatus === 'Maintenance' ? data.maintenance.find((m) => m.vehicleid === v.vehicleid) : null;
              return (
                <div className="tl-row" key={v.vehicleid}>
                  <div className="tl-label" title={`${v.make} ${v.model}`}>
                    <Link href={`/dashboard/vehicles/${v.vehicleid}`} className="strong">{v.registrationnumber}</Link>
                    <div className="cell-sub">{v.make} {v.model}</div>
                  </div>
                  <div className="tl-track" style={{ display: 'grid', gridTemplateColumns: `repeat(${DAYS}, 1fr)` }}>
                    {days.map((d) => {
                      const wd = new Date(`${d}T00:00:00`).getDay();
                      return <div key={d} className={`tl-cell ${d === today ? 'today' : wd === 0 || wd === 6 ? 'weekend' : ''}`} style={{ height: 44 }} />;
                    })}
                    {maint && (
                      <div className="tl-bar tl-maint" style={{ left: `${Math.max(0, daysBetween(from, today)) * (100 / DAYS)}%`, width: `${Math.max(1, DAYS - Math.max(0, daysBetween(from, today))) * (100 / DAYS)}%` }}>
                        {maint.maintenancetype} in progress
                      </div>
                    )}
                    {events.map((e) => {
                      const start = Math.max(0, daysBetween(from, e.startdate));
                      const end = Math.min(DAYS, daysBetween(from, e.enddate));
                      if (end <= start) return null;
                      const cls = e.isoverdue ? 'tl-overdue' : e.rentalstatus === 'Active' ? 'tl-active' : e.rentalstatus === 'Completed' ? 'tl-completed' : e.bookingstatus === 'Pending' ? 'tl-pending' : 'tl-confirmed';
                      return (
                        <button
                          key={e.bookingid}
                          type="button"
                          className={`tl-bar ${cls}`}
                          style={{ left: `calc(${start * (100 / DAYS)}% + 2px)`, width: `calc(${(end - start) * (100 / DAYS)}% - 4px)`, border: 0, cursor: 'pointer' }}
                          title={`#${e.bookingid} · ${e.customername} · ${date(e.startdate)} → ${date(e.enddate)}`}
                          onClick={() => router.push(`/dashboard/bookings/${e.bookingid}`)}
                        >
                          {e.customername}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </Card>
  );
}

function Availability() {
  const { can } = useAuth();
  const [from, setFrom] = useState(todayISO());
  const [days, setDays] = useState(3);
  const [categoryId, setCategoryId] = useState('');
  const to = addDays(from, days);
  const categories = useApi('/categories');
  const { data, error, loading } = useApi('/vehicles/availability', { from, to, categoryId });

  const byCategory = useMemo(() => {
    const groups = {};
    (data?.vehicles || []).forEach((v) => { (groups[v.categoryname] ||= []).push(v); });
    return Object.entries(groups);
  }, [data]);

  return (
    <div className="page">
      <PageHeader title="Availability" description="See which vehicles are free for a date range. A vehicle is free when it is not in maintenance or inactive and no confirmed booking or active rental overlaps." />
      <div className="stack" style={{ gap: 20 }}>
        <Card>
          <div className="grid-4" style={{ alignItems: 'end' }}>
            <Field label="Pickup date">
              <input className="input" type="date" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
            </Field>
            <Field label="Number of days">
              <div className="stepper">
                <button type="button" className="btn btn-outline btn-icon" onClick={() => setDays((d) => Math.max(1, d - 1))} aria-label="One day less"><Minus /></button>
                <input className="input" type="number" min="1" value={days} onChange={(e) => setDays(Math.max(1, Number(e.target.value) || 1))} />
                <button type="button" className="btn btn-outline btn-icon" onClick={() => setDays((d) => d + 1)} aria-label="One day more"><Plus /></button>
              </div>
            </Field>
            <Field label="Return date">
              <input className="input" type="date" value={to} min={addDays(from, 1)} onChange={(e) => e.target.value && setDays(Math.max(1, daysBetween(from, e.target.value)))} />
            </Field>
            <Field label="Category">
              <select className="select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">All categories</option>
                {(categories.data || []).map((c) => <option key={c.categoryid} value={c.categoryid}>{c.categoryname}</option>)}
              </select>
            </Field>
          </div>
        </Card>

        <ErrorState error={error} />
        <Card
          flush
          title={data ? `${plural(data.vehicles.length, 'vehicle')} free for ${plural(days, 'day')}` : 'Free vehicles'}
          description={`${date(from)} → ${date(to)}`}
          actions={can('editBookings') && data?.vehicles.length > 0 && (
            <Link href={`/dashboard/bookings/new?from=${from}&to=${to}`} className="btn btn-sm"><ClipboardList /> Book for these dates</Link>
          )}
        >
          {loading && !data ? (
            <SkeletonRows rows={4} />
          ) : byCategory.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Vehicle</th><th>Category</th><th>Year · Colour</th><th>Now</th><th className="num">Daily rate</th><th className="num">For {plural(days, 'day')}</th><th /></tr></thead>
                <tbody>
                  {byCategory.flatMap(([, list]) => list).map((v) => (
                    <tr key={v.vehicleid}>
                      <td><span className="cell-main">{v.make} {v.model}</span> <Plate>{v.registrationnumber}</Plate></td>
                      <td>{v.categoryname}</td>
                      <td className="muted">{v.manufacturingyear || '—'} · {v.colour || '—'}</td>
                      <td><StatusBadge status={v.vehiclestatus} label={v.vehiclestatus === 'Rented' ? 'Out, back in time' : undefined} /></td>
                      <td className="num">{money(v.dailyrate)}</td>
                      <td className="num strong">{money(v.dailyrate * days)}</td>
                      <td className="right">
                        {can('editBookings') && (
                          <Link href={`/dashboard/bookings/new?from=${from}&to=${to}&vehicle=${v.vehicleid}`} className="btn btn-outline btn-sm">Book</Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={CarFront} title="Nothing free for these dates">Try a shorter period or another category.</EmptyState>
          )}
        </Card>

        <FleetPlanner />
      </div>
    </div>
  );
}

export default function AvailabilityPage() {
  return (
    <RequirePermission perm="availability">
      <Availability />
    </RequirePermission>
  );
}
