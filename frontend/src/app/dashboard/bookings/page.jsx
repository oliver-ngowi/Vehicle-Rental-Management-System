'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, Search, ClipboardList, Download } from 'lucide-react';
import { RequirePermission } from '@/components/AppShell';
import { PageHeader, Card, ErrorState, SkeletonRows, EmptyState, BookingStatus, Plate } from '@/components/ui';
import { useApi, useDebounced } from '@/lib/useApi';
import { useAuth } from '@/lib/providers';
import { money, date, num, plural, downloadCSV } from '@/lib/format';

const TABS = [
  { key: '', label: 'All' },
  { key: 'Pending', label: 'Pending' },
  // Requests customers made on the website, waiting for the desk to confirm
  { key: 'online', label: 'Online requests', status: 'Pending', channel: 'Online' },
  { key: 'Upcoming', label: 'Awaiting pickup' },
  { key: 'Active', label: 'On rent' },
  { key: 'Overdue', label: 'Overdue' },
  { key: 'Completed', label: 'Completed' },
  { key: 'Cancelled', label: 'Cancelled' },
];

function BookingsList() {
  const { can } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [status, setStatus] = useState(params.get('status') || '');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const tab = TABS.find((t) => t.key === status) || TABS[0];
  const { data, error, loading, reload } = useApi('/bookings', {
    status: tab.status ?? tab.key, channel: tab.channel, search: q, page, pageSize: 25,
  });

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="page">
      <PageHeader
        title="Bookings"
        description="Reservations with their planned dates, number of days, amount and payment status."
        actions={
          <>
            {data?.data?.length > 0 && (
              <button
                className="btn btn-outline"
                onClick={() =>
                  downloadCSV('bookings.csv',
                    ['bookingid', 'customername', 'registrationnumber', 'make', 'model', 'pickupdate', 'expectedreturndate', 'planneddays', 'actualdays', 'agreeddailyrate', 'totalamount', 'totalpaid', 'balancedue', 'bookingstatus'],
                    data.data)
                }
              >
                <Download /> Export page
              </button>
            )}
            {can('editBookings') && (
              <Link href="/dashboard/bookings/new" className="btn">
                <Plus /> New booking
              </Link>
            )}
          </>
        }
      />

      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.key} className={`tab ${status === t.key ? 'active' : ''}`} onClick={() => { setStatus(t.key); setPage(1); }}>
            {t.label}
          </button>
        ))}
      </div>

      <ErrorState error={error} onRetry={reload} />

      <Card flush>
        <div className="table-toolbar" style={{ margin: '-1px 0 0' }}>
          <div className="input-icon">
            <Search />
            <input className="input" placeholder="Search customer, plate, vehicle or #number" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <span className="muted small">{data ? plural(data.total, 'booking') : ''}</span>
        </div>
        {loading && !data ? (
          <SkeletonRows rows={8} />
        ) : data?.data?.length ? (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Booking</th><th>Customer</th><th>Vehicle</th><th>Pickup → Return</th>
                    <th className="num">Days</th><th className="num">Rate</th><th className="num">Total</th><th className="num">Balance</th><th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.data.map((b) => (
                    <tr key={b.bookingid} className="clickable" onClick={() => router.push(`/dashboard/bookings/${b.bookingid}`)}>
                      <td>
                        <div className="mono strong">#{b.bookingid}</div>
                        <div className="cell-sub">
                          {b.bookingchannel === 'Online' ? <span className="badge badge-violet no-dot" style={{ height: 18, fontSize: 11 }}>Online</span> : 'booked'}{' '}
                          {date(b.bookingdate, { noYear: true })}
                        </div>
                      </td>
                      <td>
                        <div className="cell-main">{b.customername}</div>
                        <div className="cell-sub">{b.customerphone}</div>
                      </td>
                      <td>
                        <Plate>{b.registrationnumber}</Plate>
                        <div className="cell-sub" style={{ marginTop: 3 }}>{b.make} {b.model} · {b.categoryname}</div>
                      </td>
                      <td className="nowrap">
                        {date(b.pickupdate)} → {date(b.expectedreturndate)}
                        {b.actualreturndate && <div className="cell-sub">returned {date(b.actualreturndate)}</div>}
                      </td>
                      <td className="num">
                        <b>{b.chargeabledays}</b>
                        {b.extradays > 0 && <div className="cell-sub text-red">+{b.extradays} late</div>}
                      </td>
                      <td className="num">{money(b.agreeddailyrate)}</td>
                      <td className="num strong">{money(b.totalamount)}</td>
                      <td className={`num ${b.balancedue > 0 && b.bookingstatus !== 'Cancelled' ? 'text-red strong' : 'muted'}`}>{money(b.balancedue)}</td>
                      <td><BookingStatus b={b} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="summary-bar" style={{ borderRadius: 0 }}>
              <span>Bookings <b>{num(data.total)}</b></span>
              <span>Vehicles <b>{num(data.vehicles)}</b></span>
              <span>Days booked <b>{num(data.totaldays)}</b></span>
              <span>Amount <b>{money(data.totalamount)}</b></span>
              <span>Paid <b>{money(data.totalpaid)}</b></span>
            </div>
            <div className="pagination">
              <span>Page {page} of {pages}</span>
              <div className="row">
                <button className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
                <button className="btn btn-outline btn-sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
              </div>
            </div>
          </>
        ) : (
          <EmptyState icon={ClipboardList} title="No bookings found">
            {search || status ? 'Try another search or filter.' : 'Create the first booking to get started.'}
          </EmptyState>
        )}
      </Card>
    </div>
  );
}

export default function BookingsPage() {
  return (
    <RequirePermission perm="viewBookings">
      <Suspense>
        <BookingsList />
      </Suspense>
    </RequirePermission>
  );
}
