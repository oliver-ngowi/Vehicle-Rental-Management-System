'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Pencil, ClipboardList, Phone, Mail, MapPin, IdCard, Trash2, CalendarDays, Wallet, Hourglass, KeyRound, Globe, Ban } from 'lucide-react';
import { RequirePermission } from '@/components/AppShell';
import { PageHeader, Card, ErrorState, Loading, StatusBadge, BookingStatus, Plate, Figures, EmptyState, ConfirmDialog, Modal, Field } from '@/components/ui';
import { CustomerFormModal } from '@/components/CustomerForm';
import { useApi } from '@/lib/useApi';
import { useAuth, useToast } from '@/lib/providers';
import { api } from '@/lib/api';
import { money, date, dateTime, num } from '@/lib/format';

/**
 * Website sign-in for this customer. Staff set a temporary password and give
 * it to the customer in person, after checking their ID.
 */
function OnlineAccess({ c, canEdit, onChanged }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/customers/${c.customerid}/online-access`, { method: 'PUT', body: { password } });
      toast(c.hasonlineaccount ? 'Password reset. Give the new password to the customer.' : 'Online access turned on. Give the password to the customer.');
      setOpen(false);
      setPassword('');
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function toggle(active) {
    try {
      await api(`/customers/${c.customerid}/online-access`, { method: 'PATCH', body: { active } });
      toast(active ? 'Online access enabled.' : 'Online access disabled.');
      onChanged();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  const status = !c.hasonlineaccount ? null : c.onlineaccountactive ? 'Active' : 'Inactive';
  return (
    <Card title="Online access" description="Sign-in on the customer website" actions={status && <StatusBadge status={status === 'Active' ? 'Valid' : 'Cancelled'} label={status} />}>
      {c.hasonlineaccount ? (
        <div className="stack-sm">
          <div className="small muted">
            Signs in with <b>{c.email}</b>. Last sign-in: {c.onlinelastlogin ? dateTime(c.onlinelastlogin) : 'never'}.
          </div>
          {canEdit && (
            <div className="row-wrap">
              <button className="btn btn-outline btn-sm" onClick={() => setOpen(true)}><KeyRound /> Reset password</button>
              <button className="btn btn-outline btn-sm" onClick={() => toggle(!c.onlineaccountactive)}>
                {c.onlineaccountactive ? <><Ban /> Disable</> : <><Globe /> Enable</>}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="stack-sm">
          <div className="small muted">
            {c.email ? 'This customer cannot sign in on the website yet.' : 'Add an email address first. The customer signs in with it.'}
          </div>
          {canEdit && c.email && <div><button className="btn btn-sm" onClick={() => setOpen(true)}><Globe /> Turn on online access</button></div>}
        </div>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={c.hasonlineaccount ? 'Reset website password' : 'Turn on online access'}
        description={`Check the customer's ID first. Then give them this password; they can change it in My account.`}
        footer={<><button className="btn btn-outline" onClick={() => setOpen(false)}>Cancel</button><button className="btn" form="online-access" disabled={busy}>Save password</button></>}
      >
        <form id="online-access" onSubmit={save} className="stack">
          {error && <div className="alert alert-red"><div>{error}</div></div>}
          <Field label="Temporary password" hint="At least 8 characters">
            <input className="input" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} maxLength={72} required autoComplete="off" />
          </Field>
        </form>
      </Modal>
    </Card>
  );
}

function CustomerDetail() {
  const { id } = useParams();
  const router = useRouter();
  const { can } = useAuth();
  const toast = useToast();
  const { data: c, error, loading, reload } = useApi(`/customers/${id}`);
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);

  if (loading && !c) return <Loading />;
  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;

  async function remove() {
    setBusy(true);
    try {
      await api(`/customers/${c.customerid}`, { method: 'DELETE' });
      toast('Customer deleted.');
      router.push('/dashboard/customers');
    } catch (err) {
      toast(err.message, 'error');
      setModal(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <PageHeader
        back={{ href: '/dashboard/customers', label: 'Customers' }}
        title={`${c.firstname} ${c.lastname}`}
        description={`Customer #${c.customerid} · ${c.bookingcount} booking(s)`}
        actions={
          <>
            {can('deleteCustomers') && c.bookingcount === 0 && <button className="btn btn-outline" onClick={() => setModal('delete')}><Trash2 /> Delete</button>}
            {can('editCustomers') && <button className="btn btn-outline" onClick={() => setModal('edit')}><Pencil /> Edit</button>}
            {can('editBookings') && c.licensestatus !== 'Missing' && c.licensestatus !== 'Expired' && (
              <Link href="/dashboard/bookings/new" className="btn"><ClipboardList /> New booking</Link>
            )}
          </>
        }
      />
      <div className="stack" style={{ gap: 20 }}>
        <Figures
          items={[
            { label: 'Rentals', value: num(c.bookings.filter((b) => b.rentalid).length), icon: KeyRound },
            { label: 'Days rented', value: num(c.totals.daysrented), icon: CalendarDays },
            { label: 'Total billed', value: money(c.totals.totalbilled), icon: Wallet },
            { label: 'Total paid', value: money(c.totals.totalpaid) },
            { label: 'Balance due', value: money(c.totals.balancedue), icon: Hourglass, highlight: c.totals.balancedue > 0 },
          ]}
        />
        <div className="grid-main-side">
          <Card flush title="Booking history">
            {c.bookings.length ? (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Booking</th><th>Vehicle</th><th>Dates</th><th className="num">Days</th><th className="num">Total</th><th className="num">Balance</th><th>Status</th></tr></thead>
                  <tbody>
                    {c.bookings.map((b) => (
                      <tr key={b.bookingid}>
                        <td><Link href={`/dashboard/bookings/${b.bookingid}`} className="mono strong">#{b.bookingid}</Link></td>
                        <td><Plate>{b.registrationnumber}</Plate> <span className="small muted">{b.make} {b.model}</span></td>
                        <td className="nowrap small">{date(b.pickupdate)} → {date(b.expectedreturndate)}</td>
                        <td className="num">{b.chargeabledays}</td>
                        <td className="num">{money(b.totalamount)}</td>
                        <td className={`num ${b.balancedue > 0 && b.bookingstatus !== 'Cancelled' ? 'text-red' : 'muted'}`}>{money(b.balancedue)}</td>
                        <td><BookingStatus b={b} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState icon={ClipboardList} title="No bookings yet" />}
          </Card>
          <div className="stack" style={{ gap: 20 }}>
            <Card title="Contact">
              <div className="stack-sm">
                <div className="row small"><Phone size={15} className="muted" /> {c.phonenumber}</div>
                <div className="row small"><Mail size={15} className="muted" /> {c.email || <span className="muted">No email</span>}</div>
                <div className="row small"><MapPin size={15} className="muted" /> {c.address || <span className="muted">No address</span>}</div>
              </div>
            </Card>
            <Card title="Driving licence" actions={<StatusBadge status={c.licensestatus} />}>
              {c.licensenumber ? (
                <dl className="dl">
                  <dt>Number</dt><dd className="mono">{c.licensenumber}</dd>
                  <dt>Class</dt><dd>{c.licenseclass}</dd>
                  <dt>Issued</dt><dd>{date(c.issuedate)}</dd>
                  <dt>Expires</dt><dd className={c.licensestatus !== 'Valid' ? 'text-red' : ''}>{date(c.expirydate)}</dd>
                </dl>
              ) : (
                <EmptyState icon={IdCard} title="No licence on file" action={can('editCustomers') && <button className="btn btn-sm" onClick={() => setModal('edit')}>Add licence</button>}>
                  The customer cannot be booked until a licence is added.
                </EmptyState>
              )}
            </Card>
            <OnlineAccess c={c} canEdit={can('editCustomers')} onChanged={reload} />
          </div>
        </div>
      </div>
      <CustomerFormModal open={modal === 'edit'} customer={c} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); }} />
      <ConfirmDialog open={modal === 'delete'} onClose={() => setModal(null)} onConfirm={remove} busy={busy} title={`Delete ${c.firstname} ${c.lastname}?`} confirmLabel="Delete customer">
        This customer has no bookings, so the record and licence can be removed. This cannot be undone.
      </ConfirmDialog>
    </div>
  );
}

export default function CustomerDetailPage() {
  return (
    <RequirePermission perm="viewCustomers">
      <CustomerDetail />
    </RequirePermission>
  );
}
