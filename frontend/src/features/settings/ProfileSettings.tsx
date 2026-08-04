import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  useGetProfileQuery,
  useUpdateProfileMutation,
  useGetEmergencyContactsQuery,
  useCreateEmergencyContactMutation,
  useUpdateEmergencyContactMutation,
  useDeleteEmergencyContactMutation,
  useGetProfileDocumentsQuery,
  useCreateProfileDocumentMutation,
  useDeleteProfileDocumentMutation,
  useGetSalutationsQuery,
  useGetLanguagesQuery,
  useGetGendersQuery,
  useGetCountriesQuery,
} from '../../shared/api/api';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import {
  IconCheck,
  IconClose,
  IconEdit,
  IconEye,
  IconPlus,
  IconTrash,
} from '../../shared/components/Icons';
import { setCredentials } from '../auth/authSlice';
import type { AuthState } from '../auth/authSlice';
import type {
  EmergencyContact,
  EmergencyContactInput,
  ProfileDocument,
  UserProfile,
} from '../../shared/types';

type TabKey = 'profile' | 'emergency' | 'documents';

function readFileAsDataUrl(file: File): Promise<{ url: string; size: number; mime: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        url: String(reader.result || ''),
        size: file.size,
        mime: file.type || 'application/octet-stream',
      });
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

function ContactModal({
  open,
  title,
  initial,
  saving,
  onClose,
  onSave,
}: {
  open: boolean;
  title: string;
  initial?: EmergencyContact | null;
  saving: boolean;
  onClose: () => void;
  onSave: (data: EmergencyContactInput) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [relationship, setRelationship] = useState('');
  const [address, setAddress] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(initial?.name || '');
    setEmail(initial?.email || '');
    setMobile(initial?.mobile || '');
    setRelationship(initial?.relationship || '');
    setAddress(initial?.address || '');
    setErrors({});
    setFormError('');
  }, [open, initial]);

  if (!open) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'Required';
    if (!mobile.trim()) next.mobile = 'Required';
    if (!relationship.trim()) next.relationship = 'Required';
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length) return;
    try {
      await onSave({
        name: name.trim(),
        email: email.trim() || null,
        mobile: mobile.trim(),
        relationship: relationship.trim(),
        address: address.trim() || null,
      });
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save contact.')
          : 'Could not save contact.';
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
              <label className="form-label">Name<span className="req">*</span></label>
              <input
                className={`form-control ${errors.name ? 'is-invalid' : ''}`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. John Doe"
              />
              {errors.name && <div className="field-error">{errors.name}</div>}
            </div>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input
                type="email"
                className="form-control"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. johndoe@example.com"
              />
            </div>
          </div>
          <div className="proposal-form-grid proposal-form-grid-2">
            <div className="form-group">
              <label className="form-label">Mobile<span className="req">*</span></label>
              <input
                className={`form-control ${errors.mobile ? 'is-invalid' : ''}`}
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="e.g. 1234567890"
              />
              {errors.mobile && <div className="field-error">{errors.mobile}</div>}
            </div>
            <div className="form-group">
              <label className="form-label">Relationship<span className="req">*</span></label>
              <input
                className={`form-control ${errors.relationship ? 'is-invalid' : ''}`}
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                placeholder="e.g. father"
              />
              {errors.relationship && <div className="field-error">{errors.relationship}</div>}
            </div>
          </div>
          <div className="form-group proposal-form-full">
            <label className="form-label">Address</label>
            <textarea
              className="form-control"
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g. 132, My Street, Kingston, New York 12401"
            />
          </div>
        </div>
        <div className="settings-modal-footer">
          <button type="button" className="link-cancel" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <IconCheck size={16} /> {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}

function DocumentModal({
  open,
  saving,
  onClose,
  onSave,
}: {
  open: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: (data: { file_name: string; file_url: string; file_size: number; mime_type: string }) => Promise<void>;
}) {
  const [fileName, setFileName] = useState('');
  const [fileMeta, setFileMeta] = useState<{ url: string; size: number; mime: string; name: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setFileName('');
    setFileMeta(null);
    setErrors({});
    setFormError('');
  }, [open]);

  if (!open) return null;

  const onPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const payload = await readFileAsDataUrl(file);
      setFileMeta({ ...payload, name: file.name });
      if (!fileName.trim()) setFileName(file.name.replace(/\.[^.]+$/, '') || file.name);
    } catch {
      setFormError('Could not read file.');
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!fileName.trim()) next.file_name = 'Required';
    if (!fileMeta) next.file = 'Required';
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length || !fileMeta) return;
    try {
      await onSave({
        file_name: fileName.trim(),
        file_url: fileMeta.url,
        file_size: fileMeta.size,
        mime_type: fileMeta.mime,
      });
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not upload file.')
          : 'Could not upload file.';
      setFormError(message);
    }
  };

  return createPortal(
    <div className="settings-modal-overlay" role="dialog" aria-modal="true">
      <form className="settings-modal settings-modal-sm" onSubmit={(e) => void submit(e)} noValidate>
        <div className="settings-modal-header">
          <h2>Add File</h2>
          <button type="button" className="settings-modal-close" onClick={onClose} disabled={saving}>
            <IconClose size={18} />
          </button>
        </div>
        <div className="settings-modal-body">
          {formError && <div className="auth-error" style={{ marginBottom: 14 }}>{formError}</div>}
          <div className="form-group">
            <label className="form-label">File name<span className="req">*</span></label>
            <input
              className={`form-control ${errors.file_name ? 'is-invalid' : ''}`}
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
            />
            {errors.file_name && <div className="field-error">{errors.file_name}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Upload File<span className="req">*</span></label>
            <button
              type="button"
              className={`settings-upload-zone ${errors.file ? 'is-invalid' : ''}`}
              onClick={() => inputRef.current?.click()}
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M12 16V7M12 7l-3.5 3.5M12 7l3.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M5 16.5V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-1.5" strokeLinecap="round" />
              </svg>
              <span>{fileMeta ? fileMeta.name : 'Choose a file'}</span>
            </button>
            <input ref={inputRef} type="file" hidden onChange={(e) => void onPick(e)} />
            {errors.file && <div className="field-error">{errors.file}</div>}
          </div>
        </div>
        <div className="settings-modal-footer">
          <button type="button" className="link-cancel" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <IconCheck size={16} /> {saving ? 'Submitting…' : 'Submit'}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}

function ProfileTab({
  profile,
  onSaved,
}: {
  profile: UserProfile;
  onSaved: (p: UserProfile) => void;
}) {
  const [updateProfile, { isLoading: saving }] = useUpdateProfileMutation();
  const { data: salutations = [] } = useGetSalutationsQuery();
  const { data: languages = [] } = useGetLanguagesQuery();
  const { data: genders = [] } = useGetGendersQuery();
  const { data: countries = [] } = useGetCountriesQuery();
  const fileRef = useRef<HTMLInputElement>(null);

  const [salutation, setSalutation] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [googleCalendar, setGoogleCalendar] = useState(false);
  const [country, setCountry] = useState('');
  const [mobile, setMobile] = useState('');
  const [language, setLanguage] = useState('English');
  const [gender, setGender] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [toast, setToast] = useState('');

  useEffect(() => {
    setSalutation(profile.salutation || '');
    setName(profile.name || '');
    setEmail(profile.email || '');
    setPassword('');
    setEmailNotifications(profile.email_notifications !== false);
    setGoogleCalendar(Boolean(profile.google_calendar));
    setCountry(profile.country || '');
    setMobile(profile.mobile || '');
    setLanguage(profile.language || 'English');
    setGender(profile.gender || '');
    setAvatarUrl(profile.avatar_url || null);
  }, [profile]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const onAvatar = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Please choose an image file.');
      return;
    }
    try {
      const payload = await readFileAsDataUrl(file);
      setAvatarUrl(payload.url);
    } catch {
      setFormError('Could not read image.');
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'Required';
    if (!email.trim()) next.email = 'Required';
    if (password && password.length < 8) next.password = 'Must have at least 8 characters';
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length) return;

    try {
      const updated = await updateProfile({
        name: name.trim(),
        email: email.trim(),
        password: password || undefined,
        salutation: salutation || null,
        mobile: mobile.trim() || null,
        country: country || null,
        gender: gender || null,
        language: language || 'English',
        avatar_url: avatarUrl,
        email_notifications: emailNotifications,
        google_calendar: googleCalendar,
      }).unwrap();
      setPassword('');
      setToast('Profile saved.');
      onSaved(updated);
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save profile.')
          : 'Could not save profile.';
      setFormError(message);
    }
  };

  const initials = useMemo(
    () =>
      name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('') || 'U',
    [name]
  );

  return (
    <form className="form-card proposal-form" onSubmit={(e) => void onSubmit(e)} noValidate>
      <div className="form-body">
        {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

        <div className="form-group">
          <label className="form-label">Profile Picture</label>
          <div className="settings-avatar-box">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Profile" className="settings-avatar-img" />
            ) : (
              <div className="settings-avatar-placeholder">{initials}</div>
            )}
            <div className="settings-avatar-actions">
              <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()}>
                Change
              </button>
              {avatarUrl && (
                <button type="button" className="btn btn-sm" onClick={() => setAvatarUrl(null)}>
                  Remove
                </button>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void onAvatar(e)} />
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-3">
          <div className="form-group">
            <label className="form-label">Your Name</label>
            <div className="settings-name-row">
              <select className="form-control settings-salutation" value={salutation} onChange={(e) => setSalutation(e.target.value)}>
                <option value="">--</option>
                {salutations.map((s) => (
                  <option key={s.id} value={s.name}>{s.name}</option>
                ))}
              </select>
              <input
                className={`form-control ${errors.name ? 'is-invalid' : ''}`}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            {errors.name && <div className="field-error">{errors.name}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Your Email<span className="req">*</span></label>
            <input
              type="email"
              className={`form-control ${errors.email ? 'is-invalid' : ''}`}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {errors.email && <div className="field-error">{errors.email}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Your Password</label>
            <div className="settings-password-wrap">
              <input
                type={showPassword ? 'text' : 'password'}
                className={`form-control ${errors.password ? 'is-invalid' : ''}`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Must have at least 8 characters"
                autoComplete="new-password"
              />
              <button
                type="button"
                className="settings-password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                title={showPassword ? 'Hide' : 'Show'}
              >
                <IconEye size={16} />
              </button>
            </div>
            <div className="field-hint">Leave blank to keep the current password.</div>
            {errors.password && <div className="field-error">{errors.password}</div>}
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-3">
          <div className="form-group">
            <label className="form-label">Receive email notifications?</label>
            <div className="settings-radio-row">
              <label className="settings-radio">
                <input
                  type="radio"
                  checked={emailNotifications}
                  onChange={() => setEmailNotifications(true)}
                />
                Enable
              </label>
              <label className="settings-radio">
                <input
                  type="radio"
                  checked={!emailNotifications}
                  onChange={() => setEmailNotifications(false)}
                />
                Disable
              </label>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Enable Google Calendar</label>
            <div className="settings-radio-row">
              <label className="settings-radio">
                <input
                  type="radio"
                  checked={googleCalendar}
                  onChange={() => setGoogleCalendar(true)}
                />
                Yes
              </label>
              <label className="settings-radio">
                <input
                  type="radio"
                  checked={!googleCalendar}
                  onChange={() => setGoogleCalendar(false)}
                />
                No
              </label>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Country</label>
            <select className="form-control" value={country} onChange={(e) => setCountry(e.target.value)}>
              <option value="">--</option>
              {countries.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-3">
          <div className="form-group">
            <label className="form-label">Mobile</label>
            <input className="form-control" value={mobile} onChange={(e) => setMobile(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Change Language</label>
            <select className="form-control" value={language} onChange={(e) => setLanguage(e.target.value)}>
              {languages.map((l) => (
                <option key={l.id} value={l.name}>{l.name}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Gender</label>
            <select className="form-control" value={gender} onChange={(e) => setGender(e.target.value)}>
              <option value="">--</option>
              {genders.map((g) => (
                <option key={g.id} value={g.name}>{g.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="form-footer">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          <IconCheck size={16} /> {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
      {toast && <div className="toast-success">{toast}</div>}
    </form>
  );
}

function EmergencyTab() {
  const { data: contacts = [], isLoading } = useGetEmergencyContactsQuery();
  const [createContact, { isLoading: creating }] = useCreateEmergencyContactMutation();
  const [updateContact, { isLoading: updating }] = useUpdateEmergencyContactMutation();
  const [deleteContact] = useDeleteEmergencyContactMutation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EmergencyContact | null>(null);
  const [pendingDelete, setPendingDelete] = useState<EmergencyContact | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const saving = creating || updating;

  const onSave = async (data: EmergencyContactInput) => {
    if (editing) {
      await updateContact({ id: editing.id, ...data }).unwrap();
      setToast('Contact updated.');
    } else {
      await createContact(data).unwrap();
      setToast('Contact added.');
    }
    setModalOpen(false);
    setEditing(null);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteContact(pendingDelete.id).unwrap();
      setPendingDelete(null);
      setToast('Contact deleted.');
    } catch {
      window.alert('Failed to delete contact.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="settings-panel">
      <div style={{ marginBottom: 14 }}>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => { setEditing(null); setModalOpen(true); }}
        >
          <IconPlus size={16} /> Create New
        </button>
      </div>

      <div className="fr-card">
        {isLoading && <div className="fr-loading">Loading contacts…</div>}
        <div className="settings-table-wrap">
          <table className="settings-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Mobile</th>
                <th>Relationship</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {!contacts.length ? (
                <tr>
                  <td colSpan={5} className="settings-table-empty">- No record found. -</td>
                </tr>
              ) : (
                contacts.map((row) => (
                  <tr key={row.id}>
                    <td className="cell-primary">{row.name}</td>
                    <td>{row.email || '--'}</td>
                    <td>{row.mobile}</td>
                    <td>{row.relationship}</td>
                    <td>
                      <div className="settings-row-actions">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => { setEditing(row); setModalOpen(true); }}
                        >
                          <IconEdit size={14} /> Edit
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => setPendingDelete(row)}>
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

      <ContactModal
        open={modalOpen}
        title={editing ? 'Edit Emergency Contact' : 'Add New Emergency Contact'}
        initial={editing}
        saving={saving}
        onClose={() => { if (!saving) { setModalOpen(false); setEditing(null); } }}
        onSave={onSave}
      />
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete contact"
        message={pendingDelete ? `Delete “${pendingDelete.name}”?` : ''}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
      {toast && <div className="toast-success">{toast}</div>}
    </div>
  );
}

function DocumentsTab() {
  const { data: docs = [], isLoading } = useGetProfileDocumentsQuery();
  const [createDoc, { isLoading: saving }] = useCreateProfileDocumentMutation();
  const [deleteDoc] = useDeleteProfileDocumentMutation();
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ProfileDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const onSave = async (data: {
    file_name: string;
    file_url: string;
    file_size: number;
    mime_type: string;
  }) => {
    await createDoc(data).unwrap();
    setModalOpen(false);
    setToast('File uploaded.');
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteDoc(pendingDelete.id).unwrap();
      setPendingDelete(null);
      setToast('File deleted.');
    } catch {
      window.alert('Failed to delete file.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="settings-panel">
      <div style={{ marginBottom: 14 }}>
        <button type="button" className="btn-link-add" onClick={() => setModalOpen(true)}>
          <IconPlus size={14} /> Add Files
        </button>
      </div>

      <div className="fr-card">
        {isLoading && <div className="fr-loading">Loading documents…</div>}
        {!isLoading && !docs.length ? (
          <div className="settings-docs-empty">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
              <path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
            </svg>
            <div>- No file uploaded. -</div>
          </div>
        ) : (
          <div className="settings-table-wrap">
            <table className="settings-table">
              <thead>
                <tr>
                  <th>File Name</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <a href={row.file_url} download={row.file_name} className="cell-link">
                        {row.file_name}
                      </a>
                    </td>
                    <td>
                      <button type="button" className="btn btn-sm" onClick={() => setPendingDelete(row)}>
                        <IconTrash size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <DocumentModal
        open={modalOpen}
        saving={saving}
        onClose={() => { if (!saving) setModalOpen(false); }}
        onSave={onSave}
      />
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete file"
        message={pendingDelete ? `Delete “${pendingDelete.file_name}”?` : ''}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
      {toast && <div className="toast-success">{toast}</div>}
    </div>
  );
}

export default function ProfileSettings() {
  const { data: profile, isLoading } = useGetProfileQuery();
  const [tab, setTab] = useState<TabKey>('profile');
  const dispatch = useDispatch();
  const token = useSelector((s: { auth: AuthState }) => s.auth.token);

  const onSaved = (updated: UserProfile) => {
    if (!token) return;
    dispatch(
      setCredentials({
        token,
        user: {
          id: updated.id,
          name: updated.name,
          email: updated.email,
          role: updated.role,
          designation: updated.designation,
          avatar_url: updated.avatar_url,
          salutation: updated.salutation,
          mobile: updated.mobile,
          country: updated.country,
          gender: updated.gender,
          language: updated.language,
          email_notifications: updated.email_notifications,
          google_calendar: updated.google_calendar,
        },
      })
    );
  };

  if (isLoading && !profile) {
    return <div className="fr-loading">Loading profile…</div>;
  }

  if (!profile) {
    return <div className="auth-error">Could not load profile.</div>;
  }

  return (
    <div className="fr-card settings-profile-card">
      <div className="dr-tabs settings-profile-tabs">
        <button type="button" className={tab === 'profile' ? 'active' : ''} onClick={() => setTab('profile')}>
          Profile
        </button>
        <button type="button" className={tab === 'emergency' ? 'active' : ''} onClick={() => setTab('emergency')}>
          Emergency Contacts
        </button>
        <button type="button" className={tab === 'documents' ? 'active' : ''} onClick={() => setTab('documents')}>
          Documents
        </button>
      </div>

      <div className="settings-profile-body">
        {tab === 'profile' && <ProfileTab profile={profile} onSaved={onSaved} />}
        {tab === 'emergency' && <EmergencyTab />}
        {tab === 'documents' && <DocumentsTab />}
      </div>
    </div>
  );
}
