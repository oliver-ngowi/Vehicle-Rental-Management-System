'use client';

// Shared page for the two small lookup tables: VEHICLE_CATEGORY and STAFF_ROLE.
import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, TriangleAlert } from 'lucide-react';
import { PageHeader, Card, ErrorState, SkeletonRows, EmptyState, Modal, Field, Spinner, ConfirmDialog } from './ui';
import { useApi } from '@/lib/useApi';
import { useToast } from '@/lib/providers';
import { api } from '@/lib/api';

export default function LookupPage({ title, description, endpoint, idKey, nameKey, nameField, nameLabel, canEdit, columns, countKey, icon }) {
  const toast = useToast();
  const { data, error, loading, reload } = useApi(endpoint);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [f, setF] = useState({ name: '', description: '' });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (editing) {
      setF({ name: editing[nameKey] || '', description: editing.description || '' });
      setFormError('');
    }
  }, [editing, nameKey]);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setFormError('');
    try {
      const body = { [nameField]: f.name, description: f.description || null };
      await api(editing[idKey] ? `${endpoint}/${editing[idKey]}` : endpoint, { method: editing[idKey] ? 'PUT' : 'POST', body });
      toast(`${f.name} saved.`);
      setEditing(null);
      reload();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`${endpoint}/${deleting[idKey]}`, { method: 'DELETE' });
      toast(`${deleting[nameKey]} deleted.`);
      setDeleting(null);
      reload();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <PageHeader title={title} description={description} actions={canEdit && <button className="btn" onClick={() => setEditing({})}><Plus /> Add</button>} />
      <ErrorState error={error} onRetry={reload} />
      <Card flush>
        {loading && !data ? (
          <SkeletonRows />
        ) : data?.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{nameLabel}</th><th>Description</th>
                  {columns.map((c) => <th key={c.key} className={c.num ? 'num' : ''}>{c.label}</th>)}
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.map((row) => (
                  <tr key={row[idKey]}>
                    <td className="cell-main">{row[nameKey]}</td>
                    <td className="muted">{row.description || '—'}</td>
                    {columns.map((c) => <td key={c.key} className={c.num ? 'num' : ''}>{c.render ? c.render(row) : row[c.key]}</td>)}
                    <td className="right nowrap">
                      {canEdit && (
                        <>
                          <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setEditing(row)} aria-label="Edit"><Pencil /></button>
                          <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setDeleting(row)} disabled={row[countKey] > 0} title={row[countKey] > 0 ? 'In use; cannot be deleted' : 'Delete'} aria-label="Delete"><Trash2 /></button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={icon} title={`No ${title.toLowerCase()} yet`} />
        )}
      </Card>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.[idKey] ? `Edit ${editing[nameKey]}` : `Add ${nameLabel.toLowerCase()}`}
        footer={<><button className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button><button className="btn" form="lookup-form" disabled={busy}>{busy && <Spinner />} Save</button></>}
      >
        <form id="lookup-form" onSubmit={save} className="stack">
          {formError && <div className="alert alert-red"><TriangleAlert /><div>{formError}</div></div>}
          <Field label={nameLabel} required hint="Must be unique"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={40} required autoFocus /></Field>
          <Field label="Description"><textarea className="textarea" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={150} /></Field>
        </form>
      </Modal>
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={remove} busy={busy} title={`Delete ${deleting?.[nameKey]}?`} confirmLabel="Delete">
        It is not used by any record, so it can be removed. This cannot be undone.
      </ConfirmDialog>
    </div>
  );
}
