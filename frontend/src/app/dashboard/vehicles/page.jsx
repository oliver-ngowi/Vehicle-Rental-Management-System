'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, CarFront } from 'lucide-react';
import { RequirePermission } from '@/components/AppShell';
import { PageHeader, Card, ErrorState, SkeletonRows, EmptyState, StatusBadge, Plate } from '@/components/ui';
import { VehicleFormModal } from '@/components/VehicleForm';
import { useApi, useDebounced } from '@/lib/useApi';
import { useAuth } from '@/lib/providers';
import { money, date, num } from '@/lib/format';

function Vehicles() {
  const { can } = useAuth();
  const router = useRouter();
  const [status, setStatus] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [search, setSearch] = useState('');
  const [show, setShow] = useState(false);
  const q = useDebounced(search);
  const categories = useApi('/categories');
  const { data, error, loading, reload } = useApi('/vehicles', { status, categoryId, search: q });
  const counts = (data || []).reduce((m, v) => ({ ...m, [v.vehiclestatus]: (m[v.vehiclestatus] || 0) + 1 }), {});

  return (
    <div className="page">
      <PageHeader
        title="Vehicles"
        description="The fleet with each vehicle's status, rate, odometer and days rented in the last 30 days."
        actions={can('editVehicles') && <button className="btn" onClick={() => setShow(true)}><Plus /> Add vehicle</button>}
      />
      <div className="tabs">
        {['', 'Available', 'Rented', 'Maintenance', 'Inactive'].map((s) => (
          <button key={s} className={`tab ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)}>
            {s || 'All'} {!status && data && <span className="count">{s ? counts[s] || 0 : data.length}</span>}
          </button>
        ))}
      </div>
      <ErrorState error={error} onRetry={reload} />
      <Card flush>
        <div className="table-toolbar">
          <div className="input-icon"><Search /><input className="input" placeholder="Search plate, make or model" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <select className="select" style={{ width: 170 }} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">All categories</option>
            {(categories.data || []).map((c) => <option key={c.categoryid} value={c.categoryid}>{c.categoryname}</option>)}
          </select>
        </div>
        {loading && !data ? (
          <SkeletonRows rows={8} />
        ) : data?.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Vehicle</th><th>Plate</th><th>Category</th><th>Year · Colour</th><th className="num">Daily rate</th><th className="num">Odometer</th><th className="num">Days rented (30d)</th><th>Status</th><th>Next</th></tr></thead>
              <tbody>
                {data.map((v) => (
                  <tr key={v.vehicleid} className="clickable" onClick={() => router.push(`/dashboard/vehicles/${v.vehicleid}`)}>
                    <td className="cell-main">
                      <div className="row" style={{ gap: 10 }}>
                        {v.imageurl
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img className="veh-thumb" src={v.imageurl} alt="" loading="lazy" />
                          : <span className="veh-thumb veh-thumb-empty"><CarFront /></span>}
                        {v.make} {v.model}
                      </div>
                    </td>
                    <td><Plate>{v.registrationnumber}</Plate></td>
                    <td>{v.categoryname}</td>
                    <td className="muted">{v.manufacturingyear || '—'} · {v.colour || '—'}</td>
                    <td className="num">{money(v.dailyrate)}</td>
                    <td className="num">{v.currentmileage != null ? `${num(v.currentmileage)} km` : '—'}</td>
                    <td className="num">
                      <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
                        <span className="progress" style={{ width: 60 }}><div style={{ width: `${Math.min(100, (v.daysrented30 / 30) * 100)}%` }} /></span>
                        <b>{v.daysrented30}</b>
                      </div>
                    </td>
                    <td><StatusBadge status={v.vehiclestatus} /></td>
                    <td className="small muted nowrap">
                      {v.dueback ? `Back ${date(v.dueback, { noYear: true })}` : v.nextbooking ? `Out ${date(v.nextbooking, { noYear: true })}` : v.openmaintenance ? `${v.openmaintenance} open job(s)` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={CarFront} title="No vehicles found" />
        )}
      </Card>
      <VehicleFormModal open={show} onClose={() => setShow(false)} onSaved={() => { setShow(false); reload(); }} />
    </div>
  );
}

export default function VehiclesPage() {
  return (
    <RequirePermission perm="viewVehicles">
      <Vehicles />
    </RequirePermission>
  );
}
