'use client';

import { useEffect, useState } from 'react';
import { UserPlus, Pencil, KeyRound, Power, UserCog, TriangleAlert } from 'lucide-react';
import { RequirePermission } from '@/components/AppShell';
import { PageHeader, Card, ErrorState, SkeletonRows, EmptyState, StatusBadge, Modal, Field, Spinner, ConfirmDialog } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { useAuth, useToast } from '@/lib/providers';
import { api } from '@/lib/api';
import { dateTime, initials } from '@/lib/format';

function EmployeeModal({ open, employee, onClose, onSaved }) {
  const toast = useToast();
  const roles = useApi(open ? '/roles' : null);
  const [f, setF] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setError('');
    setF(employee
      ? { roleId: employee.roleid, firstName: employee.firstname, lastName: employee.lastname, phoneNumber: employee.phonenumber, email: employee.email }
      : { roleId: '', firstName: '', lastName: '', phoneNumber: '', email: '', password: '' });
  }, [open, employee]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(employee ? `/employees/${employee.employeeid}` : '/employees', { method: employee ? 'PUT' : 'POST', body: { ...f, roleId: Number(f.roleId) } });
      toast(employee ? 'Employee updated.' : `${f.firstName} ${f.lastName} can now sign in.`);
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={employee ? 'Edit employee' : 'Add employee'}
      description={employee ? undefined : 'Creates the staff record and a sign-in account.'}
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancel</button><button className="btn" form="emp-form" disabled={busy}>{busy && <Spinner />} Save</button></>}
    >
      <form id="emp-form" onSubmit={submit} className="stack">
        {error && <div className="alert alert-red"><TriangleAlert /><div>{error}</div></div>}
        <div className="form-grid">
          <Field label="First name" required><input className="input" value={f.firstName || ''} onChange={set('firstName')} required maxLength={50} /></Field>
          <Field label="Last name" required><input className="input" value={f.lastName || ''} onChange={set('lastName')} required maxLength={50} /></Field>
          <Field label="Work email" required hint="Used to sign in"><input className="input" type="email" value={f.email || ''} onChange={set('email')} required maxLength={100} /></Field>
          <Field label="Phone number" required><input className="input" value={f.phoneNumber || ''} onChange={set('phoneNumber')} required maxLength={20} /></Field>
          <Field label="Role" required className={employee ? 'span-2' : ''}>
            <select className="select" value={f.roleId || ''} onChange={set('roleId')} required>
              <option value="" disabled>Choose…</option>
              {(roles.data || []).map((r) => <option key={r.roleid} value={r.roleid}>{r.rolename}</option>)}
            </select>
          </Field>
          {!employee && <Field label="Initial password" required hint="At least 8 characters"><input className="input" type="password" value={f.password || ''} onChange={set('password')} required minLength={8} autoComplete="new-password" /></Field>}
        </div>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({ employee, onClose }) {
  const toast = useToast();
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setPw(''); setError(''); }, [employee]);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/employees/${employee.employeeid}/account`, { method: 'PATCH', body: { password: pw } });
      toast(`Password reset for ${employee.firstname}.`);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open={!!employee} onClose={onClose} title={`Reset password · ${employee?.firstname} ${employee?.lastname}`}
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancel</button><button className="btn" form="pw-form" disabled={busy}>{busy && <Spinner />} Reset password</button></>}>
      <form id="pw-form" onSubmit={submit} className="stack">
        {error && <div className="alert alert-red"><TriangleAlert /><div>{error}</div></div>}
        <Field label="New password" hint="At least 8 characters. Give it to the employee securely."><input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} minLength={8} required autoComplete="new-password" /></Field>
      </form>
    </Modal>
  );
}

function Employees() {
  const { user } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload } = useApi('/employees');
  const [edit, setEdit] = useState(null);
  const [reset, setReset] = useState(null);
  const [toggle, setToggle] = useState(null);
  const [busy, setBusy] = useState(false);

  async function applyToggle() {
    setBusy(true);
    try {
      await api(`/employees/${toggle.employeeid}/account`, { method: 'PATCH', body: { isActive: !toggle.isactive } });
      toast(`${toggle.firstname}'s account ${toggle.isactive ? 'deactivated' : 'activated'}.`);
      setToggle(null);
      reload();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <PageHeader
        title="Employees"
        description="Staff members, their role and sign-in access. Employees are deactivated, not deleted, because bookings and rentals refer to them."
        actions={<button className="btn" onClick={() => setEdit({})}><UserPlus /> Add employee</button>}
      />
      <ErrorState error={error} onRetry={reload} />
      <Card flush>
        {loading && !data ? <SkeletonRows /> : data?.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Employee</th><th>Role</th><th>Phone</th><th className="num">Bookings</th><th className="num">Rentals</th><th className="num">Maintenance</th><th>Last sign-in</th><th>Access</th><th /></tr></thead>
              <tbody>
                {data.map((e) => (
                  <tr key={e.employeeid}>
                    <td>
                      <div className="row" style={{ gap: 10 }}>
                        <span className="avatar" style={{ width: 30, height: 30, fontSize: 11 }}>{initials(e.firstname, e.lastname)}</span>
                        <div><div className="cell-main">{e.firstname} {e.lastname}{e.employeeid === user.id && <span className="muted"> (you)</span>}</div><div className="cell-sub">{e.email}</div></div>
                      </div>
                    </td>
                    <td>{e.rolename}</td>
                    <td className="nowrap">{e.phonenumber}</td>
                    <td className="num">{e.bookingsprocessed}</td>
                    <td className="num">{e.rentalshandled}</td>
                    <td className="num">{e.maintenancerecorded}</td>
                    <td className="muted nowrap small">{e.lastlogin ? dateTime(e.lastlogin) : 'Never'}</td>
                    <td><StatusBadge status={e.isactive ? 'Active' : 'Inactive'} label={e.isactive ? 'Active' : 'Deactivated'} /></td>
                    <td className="right nowrap">
                      <button className="btn btn-ghost btn-icon btn-sm" title="Edit" aria-label="Edit" onClick={() => setEdit(e)}><Pencil /></button>
                      <button className="btn btn-ghost btn-icon btn-sm" title="Reset password" aria-label="Reset password" onClick={() => setReset(e)}><KeyRound /></button>
                      {e.employeeid !== user.id && <button className="btn btn-ghost btn-icon btn-sm" title={e.isactive ? 'Deactivate' : 'Activate'} aria-label="Toggle access" onClick={() => setToggle(e)}><Power /></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState icon={UserCog} title="No employees" />}
      </Card>
      <EmployeeModal open={!!edit} employee={edit?.employeeid ? edit : null} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />
      <ResetPasswordModal employee={reset} onClose={() => setReset(null)} />
      <ConfirmDialog open={!!toggle} onClose={() => setToggle(null)} onConfirm={applyToggle} busy={busy} tone={toggle?.isactive ? 'danger' : 'success'}
        title={toggle ? `${toggle.isactive ? 'Deactivate' : 'Activate'} ${toggle.firstname} ${toggle.lastname}?` : ''} confirmLabel={toggle?.isactive ? 'Deactivate' : 'Activate'}>
        {toggle?.isactive ? 'They will be signed out and unable to sign in. Their records stay in the history.' : 'They will be able to sign in again with their password.'}
      </ConfirmDialog>
    </div>
  );
}

export default function EmployeesPage() {
  return (
    <RequirePermission perm="manageEmployees">
      <Employees />
    </RequirePermission>
  );
}
