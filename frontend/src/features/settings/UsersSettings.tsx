import { useCallback, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { selectCurrentUser } from '../../features/auth';
import { hasRole, normalizeRole, roleLabel, type AppRole } from '../../shared/auth/roles';
import {
  useCreateManagedUserMutation,
  useGetManagedUsersQuery,
  useUpdateManagedUserMutation,
} from '../../shared/api/api';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import type { ManagedUser } from '../../shared/types';

const emptyForm = {
  name: '',
  email: '',
  password: '',
  role: 'employee' as AppRole,
  designation: '',
  mobile: '',
  is_active: true,
};

export default function UsersSettings() {
  const me = useSelector(selectCurrentUser);
  const isAdmin = hasRole(me?.role, 'admin');
  const { data: users = [], isLoading } = useGetManagedUsersQuery(undefined, { skip: !isAdmin });
  const [createUser, { isLoading: creating }] = useCreateManagedUserMutation();
  const [updateUser, { isLoading: updating }] = useUpdateManagedUserMutation();
  const [editing, setEditing] = useState<ManagedUser | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setError('');
    setDrawerOpen(true);
  };

  const openEdit = useCallback((u: ManagedUser) => {
    setEditing(u);
    setForm({
      name: u.name,
      email: u.email,
      password: '',
      role: normalizeRole(u.role),
      designation: u.designation || '',
      mobile: u.mobile || '',
      is_active: u.is_active !== false,
    });
    setError('');
    setDrawerOpen(true);
  }, []);

  const columns = useMemo<MRT_ColumnDef<ManagedUser>[]>(
    () => [
      {
        id: 'name',
        header: 'Name',
        accessorFn: (row) => row.name,
        size: 220,
        Cell: ({ row }) => (
          <div>
            <div className="cell-primary">{row.original.name}</div>
            {row.original.designation && (
              <div className="cell-muted">{row.original.designation}</div>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'email',
        header: 'Email',
        size: 240,
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>()}</span>,
      },
      {
        id: 'role',
        header: 'Role',
        accessorFn: (row) => normalizeRole(row.role),
        size: 120,
        Cell: ({ row }) => {
          const role = normalizeRole(row.original.role);
          return (
            <span className={`role-pill role-pill-${role}`}>
              {roleLabel(role)}
            </span>
          );
        },
      },
      {
        id: 'status',
        header: 'Status',
        accessorFn: (row) => (row.is_active === false ? 'Inactive' : 'Active'),
        size: 100,
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>()}</span>,
      },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        enableSorting: false,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right' },
        Cell: ({ row }) => (
          <button type="button" className="btn-link" onClick={() => openEdit(row.original)}>
            Edit
          </button>
        ),
      },
    ],
    [openEdit]
  );

  const save = async () => {
    setError('');
    try {
      if (editing) {
        await updateUser({
          id: editing.id,
          name: form.name.trim(),
          email: form.email.trim(),
          role: form.role,
          designation: form.designation.trim() || null,
          mobile: form.mobile.trim() || null,
          is_active: form.is_active,
          ...(form.password ? { password: form.password } : {}),
        }).unwrap();
        setToast('User updated.');
      } else {
        await createUser({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
          designation: form.designation.trim() || null,
          mobile: form.mobile.trim() || null,
        }).unwrap();
        setToast('User created.');
      }
      setDrawerOpen(false);
      window.setTimeout(() => setToast(''), 3000);
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Save failed')
          : 'Save failed';
      setError(message);
    }
  };

  if (!isAdmin) {
    return <div className="page-loading">Only administrators can manage users.</div>;
  }

  return (
    <div className="users-settings">
      <div className="users-settings-toolbar">
        <div>
          <h3 className="users-settings-title">Users &amp; Roles</h3>
          <p className="users-settings-sub">Create users and assign admin, manager, or employee roles.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openAdd}>
          Add User
        </button>
      </div>

      <DataTable
        columns={columns}
        data={users}
        isLoading={isLoading}
        enableRowSelection={false}
        getRowId={(row) => String(row.id)}
        tableOptions={{ localization: { noRecordsToDisplay: 'No users found.' } }}
      />

      {drawerOpen && (
        <div className="event-note-modal-backdrop" role="presentation">
          <button type="button" className="event-note-modal-scrim" aria-label="Close" onClick={() => setDrawerOpen(false)} />
          <div className="event-note-modal" role="dialog" aria-modal="true">
            <div className="event-note-modal-header">
              <h3>{editing ? 'Edit User' : 'Add User'}</h3>
              <button type="button" className="event-note-modal-close" onClick={() => setDrawerOpen(false)}>×</button>
            </div>
            <div className="event-note-modal-body">
              {error && <div className="auth-error" style={{ marginBottom: 12 }}>{error}</div>}
              <div className="form-group">
                <label className="form-label">Name<span className="req">*</span></label>
                <input className="form-control" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Email<span className="req">*</span></label>
                <input className="form-control" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">
                  Password{editing ? '' : <span className="req">*</span>}
                  {editing ? ' (leave blank to keep)' : ''}
                </label>
                <input className="form-control" type="password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Role<span className="req">*</span></label>
                <select className="form-control" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as AppRole }))}>
                  <option value="admin">Admin</option>
                  <option value="manager">Manager</option>
                  <option value="employee">Employee</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Designation</label>
                <input className="form-control" value={form.designation} onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Mobile</label>
                <input className="form-control" value={form.mobile} onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))} />
              </div>
              {editing && (
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                  />
                  Active
                </label>
              )}
            </div>
            <div className="event-note-modal-footer">
              <button type="button" className="link-cancel" onClick={() => setDrawerOpen(false)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={creating || updating} onClick={() => void save()}>
                {creating || updating ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast-success">{toast}</div>}
    </div>
  );
}
