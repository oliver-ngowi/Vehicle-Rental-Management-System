'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { UserPlus, Search, Users } from 'lucide-react';
import { RequirePermission } from '@/components/AppShell';
import { PageHeader, Card, ErrorState, SkeletonRows, EmptyState, StatusBadge } from '@/components/ui';
import { CustomerFormModal } from '@/components/CustomerForm';
import { useApi, useDebounced } from '@/lib/useApi';
import { useAuth } from '@/lib/providers';
import { date, initials } from '@/lib/format';

function Customers() {
  const { can } = useAuth();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [show, setShow] = useState(false);
  const q = useDebounced(search);
  const { data, error, loading, reload } = useApi('/customers', { search: q });

  return (
    <div className="page">
      <PageHeader
        title="Customers"
        description="Renters with their contact details and driving licence."
        actions={can('editCustomers') && <button className="btn" onClick={() => setShow(true)}><UserPlus /> Register customer</button>}
      />
      <ErrorState error={error} onRetry={reload} />
      <Card flush>
        <div className="table-toolbar">
          <div className="input-icon"><Search /><input className="input" placeholder="Search name, phone, email or licence" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <span className="muted small">{data ? `${data.length} customers` : ''}</span>
        </div>
        {loading && !data ? (
          <SkeletonRows rows={8} />
        ) : data?.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Customer</th><th>Phone</th><th>Email</th><th>Licence</th><th>Licence status</th><th className="num">Bookings</th><th>Last booking</th></tr></thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c.customerid} className="clickable" onClick={() => router.push(`/dashboard/customers/${c.customerid}`)}>
                    <td>
                      <div className="row" style={{ gap: 10 }}>
                        <span className="avatar" style={{ width: 30, height: 30, fontSize: 11 }}>{initials(c.firstname, c.lastname)}</span>
                        <span className="cell-main">{c.firstname} {c.lastname}</span>
                        {c.activerentals > 0 && <span className="badge badge-violet">On rent</span>}
                      </div>
                    </td>
                    <td className="nowrap">{c.phonenumber}</td>
                    <td className="muted">{c.email || '—'}</td>
                    <td className="mono small">{c.licensenumber || '—'}{c.licenseclass && <div className="cell-sub">class {c.licenseclass}</div>}</td>
                    <td><StatusBadge status={c.licensestatus} />{c.expirydate && <div className="cell-sub" style={{ marginTop: 3 }}>to {date(c.expirydate)}</div>}</td>
                    <td className="num">{c.bookingcount}</td>
                    <td className="muted nowrap">{c.lastbooking ? date(c.lastbooking) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={Users} title="No customers found" />
        )}
      </Card>
      <CustomerFormModal open={show} onClose={() => setShow(false)} onSaved={(c) => { setShow(false); router.push(`/dashboard/customers/${c.customerid}`); }} />
    </div>
  );
}

export default function CustomersPage() {
  return (
    <RequirePermission perm="viewCustomers">
      <Customers />
    </RequirePermission>
  );
}
