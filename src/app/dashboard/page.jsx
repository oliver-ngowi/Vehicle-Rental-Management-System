'use client';

import Link from 'next/link';
import {
  CarFront, KeyRound, TriangleAlert, Wallet, CalendarClock, ArrowRight, Gauge, Wrench, CalendarCheck, Plus,
  ClipboardList, CalendarDays, Hourglass,
} from 'lucide-react';
import { Card, StatCard, ErrorState, SkeletonRows, BookingStatus, Plate, EmptyState, PageHeader } from '@/components/ui';
import { AreaChart, BarChart, Donut } from '@/components/charts';
import { useApi } from '@/lib/useApi';
import { useAuth } from '@/lib/providers';
import { money, moneyCompact, date, num, plural, todayISO, LOCALE } from '@/lib/format';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function TodayList({ title, description, rows, empty, render, href }) {
  return (
    <Card
      flush
      title={title}
      description={description}
      actions={
        href && (
          <Link href={href} className="btn btn-ghost btn-sm">
            View all <ArrowRight />
          </Link>
        )
      }
    >
      {rows.length ? <div className="list">{rows.map(render)}</div> : <EmptyState title={empty} />}
    </Card>
  );
}

export default function DashboardPage() {
  const { user, can } = useAuth();
  const { data, error, loading, reload } = useApi('/dashboard');

  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;

  const k = data?.kpi;
  const trend =
    k && k.revenuelastmonthtodate > 0
      ? Math.round(((k.revenuethismonth - k.revenuelastmonthtodate) / k.revenuelastmonthtodate) * 100)
      : null;

  return (
    <div className="page">
      <PageHeader
        title={`${greeting()}, ${user.firstName}`}
        description={`Here is your fleet for ${new Date().toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.`}
        actions={
          <>
            {can('availability') && (
              <Link href="/dashboard/availability" className="btn btn-outline">
                <CalendarDays /> Check availability
              </Link>
            )}
            {can('editBookings') && (
              <Link href="/dashboard/bookings/new" className="btn">
                <Plus /> New booking
              </Link>
            )}
          </>
        }
      />

      {loading && !data ? (
        <div className="grid-4">{[1, 2, 3, 4].map((i) => <div key={i} className="card skeleton" style={{ height: 128 }} />)}</div>
      ) : (
        <div className="stack" style={{ gap: 20 }}>
          {k.overdue > 0 && (
            <div className="alert alert-red">
              <TriangleAlert />
              <div className="grow">
                <strong>{plural(k.overdue, 'vehicle')} overdue.</strong> {k.overdue === 1 ? 'It was' : 'They were'} due back
                before today. Contact the {k.overdue === 1 ? 'customer' : 'customers'} or record the return.
              </div>
              <Link href="/dashboard/rentals?filter=overdue" className="btn btn-sm btn-outline">Review</Link>
            </div>
          )}

          <div className="grid-4">
            <StatCard
              label="Vehicles on rent"
              value={<>{k.rented}<span className="muted" style={{ fontSize: 16, fontWeight: 500 }}> / {k.activefleet}</span></>}
              icon={CarFront}
              sub={`${k.available} available · ${k.inmaintenance} in maintenance`}
              href="/dashboard/vehicles"
            />
            <StatCard label="Fleet utilisation" value={`${k.utilisation}%`} icon={Gauge} tone="violet" sub={`30-day average ${k.utilisation30}%`} />
            <StatCard
              label="Leaving · Returning today"
              value={<>{k.leavingtoday}<span className="muted" style={{ fontWeight: 400 }}> · </span>{k.duetoday}</>}
              icon={CalendarClock}
              tone="blue"
              sub={k.overdue ? <span className="text-red strong">{k.overdue} overdue</span> : 'No late returns'}
              href="/dashboard/rentals"
            />
            <StatCard
              label="Payments this month"
              value={money(k.revenuethismonth)}
              icon={Wallet}
              tone="green"
              trend={trend}
              sub={trend !== null ? 'vs same period last month' : `${money(k.outstandingbalance)} outstanding`}
              href={can('viewPayments') ? '/dashboard/payments' : undefined}
            />
          </div>

          <div className="grid-4">
            <StatCard label="Rentals this month" value={num(k.rentalsthismonth)} icon={KeyRound} sub={`${plural(k.daysrentedthismonth, 'day')} rented`} />
            <StatCard label="Pending bookings" value={num(k.pendingbookings)} icon={ClipboardList} tone="amber" sub={`${k.upcomingweek} confirmed pickups in 7 days`} href="/dashboard/bookings?status=Pending" />
            <StatCard label="Outstanding balance" value={money(k.outstandingbalance)} icon={Hourglass} tone="red" sub="Owed on confirmed and completed bookings" />
            <StatCard label="Open maintenance" value={num(k.openmaintenance)} icon={Wrench} tone="amber" sub={`${k.inactive} vehicle(s) inactive`} href="/dashboard/maintenance" />
          </div>

          <div className="grid-2-1">
            <Card title="Vehicles on rent per day" description="Number of vehicles out on each of the last 30 days">
              <AreaChart
                data={data.vehiclesOutByDay.map((d) => ({ label: date(d.day, { noYear: true }), tooltipLabel: date(d.day), value: d.vehiclesout }))}
                format={(v, axis) => (axis ? Math.round(v) : plural(v, 'vehicle'))}
                labelEvery={6}
              />
            </Card>
            <Card title="Fleet status" description={`${k.totalvehicles} vehicles in the fleet`}>
              <div className="row" style={{ gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
                <Donut
                  segments={[
                    { label: 'Available', value: k.available, color: 'var(--green)' },
                    { label: 'Rented', value: k.rented, color: 'var(--blue)' },
                    { label: 'Maintenance', value: k.inmaintenance, color: 'var(--amber)' },
                    { label: 'Inactive', value: k.inactive, color: 'var(--ring)' },
                  ]}
                  center={{ value: k.totalvehicles, label: 'vehicles' }}
                />
                <div className="stack-sm grow" style={{ minWidth: 140 }}>
                  {[
                    ['Available', k.available, 'bg-green'],
                    ['Rented', k.rented, 'bg-blue'],
                    ['Maintenance', k.inmaintenance, 'bg-amber'],
                    ['Inactive', k.inactive, 'bg-gray'],
                  ].map(([l, v, c]) => (
                    <div key={l} className="between small">
                      <span className="row"><i className={c} style={{ width: 10, height: 10, borderRadius: 3, display: 'inline-block' }} /> {l}</span>
                      <b>{v}</b>
                    </div>
                  ))}
                </div>
              </div>
              <div className="stack-sm" style={{ marginTop: 18 }}>
                {data.fleetByCategory.filter((c) => c.total > 0).map((c) => (
                  <div key={c.categoryname}>
                    <div className="between small" style={{ marginBottom: 4 }}>
                      <span>{c.categoryname}</span>
                      <span className="muted">{c.rented} of {c.total} out</span>
                    </div>
                    <div className="status-bar">
                      <div className="bg-blue" style={{ width: `${(c.rented / c.total) * 100}%` }} />
                      <div className="bg-green" style={{ width: `${(c.available / c.total) * 100}%` }} />
                      <div className="bg-amber" style={{ width: `${(c.maintenance / c.total) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="grid-3">
            <TodayList
              title="Leaving today"
              description="Confirmed bookings waiting for handover"
              rows={data.leavingToday}
              empty="No pickups waiting"
              href="/dashboard/bookings?status=Upcoming"
              render={(b) => (
                <Link key={b.bookingid} href={`/dashboard/bookings/${b.bookingid}`} className="list-item">
                  <span className="list-icon" style={{ background: 'var(--blue-soft)', color: 'var(--blue)' }}><CalendarCheck /></span>
                  <div className="grow">
                    <div className="cell-main">{b.customername}</div>
                    <div className="cell-sub">{b.make} {b.model} · {plural(b.planneddays, 'day')}</div>
                  </div>
                  <div className="stack-sm" style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Plate>{b.registrationnumber}</Plate>
                    {b.pickupdate < todayISO() && <span className="small text-red">Missed {date(b.pickupdate, { noYear: true })}</span>}
                  </div>
                </Link>
              )}
            />
            <TodayList
              title="Returning today"
              description="Active rentals due back today"
              rows={data.returningToday}
              empty="No returns due today"
              href="/dashboard/rentals"
              render={(r) => (
                <Link key={r.rentalid} href={`/dashboard/bookings/${r.bookingid}`} className="list-item">
                  <span className="list-icon" style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}><KeyRound /></span>
                  <div className="grow">
                    <div className="cell-main">{r.customername}</div>
                    <div className="cell-sub">{r.make} {r.model} · out {plural(r.daysout, 'day')}</div>
                  </div>
                  <Plate>{r.registrationnumber}</Plate>
                </Link>
              )}
            />
            <TodayList
              title="Overdue returns"
              description="Expected back before today"
              rows={data.overdue}
              empty="Nothing overdue"
              href="/dashboard/rentals?filter=overdue"
              render={(r) => (
                <Link key={r.rentalid} href={`/dashboard/bookings/${r.bookingid}`} className="list-item">
                  <span className="list-icon" style={{ background: 'var(--red-soft)', color: 'var(--red)' }}><TriangleAlert /></span>
                  <div className="grow">
                    <div className="cell-main">{r.customername}</div>
                    <div className="cell-sub">{r.customerphone}</div>
                  </div>
                  <div className="stack-sm" style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Plate>{r.registrationnumber}</Plate>
                    <span className="small text-red strong">{plural(r.daysoverdue, 'day')} late</span>
                  </div>
                </Link>
              )}
            />
          </div>

          <div className="grid-2-1">
            <Card
              flush
              title="Recent bookings"
              actions={can('viewBookings') && <Link href="/dashboard/bookings" className="btn btn-ghost btn-sm">All bookings <ArrowRight /></Link>}
            >
              {loading && !data ? (
                <SkeletonRows />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr><th>Booking</th><th>Customer</th><th>Vehicle</th><th>Dates</th><th className="num">Days</th><th className="num">Total</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {data.recentBookings.map((b) => (
                        <tr key={b.bookingid}>
                          <td><Link href={`/dashboard/bookings/${b.bookingid}`} className="mono strong">#{b.bookingid}</Link></td>
                          <td>{b.customername}</td>
                          <td><Plate>{b.registrationnumber}</Plate></td>
                          <td className="nowrap small">{date(b.pickupdate, { noYear: true })} → {date(b.expectedreturndate, { noYear: true })}</td>
                          <td className="num">{b.planneddays}</td>
                          <td className="num">{money(b.totalamount)}</td>
                          <td><BookingStatus b={b} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
            <Card title="Payments received" description="Paid minus refunds, last 6 months">
              <BarChart
                data={data.revenueByMonth.map((m) => ({ label: m.label, tooltipLabel: m.month, value: m.revenue }))}
                format={(v, axis) => (axis ? moneyCompact(v) : money(v))}
                highlightLast
                height={240}
              />
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
