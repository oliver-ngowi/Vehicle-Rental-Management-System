'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { KeyRound, Undo2, Search } from 'lucide-react';
import { RequirePermission } from '@/components/AppShell';
import { PageHeader, Card, ErrorState, SkeletonRows, EmptyState, StatusBadge, Plate } from '@/components/ui';
import { ReturnModal } from '@/components/BookingModals';
import { useApi } from '@/lib/useApi';
import { useAuth } from '@/lib/providers';
import { api } from '@/lib/api';
import { money, date, num, plural } from '@/lib/format';

function Rentals() {
  const { can } = useAuth();
  const params = useSearchParams();
  const [tab, setTab] = useState(params.get('filter') === 'overdue' ? 'Overdue' : 'Active');
  const [search, setSearch] = useState('');
  const [returning, setReturning] = useState(null);
  const { data, error, loading, reload } = useApi('/rentals', { status: tab === 'Completed' ? 'Completed' : 'Active' });

  const rows = useMemo(() => {
    let r = data || [];
    if (tab === 'Overdue') r = r.filter((x) => x.isoverdue);
    if (search) {
      const s = search.toLowerCase();
      r = r.filter((x) => `${x.customername} ${x.registrationnumber} ${x.make} ${x.model}`.toLowerCase().includes(s));
    }
    return r;
  }, [data, tab, search]);

  async function openReturn(r) {
    // The return form needs the full booking (payments, rate, rental)
    const booking = await api(`/bookings/${r.bookingid}`);
    setReturning(booking);
  }

  const totalDays = rows.reduce((s, r) => s + (r.actualdays || 0), 0);

  return (
    <div className="page">
      <PageHeader title="Rentals" description="Vehicles handed over to customers: when they left, when they are due back and how many days they have been out." />
      <div className="tabs">
        {['Active', 'Overdue', 'Completed'].map((t) => (
          <button key={t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
            {t === 'Active' ? 'On rent' : t}
          </button>
        ))}
      </div>
      <ErrorState error={error} onRetry={reload} />
      <Card flush>
        <div className="table-toolbar">
          <div className="input-icon"><Search /><input className="input" placeholder="Search customer or vehicle" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        </div>
        {loading && !data ? (
          <SkeletonRows rows={6} />
        ) : rows.length ? (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Rental</th><th>Customer</th><th>Vehicle</th><th>Picked up</th><th>{tab === 'Completed' ? 'Returned' : 'Due back'}</th>
                    <th className="num">Days rented</th><th className="num">{tab === 'Completed' ? 'Distance' : 'Odometer out'}</th><th className="num">Balance</th><th>Status</th><th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.rentalid}>
                      <td><Link href={`/dashboard/bookings/${r.bookingid}`} className="mono strong">R-{r.rentalid}</Link><div className="cell-sub">booking #{r.bookingid}</div></td>
                      <td><div className="cell-main">{r.customername}</div><div className="cell-sub">{r.customerphone}</div></td>
                      <td><Plate>{r.registrationnumber}</Plate><div className="cell-sub" style={{ marginTop: 3 }}>{r.make} {r.model}</div></td>
                      <td className="nowrap">{date(r.actualpickupdate)}<div className="cell-sub">{r.pickupfuellevel ? `fuel ${r.pickupfuellevel}` : ''}</div></td>
                      <td className="nowrap">
                        {tab === 'Completed' ? date(r.actualreturndate) : date(r.expectedreturndate)}
                        {r.isoverdue && <div className="cell-sub text-red strong">{plural(r.daysoverdue, 'day')} late</div>}
                        {tab === 'Completed' && r.extradays > 0 && <div className="cell-sub text-red">+{r.extradays} late</div>}
                      </td>
                      <td className="num"><b>{r.actualdays}</b><span className="muted"> / {r.planneddays}</span></td>
                      <td className="num">{tab === 'Completed' ? `${num(r.distancedriven)} km` : `${num(r.pickupmileage)} km`}</td>
                      <td className={`num ${r.balancedue > 0 ? 'text-red strong' : 'muted'}`}>{money(r.balancedue)}</td>
                      <td>{tab === 'Completed' ? <StatusBadge status={r.returncondition} /> : <StatusBadge status={r.isoverdue ? 'Overdue' : 'Active'} label={r.isoverdue ? 'Overdue' : 'On rent'} />}</td>
                      <td className="right">
                        {can('handleRentals') && r.rentalstatus === 'Active' && (
                          <button className="btn btn-outline btn-sm" onClick={() => openReturn(r)}><Undo2 /> Return</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="summary-bar">
              <span>Rentals <b>{rows.length}</b></span>
              <span>Vehicles <b>{new Set(rows.map((r) => r.registrationnumber)).size}</b></span>
              <span>Days rented <b>{num(totalDays)}</b></span>
              <span>Balance owed <b>{money(rows.reduce((s, r) => s + Math.max(0, r.balancedue), 0))}</b></span>
            </div>
          </>
        ) : (
          <EmptyState icon={KeyRound} title={tab === 'Overdue' ? 'No overdue rentals' : tab === 'Active' ? 'No vehicles on rent' : 'No completed rentals'} />
        )}
      </Card>
      {returning && (
        <ReturnModal booking={returning} open onClose={() => setReturning(null)} onDone={() => { setReturning(null); reload(); }} />
      )}
    </div>
  );
}

export default function RentalsPage() {
  return (
    <RequirePermission perm="viewRentals">
      <Suspense>
        <Rentals />
      </Suspense>
    </RequirePermission>
  );
}
