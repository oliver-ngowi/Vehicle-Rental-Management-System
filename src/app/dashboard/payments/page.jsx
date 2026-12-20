'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus, Search, Wallet, Download, Banknote, Undo2, Clock } from 'lucide-react';
import { RequirePermission } from '@/components/AppShell';
import { PageHeader, Card, ErrorState, SkeletonRows, EmptyState, StatusBadge, StatCard, ConfirmDialog } from '@/components/ui';
import { PaymentModal } from '@/components/BookingModals';
import { useApi, useDebounced } from '@/lib/useApi';
import { useAuth, useToast } from '@/lib/providers';
import { api } from '@/lib/api';
import { money, date, num, downloadCSV } from '@/lib/format';

const NEXT_STATUS = { Pending: ['Paid', 'Failed'], Paid: ['Refunded'] };

function Payments() {
  const { can } = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState({ status: '', method: '', from: '', to: '' });
  const [search, setSearch] = useState('');
  const [show, setShow] = useState(false);
  const [change, setChange] = useState(null);
  const [busy, setBusy] = useState(false);
  const q = useDebounced(search);
  const { data, error, loading, reload } = useApi('/payments', { ...filters, search: q });
  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });

  async function applyStatus() {
    setBusy(true);
    try {
      await api(`/payments/${change.p.paymentid}/status`, { method: 'PATCH', body: { paymentStatus: change.to } });
      toast(`Payment marked ${change.to}.`);
      setChange(null);
      reload();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const t = data?.totals;
  return (
    <div className="page">
      <PageHeader
        title="Payments"
        description="Every payment transaction. A booking can have several (deposit, balance, refund). Payments are never deleted; their status changes instead."
        actions={
          <>
            {data?.data?.length > 0 && (
              <button className="btn btn-outline" onClick={() => downloadCSV('payments.csv', ['paymentid', 'paymentdate', 'bookingid', 'customername', 'registrationnumber', 'paymentmethod', 'referencenumber', 'paymentstatus', 'amountpaid'], data.data)}>
                <Download /> Export
              </button>
            )}
            {can('recordPayments') && <button className="btn" onClick={() => setShow(true)}><Plus /> Record payment</button>}
          </>
        }
      />
      <div className="stack" style={{ gap: 20 }}>
        <div className="grid-4">
          <StatCard label="Received" value={money(t?.received)} icon={Banknote} tone="green" sub="Status Paid" />
          <StatCard label="Refunded" value={money(t?.refunded)} icon={Undo2} tone="violet" sub="Returned to customers" />
          <StatCard label="Pending" value={money(t?.pending)} icon={Clock} tone="amber" sub="Awaiting confirmation" />
          <StatCard label="Transactions" value={num(t?.count)} icon={Wallet} sub="Matching the filters" />
        </div>
        <ErrorState error={error} onRetry={reload} />
        <Card flush>
          <div className="table-toolbar">
            <div className="input-icon"><Search /><input className="input" placeholder="Customer, plate or reference" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
            <select className="select" style={{ width: 140 }} value={filters.status} onChange={set('status')}>
              <option value="">All statuses</option>{['Paid', 'Pending', 'Failed', 'Refunded'].map((s) => <option key={s}>{s}</option>)}
            </select>
            <select className="select" style={{ width: 150 }} value={filters.method} onChange={set('method')}>
              <option value="">All methods</option>{['Cash', 'Bank', 'Mobile Money', 'Card'].map((s) => <option key={s}>{s}</option>)}
            </select>
            <input className="input" type="date" style={{ width: 150 }} value={filters.from} onChange={set('from')} aria-label="From date" />
            <input className="input" type="date" style={{ width: 150 }} value={filters.to} onChange={set('to')} aria-label="To date" />
          </div>
          {loading && !data ? (
            <SkeletonRows rows={8} />
          ) : data?.data?.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Payment</th><th>Date</th><th>Booking</th><th>Customer</th><th>Method</th><th>Reference</th><th>Status</th><th className="num">Amount</th><th className="num">Booking balance</th><th /></tr></thead>
                <tbody>
                  {data.data.map((p) => (
                    <tr key={p.paymentid}>
                      <td className="mono strong">P-{p.paymentid}</td>
                      <td className="nowrap">{date(p.paymentdate)}</td>
                      <td><Link href={`/dashboard/bookings/${p.bookingid}`} className="mono">#{p.bookingid}</Link><div className="cell-sub">{p.registrationnumber}</div></td>
                      <td>{p.customername}</td>
                      <td>{p.paymentmethod}</td>
                      <td className="mono small">{p.referencenumber || '—'}</td>
                      <td><StatusBadge status={p.paymentstatus} /></td>
                      <td className={`num strong ${p.paymentstatus === 'Refunded' ? 'text-red' : ''}`}>{p.paymentstatus === 'Refunded' ? '−' : ''}{money(p.amountpaid)}</td>
                      <td className={`num ${p.balancedue > 0 && p.bookingstatus !== 'Cancelled' ? 'text-red' : 'muted'}`}>{money(p.balancedue)}</td>
                      <td className="right nowrap">
                        {can('recordPayments') && (NEXT_STATUS[p.paymentstatus] || []).map((s) => (
                          <button key={s} className="btn btn-ghost btn-sm" onClick={() => setChange({ p, to: s })}>Mark {s.toLowerCase()}</button>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={Wallet} title="No payments match" />
          )}
        </Card>
      </div>
      <PaymentModal open={show} onClose={() => setShow(false)} onDone={() => { setShow(false); reload(); }} />
      <ConfirmDialog
        open={!!change}
        onClose={() => setChange(null)}
        onConfirm={applyStatus}
        busy={busy}
        tone={change?.to === 'Paid' ? 'success' : 'danger'}
        title={change ? `Mark payment P-${change.p.paymentid} as ${change.to}?` : ''}
        confirmLabel={change ? `Mark ${change.to.toLowerCase()}` : ''}
      >
        {change && `${money(change.p.amountpaid)} by ${change.p.paymentmethod} for booking #${change.p.bookingid}. This status change is permanent.`}
      </ConfirmDialog>
    </div>
  );
}

export default function PaymentsPage() {
  return (
    <RequirePermission perm="viewPayments">
      <Payments />
    </RequirePermission>
  );
}
