'use client';

import { useEffect, useState } from 'react';
import { Plus, Pencil, Sparkles, TriangleAlert } from 'lucide-react';
import { PageHeader, Card, ErrorState, SkeletonRows, EmptyState, StatusBadge, Modal, Field, Spinner, Segmented } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { useAuth, useToast } from '@/lib/providers';
import { api } from '@/lib/api';
import { money, num } from '@/lib/format';

const EMPTY = { extraName: '', description: '', extraType: 'Equipment', priceType: 'PerDay', price: '', maxQuantity: 1, isActive: true };

function ExtraModal({ open, extra, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setError('');
    setF(extra
      ? { extraName: extra.extraname, description: extra.description || '', extraType: extra.extratype, priceType: extra.pricetype, price: extra.price, maxQuantity: extra.maxquantity, isActive: extra.isactive }
      : EMPTY);
  }, [open, extra]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = { ...f, price: Number(f.price), maxQuantity: f.extraType === 'Protection' ? 1 : Number(f.maxQuantity) };
      await api(extra ? `/extras/${extra.extraid}` : '/extras', { method: extra ? 'PUT' : 'POST', body });
      toast(extra ? 'Extra updated.' : 'Extra added.');
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={extra ? `Edit ${extra.extraname}` : 'Add an extra'}
      description="A new price applies to new bookings only. Existing bookings keep the price they were made with."
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancel</button><button className="btn" form="extra-form" disabled={busy}>{busy && <Spinner />} Save</button></>}>
      <form id="extra-form" onSubmit={submit} className="stack">
        {error && <div className="alert alert-red"><TriangleAlert /><div>{error}</div></div>}
        <div className="form-grid">
          <Field label="Name" required className="span-2"><input className="input" value={f.extraName} onChange={set('extraName')} maxLength={60} required /></Field>
          <Field label="Description" className="span-2"><input className="input" value={f.description} onChange={set('description')} maxLength={200} /></Field>
          <Field label="Type" className="span-2">
            <Segmented full options={['Protection', 'Equipment', 'Service']} value={f.extraType} onChange={(v) => setF({ ...f, extraType: v })} />
          </Field>
          <Field label="Price" required><input className="input" type="number" min="0" step="0.01" value={f.price} onChange={set('price')} required /></Field>
          <Field label="Charged">
            <select className="select" value={f.priceType} onChange={set('priceType')}>
              <option value="PerDay">Per day</option>
              <option value="PerRental">Once per rental</option>
            </select>
          </Field>
          <Field label="Most per booking" hint={f.extraType === 'Protection' ? 'Protection plans: one per booking' : '1 to 10'}>
            <input className="input" type="number" min="1" max="10" value={f.extraType === 'Protection' ? 1 : f.maxQuantity} onChange={set('maxQuantity')} disabled={f.extraType === 'Protection'} />
          </Field>
          <Field label="Offered to customers">
            <select className="select" value={f.isActive ? 'yes' : 'no'} onChange={(e) => setF({ ...f, isActive: e.target.value === 'yes' })}>
              <option value="yes">Yes</option>
              <option value="no">No (retired)</option>
            </select>
          </Field>
        </div>
      </form>
    </Modal>
  );
}

export default function ExtrasPage() {
  const { can } = useAuth();
  const { data, error, loading, reload } = useApi('/extras');
  const [modal, setModal] = useState(null); // 'new' | extra
  const canEdit = can('editCategories');

  return (
    <div className="page">
      <PageHeader
        title="Extras & protection"
        description="Protection plans, equipment and services customers can add to a booking online."
        actions={canEdit && <button className="btn" onClick={() => setModal('new')}><Plus /> Add extra</button>}
      />
      <ErrorState error={error} onRetry={reload} />
      <Card flush>
        {loading && !data ? <SkeletonRows /> : !data?.length ? <EmptyState icon={Sparkles} title="No extras yet" /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Extra</th><th>Type</th><th className="num">Price</th><th>Charged</th><th className="num">Max</th><th className="num">Times booked</th><th>Status</th>{canEdit && <th />}</tr></thead>
              <tbody>
                {data.map((x) => (
                  <tr key={x.extraid}>
                    <td><div className="cell-main">{x.extraname}</div><div className="cell-sub">{x.description}</div></td>
                    <td><span className={`badge no-dot ${x.extratype === 'Protection' ? 'badge-violet' : x.extratype === 'Equipment' ? 'badge-blue' : ''}`}>{x.extratype}</span></td>
                    <td className="num strong">{money(x.price)}</td>
                    <td className="muted">{x.pricetype === 'PerDay' ? 'per day' : 'per rental'}</td>
                    <td className="num">{x.maxquantity}</td>
                    <td className="num">{num(x.timesbooked)}</td>
                    <td><StatusBadge status={x.isactive ? 'Available' : 'Inactive'} label={x.isactive ? 'Offered' : 'Retired'} /></td>
                    {canEdit && <td className="right"><button className="btn btn-ghost btn-sm" onClick={() => setModal(x)}><Pencil /> Edit</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <ExtraModal open={!!modal} extra={modal === 'new' ? null : modal} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); }} />
    </div>
  );
}
