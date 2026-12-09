'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Pencil, ClipboardList, Wrench, KeyRound, CalendarDays, Wallet, Gauge, Power, CircleCheck, Trash2 } from 'lucide-react';
import { RequirePermission } from '@/components/AppShell';
import { PageHeader, Card, ErrorState, Loading, StatusBadge, BookingStatus, Plate, Figures, EmptyState, ConfirmDialog } from '@/components/ui';
import { VehicleFormModal } from '@/components/VehicleForm';
import { MaintenanceFormModal } from '@/components/MaintenanceForm';
import { useApi } from '@/lib/useApi';
import { useAuth, useToast } from '@/lib/providers';
import { api } from '@/lib/api';
import { money, date, num } from '@/lib/format';
import { useRouter } from 'next/navigation';

function VehicleDetail() {
  const { id } = useParams();
  const router = useRouter();
  const { can } = useAuth();
  const toast = useToast();
  const { data: v, error, loading, reload } = useApi(`/vehicles/${id}`);
  const [modal, setModal] = useState(null);
  const [tab, setTab] = useState('bookings');
  const [busy, setBusy] = useState(false);

  if (loading && !v) return <Loading />;
  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;

  async function setStatus(status) {
    setBusy(true);
    try {
      await api(`/vehicles/${v.vehicleid}/status`, { method: 'PATCH', body: { status } });
      toast(`${v.registrationnumber} is now ${status}.`);
      setModal(null);
      reload();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`/vehicles/${v.vehicleid}`, { method: 'DELETE' });
      toast(`${v.registrationnumber} deleted.`);
      router.push('/dashboard/vehicles');
    } catch (err) {
      toast(err.message, 'error');
      setModal(null);
    } finally {
      setBusy(false);
    }
  }

  const s = v.stats;
  const neverUsed = v.bookings.length === 0 && v.maintenance.length === 0;

  return (
    <div className="page">
      <PageHeader
        back={{ href: '/dashboard/vehicles', label: 'Vehicles' }}
        title={<span className="row" style={{ gap: 12 }}>{v.make} {v.model} <Plate>{v.registrationnumber}</Plate> <StatusBadge status={v.vehiclestatus} /></span>}
        description={`${v.categoryname} · ${v.manufacturingyear || 'year unknown'} · ${v.colour || 'colour unknown'} · ${money(v.dailyrate)} per day`}
        actions={
          <>
            {can('editVehicles') && neverUsed && <button className="btn btn-outline" onClick={() => setModal('delete')}><Trash2 /> Delete</button>}
            {can('vehicleStatus') && v.vehiclestatus === 'Inactive' && <button className="btn btn-outline" disabled={busy} onClick={() => setStatus('Available')}><CircleCheck /> Reactivate</button>}
            {can('vehicleStatus') && ['Available', 'Maintenance'].includes(v.vehiclestatus) && !v.openmaintenance && (
              <button className="btn btn-outline" onClick={() => setModal('inactive')}><Power /> Set inactive</button>
            )}
            {can('editMaintenance') && v.vehiclestatus !== 'Rented' && <button className="btn btn-outline" onClick={() => setModal('maintenance')}><Wrench /> Log maintenance</button>}
            {can('editVehicles') && <button className="btn btn-outline" onClick={() => setModal('edit')}><Pencil /> Edit</button>}
            {can('editBookings') && ['Available', 'Rented'].includes(v.vehiclestatus) && (
              <Link className="btn" href={`/dashboard/bookings/new?vehicle=${v.vehicleid}`}><ClipboardList /> Book</Link>
            )}
          </>
        }
      />
      <div className="stack" style={{ gap: 20 }}>
        <div className={v.imageurl ? 'veh-overview' : ''}>
        {v.imageurl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="veh-photo" src={v.imageurl} alt={`${v.make} ${v.model}`} />
        )}
        <Figures
          items={[
            { label: 'Total rentals', value: num(s.totalrentals), icon: KeyRound },
            { label: 'Total days rented', value: num(s.totaldaysrented), icon: CalendarDays },
            { label: 'Days rented (30 days)', value: v.daysrented30, unit: '/ 30' },
            { label: 'Odometer', value: v.currentmileage != null ? num(v.currentmileage) : '—', unit: 'km', icon: Gauge },
            { label: 'Amount billed', value: money(s.totalrevenue), icon: Wallet },
            { label: 'Maintenance cost', value: money(s.totalmaintenancecost), icon: Wrench },
          ]}
        />
        </div>

        <div className="tabs" style={{ marginBottom: 0 }}>
          <button className={`tab ${tab === 'bookings' ? 'active' : ''}`} onClick={() => setTab('bookings')}>Bookings & rentals <span className="count">{v.bookings.length}</span></button>
          <button className={`tab ${tab === 'maintenance' ? 'active' : ''}`} onClick={() => setTab('maintenance')}>Maintenance history <span className="count">{v.maintenance.length}</span></button>
        </div>

        {tab === 'bookings' ? (
          <Card flush>
            {v.bookings.length ? (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Booking</th><th>Customer</th><th>Planned</th><th>Actual</th><th className="num">Days booked</th><th className="num">Days rented</th><th className="num">Total</th><th>Status</th></tr></thead>
                  <tbody>
                    {v.bookings.map((b) => (
                      <tr key={b.bookingid}>
                        <td><Link className="mono strong" href={`/dashboard/bookings/${b.bookingid}`}>#{b.bookingid}</Link></td>
                        <td>{b.customername}</td>
                        <td className="nowrap small">{date(b.pickupdate)} → {date(b.expectedreturndate)}</td>
                        <td className="nowrap small">{b.actualpickupdate ? `${date(b.actualpickupdate)} → ${b.actualreturndate ? date(b.actualreturndate) : 'out'}` : '—'}</td>
                        <td className="num">{b.planneddays}</td>
                        <td className="num">{b.actualdays ?? '—'}</td>
                        <td className="num">{money(b.totalamount)}</td>
                        <td><BookingStatus b={b} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState icon={ClipboardList} title="Never booked" />}
          </Card>
        ) : (
          <Card flush>
            {v.maintenance.length ? (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Recorded by</th><th>Status</th><th className="num">Cost</th></tr></thead>
                  <tbody>
                    {v.maintenance.map((m) => (
                      <tr key={m.maintenanceid}>
                        <td className="nowrap">{date(m.maintenancedate)}</td>
                        <td>{m.maintenancetype}</td>
                        <td style={{ maxWidth: 420 }}>{m.description}</td>
                        <td className="muted">{m.employeename}</td>
                        <td><StatusBadge status={m.maintenancestatus} /></td>
                        <td className="num">{money(m.cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState icon={Wrench} title="No maintenance recorded" />}
          </Card>
        )}
      </div>

      <VehicleFormModal open={modal === 'edit'} vehicle={v} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); }} />
      <MaintenanceFormModal open={modal === 'maintenance'} vehicleId={v.vehicleid} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); }} />
      <ConfirmDialog open={modal === 'inactive'} onClose={() => setModal(null)} busy={busy} onConfirm={() => setStatus('Inactive')} title={`Set ${v.registrationnumber} inactive?`} confirmLabel="Set inactive">
        Inactive vehicles cannot be booked. The history is kept and you can reactivate it later.
      </ConfirmDialog>
      <ConfirmDialog open={modal === 'delete'} onClose={() => setModal(null)} busy={busy} onConfirm={remove} title={`Delete ${v.registrationnumber}?`} confirmLabel="Delete vehicle">
        This vehicle has never been booked or serviced, so it can be removed permanently. This cannot be undone.
      </ConfirmDialog>
    </div>
  );
}

export default function VehicleDetailPage() {
  return (
    <RequirePermission perm="viewVehicles">
      <VehicleDetail />
    </RequirePermission>
  );
}
