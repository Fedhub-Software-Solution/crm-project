import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  useGetBusinessAddressesQuery,
  useCreateBusinessAddressMutation,
  useUpdateBusinessAddressMutation,
  useSetDefaultBusinessAddressMutation,
  useDeleteBusinessAddressMutation,
  useGetCountriesQuery,
} from '../../shared/api/api';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import { IconPlus, IconCheck, IconClose, IconEdit, IconTrash } from '../../shared/components/Icons';
import type { BusinessAddress } from '../../shared/types';

interface AddressFormState {
  location: string;
  address: string;
  country: string;
  tax_name: string;
  tax_number: string;
  latitude: string;
  longitude: string;
  is_default: boolean;
}

const emptyForm = (): AddressFormState => ({
  location: '',
  address: '',
  country: '',
  tax_name: '',
  tax_number: '',
  latitude: '',
  longitude: '',
  is_default: false,
});

function AddressModal({
  open,
  title,
  initial,
  saving,
  onClose,
  onSave,
}: {
  open: boolean;
  title: string;
  initial?: BusinessAddress | null;
  saving: boolean;
  onClose: () => void;
  onSave: (data: AddressFormState) => Promise<void>;
}) {
  const [form, setForm] = useState<AddressFormState>(emptyForm());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const { data: countries = [] } = useGetCountriesQuery();

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setForm({
        location: initial.location || '',
        address: initial.address || '',
        country: initial.country || '',
        tax_name: initial.tax_name || '',
        tax_number: initial.tax_number || '',
        latitude: initial.latitude || '',
        longitude: initial.longitude || '',
        is_default: Boolean(initial.is_default),
      });
    } else {
      setForm(emptyForm());
    }
    setErrors({});
    setFormError('');
  }, [open, initial]);

  if (!open) return null;

  const set = (key: keyof AddressFormState, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.location.trim()) next.location = 'Required';
    if (!form.address.trim()) next.address = 'Required';
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length) return;
    try {
      await onSave(form);
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save address.')
          : 'Could not save address.';
      setFormError(message);
    }
  };

  return createPortal(
    <div className="settings-modal-overlay" role="dialog" aria-modal="true">
      <form className="settings-modal" onSubmit={(e) => void submit(e)} noValidate>
        <div className="settings-modal-header">
          <h2>{title}</h2>
          <button type="button" className="settings-modal-close" onClick={onClose} disabled={saving}>
            <IconClose size={18} />
          </button>
        </div>
        <div className="settings-modal-body">
          {formError && <div className="auth-error" style={{ marginBottom: 14 }}>{formError}</div>}

          <div className="proposal-form-grid proposal-form-grid-2">
            <div className="form-group">
              <label className="form-label">Country</label>
              <select
                className="form-control"
                value={form.country}
                onChange={(e) => set('country', e.target.value)}
              >
                <option value="">Select country</option>
                {countries.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Location<span className="req">*</span></label>
              <input
                className={`form-control ${errors.location ? 'is-invalid' : ''}`}
                value={form.location}
                onChange={(e) => set('location', e.target.value)}
                placeholder="e.g. New York, Jaipur, Dubai"
              />
              {errors.location && <div className="field-error">{errors.location}</div>}
            </div>
          </div>

          <div className="proposal-form-grid proposal-form-grid-2">
            <div className="form-group">
              <label className="form-label">Tax Name</label>
              <input
                className="form-control"
                value={form.tax_name}
                onChange={(e) => set('tax_name', e.target.value)}
                placeholder="Tax Name"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Tax</label>
              <input
                className="form-control"
                value={form.tax_number}
                onChange={(e) => set('tax_number', e.target.value)}
                placeholder="Enter Tax Number"
              />
            </div>
          </div>

          <div className="form-group proposal-form-full">
            <label className="form-label">Address<span className="req">*</span></label>
            <textarea
              className={`form-control ${errors.address ? 'is-invalid' : ''}`}
              rows={3}
              value={form.address}
              onChange={(e) => set('address', e.target.value)}
              placeholder="e.g. 132, My Street, Kingston, New York 12401"
            />
            {errors.address && <div className="field-error">{errors.address}</div>}
          </div>

          <div className="proposal-form-grid proposal-form-grid-2">
            <div className="form-group">
              <label className="form-label">Latitude</label>
              <input
                className="form-control"
                value={form.latitude}
                onChange={(e) => set('latitude', e.target.value)}
                placeholder="e.g. 38.895"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Longitude</label>
              <input
                className="form-control"
                value={form.longitude}
                onChange={(e) => set('longitude', e.target.value)}
                placeholder="e.g. 77.0364"
              />
            </div>
          </div>

          <div className="settings-map-hint">
            You can add latitude and longitude to store map coordinates for this address.
          </div>

          <label className="checkbox-label" style={{ marginTop: 12 }}>
            <input
              type="checkbox"
              checked={form.is_default}
              onChange={(e) => set('is_default', e.target.checked)}
            />
            Set as default address
          </label>
        </div>
        <div className="settings-modal-footer">
          <button type="button" className="link-cancel" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <IconCheck size={16} /> {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}

export default function BusinessAddress() {
  const { data: addresses = [], isLoading, isFetching } = useGetBusinessAddressesQuery();
  const [createAddress, { isLoading: creating }] = useCreateBusinessAddressMutation();
  const [updateAddress, { isLoading: updating }] = useUpdateBusinessAddressMutation();
  const [setDefault] = useSetDefaultBusinessAddressMutation();
  const [deleteAddress] = useDeleteBusinessAddressMutation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BusinessAddress | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BusinessAddress | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const saving = creating || updating;

  const openCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (row: BusinessAddress) => {
    setEditing(row);
    setModalOpen(true);
  };

  const onSave = async (form: AddressFormState) => {
    const payload = {
      location: form.location.trim(),
      address: form.address.trim(),
      country: form.country || null,
      tax_name: form.tax_name.trim() || null,
      tax_number: form.tax_number.trim() || null,
      latitude: form.latitude.trim() || null,
      longitude: form.longitude.trim() || null,
      is_default: form.is_default,
    };
    if (editing) {
      await updateAddress({ id: editing.id, ...payload }).unwrap();
      setToast('Address updated.');
    } else {
      await createAddress(payload).unwrap();
      setToast('Address added.');
    }
    setModalOpen(false);
    setEditing(null);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteAddress(pendingDelete.id).unwrap();
      setPendingDelete(null);
      setToast('Address deleted.');
    } catch {
      window.alert('Failed to delete address.');
    } finally {
      setDeleting(false);
    }
  };

  const rows = useMemo(() => addresses, [addresses]);

  return (
    <div className="settings-panel">
      <div className="dr-info-banner" style={{ marginBottom: 14 }}>
        The attendance and other modules utilize the default business address, but when creating
        records you have the option to select a different address as default address.
      </div>

      <div style={{ marginBottom: 14 }}>
        <button type="button" className="btn btn-dark" onClick={openCreate}>
          <IconPlus size={16} /> Add New Address
        </button>
      </div>

      <div className="fr-card">
        <div className="fr-card-head">
          <h3>Business Address</h3>
        </div>
        {(isLoading || isFetching) && <div className="fr-loading">Loading addresses…</div>}
        <div className="settings-table-wrap">
          <table className="settings-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Location</th>
                <th>Address</th>
                <th>Country</th>
                <th>Tax Name</th>
                <th>Default</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {!rows.length ? (
                <tr>
                  <td colSpan={7} className="settings-table-empty">No addresses yet.</td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr key={row.id}>
                    <td>{idx + 1}</td>
                    <td className="cell-primary">{row.location}</td>
                    <td>{row.address}</td>
                    <td>{row.country || '--'}</td>
                    <td>{row.tax_name || '--'}</td>
                    <td>
                      <label className="settings-default-radio">
                        <input
                          type="radio"
                          name="default-address"
                          checked={row.is_default}
                          onChange={() => {
                            if (!row.is_default) {
                              void setDefault(row.id)
                                .unwrap()
                                .then(() => setToast('Default address updated.'))
                                .catch(() => window.alert('Failed to set default.'));
                            }
                          }}
                        />
                        {row.is_default ? 'Default' : ''}
                      </label>
                    </td>
                    <td>
                      <div className="settings-row-actions">
                        <button type="button" className="btn btn-sm" onClick={() => openEdit(row)}>
                          <IconEdit size={14} /> Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setPendingDelete(row)}
                          disabled={row.is_default && rows.length === 1}
                        >
                          <IconTrash size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AddressModal
        open={modalOpen}
        title={editing ? 'Edit Address' : 'Add New Address'}
        initial={editing}
        saving={saving}
        onClose={() => { if (!saving) { setModalOpen(false); setEditing(null); } }}
        onSave={onSave}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete address"
        message={pendingDelete ? `Delete “${pendingDelete.location}”?` : ''}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
      {toast && <div className="toast-success">{toast}</div>}
    </div>
  );
}
