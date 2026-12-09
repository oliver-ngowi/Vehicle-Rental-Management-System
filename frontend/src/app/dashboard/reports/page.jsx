'use client';

import { useMemo, useState } from 'react';
import { Download, Printer, ChartColumn, Calendar } from 'lucide-react';
import { RequirePermission } from '@/components/AppShell';
import { PageHeader, Card, ErrorState, SkeletonRows, EmptyState, Segmented, StatusBadge } from '@/components/ui';
import { BarChart } from '@/components/charts';
import { useApi } from '@/lib/useApi';
import { money, moneyCompact, num, date, todayISO, addDays, downloadCSV } from '@/lib/format';

const MONEY_COLS = /amount|paid|received|refunded|total(?!rentals)|balance|cost|rate|billed|net|charge|revenue/i;
const DATE_COLS = /date$/i;
const STATUS_COLS = /status$|condition$/i;

// PostgreSQL returns lower-case column names; these are their display labels.
const LABELS = {
  vehicleid: 'Vehicle ID', bookingid: 'Booking', rentalid: 'Rental', maintenanceid: 'Job',
  registrationnumber: 'Registration', make: 'Make', model: 'Model', vehicle: 'Vehicle', categoryname: 'Category',
  firstname: 'First name', lastname: 'Last name', customername: 'Customer', customerphone: 'Phone',
  dailyrate: 'Daily rate', agreeddailyrate: 'Agreed rate', pickupdate: 'Pickup', expectedreturndate: 'Expected return',
  actualpickupdate: 'Picked up', actualreturndate: 'Returned', bookingstatus: 'Status', days: 'Days',
  payments: 'Payments', totalpaid: 'Total paid', pickupmileage: 'Odometer out (km)', daysout: 'Days out',
  daysoverdue: 'Days overdue', vehiclecount: 'Vehicles', available: 'Available', rented: 'Rented', jobs: 'Jobs',
  totalmaintenancecost: 'Maintenance cost', month: 'Month', rentals: 'Rentals', vehiclesrented: 'Vehicles rented',
  daysrented: 'Days rented', avgdaysperrental: 'Avg days / rental', daysinperiod: 'Days in period',
  utilisationpct: 'Utilisation', vehiclesused: 'Vehicles used', amountbilled: 'Amount billed', bookings: 'Bookings',
  daysbooked: 'Days booked', extradays: 'Extra days', extracharge: 'Extra charge', transactions: 'Transactions',
  received: 'Received', refunded: 'Refunded', netreceived: 'Net received', paymentmethod: 'Method', total: 'Total',
  totalamount: 'Total', balancedue: 'Balance due', maintenancedate: 'Date', maintenancetype: 'Type',
  maintenancestatus: 'Status', cost: 'Cost', description: 'Description', maintenancecost: 'Maintenance cost', net: 'Net',
};
const label = (c) => LABELS[c] || c.charAt(0).toUpperCase() + c.slice(1);

function cell(col, v) {
  if (v === null || v === undefined) return '—';
  if (STATUS_COLS.test(col)) return <StatusBadge status={v} />;
  if (DATE_COLS.test(col)) return date(v);
  if (/pct$/i.test(col)) return `${v}%`;
  if (typeof v === 'number' && MONEY_COLS.test(col) && !/days|jobs|count|transactions|payments|rentals/i.test(col)) return money(v);
  if (typeof v === 'number') return num(v);
  return v;
}

const PRESETS = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '180', label: '6 months' },
  { value: 'year', label: 'This year' },
  { value: 'custom', label: 'Custom' },
];

function Reports() {
  const list = useApi('/reports');
  const [key, setKey] = useState('rental-volume-by-month');
  const [preset, setPreset] = useState('180');
  const [custom, setCustom] = useState({ from: addDays(todayISO(), -30), to: todayISO() });

  const range = useMemo(() => {
    const to = todayISO();
    if (preset === 'custom') return custom;
    if (preset === 'year') return { from: `${to.slice(0, 4)}-01-01`, to };
    return { from: addDays(to, -Number(preset)), to };
  }, [preset, custom]);

  const meta = list.data?.find((r) => r.key === key);
  const { data, error, loading } = useApi(`/reports/${key}`, meta?.usesDates === false ? {} : range);
  const groups = useMemo(() => {
    const g = {};
    (list.data || []).forEach((r) => (g[r.group] ||= []).push(r));
    return Object.entries(g);
  }, [list.data]);

  const chart = data?.chart && data.rows.length > 0 && data.rows.length <= 40
    ? data.rows.map((r) => ({ label: String(r[data.chart.x]).slice(0, 10), value: Number(r[data.chart.y]) || 0 }))
    : null;
  const chartIsMoney = data?.chart && MONEY_COLS.test(data.chart.y) && !/days|pct/i.test(data.chart.y);

  // Column totals for numeric columns that make sense to add up
  const totals = useMemo(() => {
    if (!data?.rows?.length) return null;
    const t = {};
    let any = false;
    data.columns.forEach((c) => {
      if (/id$|pct|avg|year|mileage|daysinperiod/i.test(c)) return;
      if (data.rows.every((r) => typeof r[c] === 'number')) { t[c] = data.rows.reduce((s, r) => s + r[c], 0); any = true; }
    });
    return any ? t : null;
  }, [data]);

  return (
    <div className="page">
      <PageHeader
        title="Reports"
        description="The example queries from the specification plus operational reports: rental volume, utilisation, finance and maintenance."
        actions={
          <div className="row no-print">
            <button className="btn btn-outline" disabled={!data?.rows?.length} onClick={() => downloadCSV(`${key}_${range.from}_${range.to}.csv`, data.columns, data.rows)}><Download /> CSV</button>
            <button className="btn btn-outline" onClick={() => window.print()}><Printer /> Print</button>
          </div>
        }
      />
      <div className="grid" style={{ gridTemplateColumns: 'minmax(220px, 280px) minmax(0, 1fr)', alignItems: 'start' }}>
        <Card flush className="no-print">
          {list.loading && !list.data ? <SkeletonRows /> : groups.map(([g, items]) => (
            <div key={g} style={{ padding: '8px 8px 4px' }}>
              <div className="nav-group-label">{g}</div>
              {items.map((r) => (
                <button key={r.key} className={`nav-link ${key === r.key ? 'active' : ''}`} style={{ width: '100%', border: 0, background: key === r.key ? undefined : 'none', cursor: 'pointer', height: 'auto', minHeight: 34, padding: '6px 10px', textAlign: 'left' }} onClick={() => setKey(r.key)}>
                  {r.title}
                </button>
              ))}
            </div>
          ))}
        </Card>

        <div className="stack">
          <Card>
            <div className="between" style={{ flexWrap: 'wrap' }}>
              <div>
                <h2 className="card-title">{meta?.title || '…'}</h2>
                <p className="card-desc">{meta?.description}</p>
              </div>
              {meta?.usesDates !== false ? (
                <div className="row-wrap no-print">
                  <Segmented options={PRESETS} value={preset} onChange={setPreset} />
                  {preset === 'custom' && (
                    <>
                      <input className="input" type="date" style={{ width: 150 }} value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} aria-label="From" />
                      <input className="input" type="date" style={{ width: 150 }} value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} aria-label="To" />
                    </>
                  )}
                </div>
              ) : <span className="badge no-dot"><Calendar size={12} /> Current state</span>}
            </div>
            {meta?.usesDates !== false && <p className="hint" style={{ marginTop: 8 }}>Period: {date(range.from)} – {date(range.to)}</p>}
            {chart && (
              <div style={{ marginTop: 18 }}>
                <BarChart data={chart} format={(v, axis) => (chartIsMoney ? (axis ? moneyCompact(v) : money(v)) : /pct/i.test(data.chart.y) ? `${Math.round(v)}%` : num(Math.round(v * 10) / 10))} height={240} />
              </div>
            )}
          </Card>

          <ErrorState error={error} />
          <Card flush>
            {loading && !data ? <SkeletonRows rows={8} /> : data?.rows?.length ? (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr>{data.columns.map((c) => <th key={c} className={typeof data.rows[0][c] === 'number' ? 'num' : ''}>{label(c)}</th>)}</tr></thead>
                  <tbody>
                    {data.rows.map((r, i) => (
                      <tr key={i}>{data.columns.map((c) => <td key={c} className={typeof r[c] === 'number' ? 'num' : ''}>{cell(c, r[c])}</td>)}</tr>
                    ))}
                  </tbody>
                  {totals && (
                    <tfoot><tr>{data.columns.map((c, i) => <td key={c} className={c in totals ? 'num' : ''}>{c in totals ? cell(c, Math.round(totals[c] * 100) / 100) : i === 0 ? `Total (${data.rows.length} rows)` : ''}</td>)}</tr></tfoot>
                  )}
                </table>
              </div>
            ) : <EmptyState icon={ChartColumn} title="No rows for this period" />}
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  return (
    <RequirePermission perm="viewReports">
      <Reports />
    </RequirePermission>
  );
}
