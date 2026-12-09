'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus, Search, Wrench, Hammer, Coins, CalendarDays } from 'lucide-react';
import { RequirePermission } from '@/components/AppShell';
import { PageHeader, Card, ErrorState, SkeletonRows, EmptyState, StatusBadge, Plate, StatCard } from '@/components/ui';
import { MaintenanceFormModal } from '@/components/MaintenanceForm';
import { useApi, useDebounced } from '@/lib/useApi';
import { useAuth } from '@/lib/providers';
import { money, date, num } from '@/lib/format';

function Maintenance() {
  const { can } = useAuth();
  const [status, setStatus] = useState('Open');
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null);
  const q = useDebounced(search);
  const { data, error, loading, reload } = useApi('/maintenance', { status, type, search: q });
  const t = data?.totals;

  return (
    <div className="page">
      <PageHeader
        title="Maintenance"
        description="Inspections, repairs and servicing. Open jobs keep the vehicle out of service until they are completed."
        actions={can('editMaintenance') && <button className="btn" onClick={() => setModal({})}><Plus /> Log maintenance</button>}
      />
      <div className="stack" style={{ gap: 20 }}>
        <div className="grid-3">
          <StatCard label="Open jobs" value={num(t?.opencount)} icon={Hammer} tone="amber" sub="Pending or in progress" />
          <StatCard label="Cost this month" value={money(t?.costthismonth)} icon={CalendarDays} tone="blue" sub="Jobs dated this month" />
          <StatCard label="Total cost" value={money(t?.totalcost)} icon={Coins} sub="Matching the filters" />
        </div>
        <div className="tabs" style={{ marginBottom: 0 }}>
          {[['Open', 'Open'], ['', 'All'], ['Pending', 'Pending'], ['In Progress', 'In progress'], ['Completed', 'Completed']].map(([k, l]) => (
            <button key={l} className={`tab ${status === k ? 'active' : ''}`} onClick={() => setStatus(k)}>{l}</button>
          ))}
        </div>
        <ErrorState error={error} onRetry={reload} />
        <Card flush>
          <div className="table-toolbar">
            <div className="input-icon"><Search /><input className="input" placeholder="Search plate or description" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
            <select className="select" style={{ width: 150 }} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">All types</option>{['Service', 'Repair', 'Inspection'].map((x) => <option key={x}>{x}</option>)}
            </select>
          </div>
          {loading && !data ? (
            <SkeletonRows rows={6} />
          ) : data?.data?.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Job</th><th>Date</th><th>Vehicle</th><th>Type</th><th>Description</th><th>Recorded by</th><th>Status</th><th className="num">Cost</th><th /></tr></thead>
                <tbody>
                  {data.data.map((m) => (
                    <tr key={m.maintenanceid}>
                      <td className="mono strong">M-{m.maintenanceid}</td>
                      <td className="nowrap">{date(m.maintenancedate)}</td>
                      <td><Link href={`/dashboard/vehicles/${m.vehicleid}`}><Plate>{m.registrationnumber}</Plate></Link><div className="cell-sub" style={{ marginTop: 3 }}>{m.make} {m.model}</div></td>
                      <td>{m.maintenancetype}</td>
                      <td style={{ maxWidth: 360 }}>{m.description}</td>
                      <td className="muted">{m.employeename}</td>
                      <td><StatusBadge status={m.maintenancestatus} /></td>
                      <td className="num">{money(m.cost)}</td>
                      <td className="right">{can('editMaintenance') && <button className="btn btn-outline btn-sm" onClick={() => setModal(m)}>Update</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={Wrench} title={status === 'Open' ? 'No open maintenance jobs' : 'No maintenance records'} />
          )}
        </Card>
      </div>
      <MaintenanceFormModal
        open={!!modal}
        record={modal?.maintenanceid ? modal : null}
        onClose={() => setModal(null)}
        onSaved={() => { setModal(null); reload(); }}
      />
    </div>
  );
}

export default function MaintenancePage() {
  return (
    <RequirePermission perm="viewMaintenance">
      <Maintenance />
    </RequirePermission>
  );
}
