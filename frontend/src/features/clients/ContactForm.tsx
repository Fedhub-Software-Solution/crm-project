import { useEffect, useState, type ChangeEvent } from 'react';
import {
  useGetCountriesQuery,
  useGetGendersQuery,
  useGetLanguagesQuery,
  useGetSalutationsQuery,
} from '../../shared/api/api';
import { IconCheck, IconEye } from '../../shared/components/Icons';
import type { ClientContactRecord } from '../../shared/types';

interface ContactFormProps {
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
  initial?: Partial<ClientContactRecord> | Record<string, unknown>;
}

interface ContactFormState {
  title: string;
  salutation: string;
  name: string;
  email: string;
  password: string;
  country: string;
  mobile: string;
  mobile_country_code: string;
  address: string;
  gender: string;
  language: string;
  login_allowed: boolean;
  avatar_url: string;
}

const emptyForm = (): ContactFormState => ({
  title: '',
  salutation: '',
  name: '',
  email: '',
  password: '',
  country: '',
  mobile: '',
  mobile_country_code: '',
  address: '',
  gender: 'Male',
  language: 'English',
  login_allowed: false,
  avatar_url: '',
});

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="field-error">{message}</span>;
}

function readFileAsDataUrl(file: File, maxSize = 320): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Failed to load image'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.75));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function generatePassword(length = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  let out = '';
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < length; i += 1) out += chars[bytes[i] % chars.length];
  return out;
}

function apiErrorMessage(err: unknown, fallback: string) {
  if (err && typeof err === 'object' && 'data' in err) {
    const message = (err as { data?: { message?: string } }).data?.message;
    if (message) return message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export default function ContactForm({ onClose, onSave, initial }: ContactFormProps) {
  const { data: salutations = [] } = useGetSalutationsQuery();
  const { data: genders = [] } = useGetGendersQuery();
  const { data: languages = [] } = useGetLanguagesQuery();
  const { data: countries = [] } = useGetCountriesQuery();

  const [form, setForm] = useState<ContactFormState>(emptyForm);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const isEdit = Boolean(initial && 'id' in initial && initial.id);

  useEffect(() => {
    if (!initial) {
      setForm(emptyForm());
      return;
    }
    const mobile = String(initial.mobile || initial.phone || '');
    const country = String(initial.country || '');
    const dial =
      String(initial.mobile_country_code || '') ||
      countries.find((c) => c.name === country)?.dial_code ||
      '';
    setForm({
      title: String(initial.title || ''),
      salutation: String(initial.salutation || ''),
      name: String(initial.name || ''),
      email: String(initial.email || ''),
      password: '',
      country,
      mobile,
      mobile_country_code: dial,
      address: String(initial.address || ''),
      gender: String(initial.gender || 'Male'),
      language: String(initial.language || 'English'),
      login_allowed: Boolean(initial.login_allowed),
      avatar_url: String(initial.avatar_url || ''),
    });
  }, [initial, countries]);

  useEffect(() => {
    if (isEdit || !countries.length) return;
    setForm((f) => {
      if (f.country && f.mobile_country_code) return f;
      const country = f.country || countries[0]?.name || '';
      const dial = countries.find((c) => c.name === country)?.dial_code || f.mobile_country_code || '';
      return { ...f, country, mobile_country_code: dial };
    });
  }, [countries, isEdit]);

  const set =
    (key: keyof ContactFormState) =>
    (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const value = e.target.value;
      setForm((f) => {
        if (key === 'country') {
          const dial = countries.find((c) => c.name === value)?.dial_code || '';
          return { ...f, country: value, mobile_country_code: dial };
        }
        return { ...f, [key]: value };
      });
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    };

  const onPickFile = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Please choose an image file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Image must be under 5MB.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file, 320);
      setFormError('');
      setForm((f) => ({ ...f, avatar_url: dataUrl }));
    } catch {
      setFormError('Failed to process image. Try a smaller file.');
    }
  };

  const validate = () => {
    const next: Partial<Record<string, string>> = {};
    if (!form.name.trim()) next.name = 'Contact name is required';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Enter a valid email';
    }
    if (form.password && form.password.length < 8) {
      next.password = 'Must have at least 8 characters';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    setFormError('');
    if (!validate()) return;
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        title: form.title.trim() || null,
        salutation: form.salutation || null,
        name: form.name.trim(),
        email: form.email.trim() || null,
        country: form.country || null,
        mobile: form.mobile.trim() || null,
        phone: form.mobile.trim() || null,
        mobile_country_code: form.mobile_country_code || null,
        address: form.address.trim() || null,
        gender: form.gender || null,
        language: form.language || null,
        login_allowed: form.login_allowed,
        avatar_url: form.avatar_url || null,
      };
      if (form.password.trim()) body.password = form.password.trim();
      await onSave(body);
      onClose();
    } catch (err: unknown) {
      setFormError(apiErrorMessage(err, 'Could not save contact.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="form-card"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      noValidate
    >
      <div className="form-section-title">Account Details</div>
      <div className="form-body">
        {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

        <div className="form-grid form-grid-4">
          <div className="form-group">
            <label className="form-label">Title</label>
            <input
              className="form-control"
              placeholder="e.g. Manager"
              value={form.title}
              onChange={set('title')}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Salutation</label>
            <select className="form-control" value={form.salutation} onChange={set('salutation')}>
              <option value="">--</option>
              {salutations.map((s) => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Contact Name<span className="req">*</span></label>
            <input
              className={`form-control ${errors.name ? 'is-invalid' : ''}`}
              placeholder="e.g. John Doe"
              value={form.name}
              onChange={set('name')}
            />
            <FieldError message={errors.name} />
          </div>

          <div className="form-group">
            <label className="form-label">Profile Picture</label>
            <label className="file-drop">
              {form.avatar_url ? (
                <img src={form.avatar_url} alt="Profile" className="file-drop-preview" />
              ) : (
                <span className="file-drop-placeholder">Choose a file</span>
              )}
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => void onPickFile(e.target.files?.[0])}
              />
            </label>
          </div>

          <div className="form-group">
            <label className="form-label">Email</label>
            <input
              type="email"
              className={`form-control ${errors.email ? 'is-invalid' : ''}`}
              placeholder="e.g. johndoe@example.com"
              value={form.email}
              onChange={set('email')}
            />
            <FieldError message={errors.email} />
          </div>

          <div className="form-group">
            <label className="form-label">Password</label>
            <div className="input-with-btn">
              <input
                type={showPassword ? 'text' : 'password'}
                className={`form-control ${errors.password ? 'is-invalid' : ''}`}
                value={form.password}
                onChange={set('password')}
                autoComplete="new-password"
                placeholder={isEdit ? 'Leave blank to keep' : ''}
              />
              <button type="button" className="btn btn-attached" onClick={() => setShowPassword((v) => !v)} title={showPassword ? 'Hide' : 'Show'}>
                <IconEye size={15} />
              </button>
              <button
                type="button"
                className="btn btn-attached"
                onClick={() => {
                  setForm((f) => ({ ...f, password: generatePassword() }));
                  setShowPassword(true);
                  setErrors((prev) => ({ ...prev, password: undefined }));
                }}
                title="Generate password"
              >
                Gen
              </button>
            </div>
            <span className="form-hint">Must have at least 8 characters</span>
            <FieldError message={errors.password} />
          </div>

          <div className="form-group">
            <label className="form-label">Country</label>
            <select className="form-control" value={form.country} onChange={set('country')}>
              {countries.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Mobile</label>
            <div className="input-prefix">
              <span className="prefix">{form.mobile_country_code || countries[0]?.dial_code || ''}</span>
              <input
                className="form-control"
                placeholder="e.g. 1234567890"
                value={form.mobile}
                onChange={set('mobile')}
              />
            </div>
          </div>

          <div className="form-group" style={{ gridColumn: 'span 2' }}>
            <label className="form-label">Company Address</label>
            <textarea
              className="form-control"
              rows={3}
              placeholder="e.g. 132, My Street, Kingston, New York 12401"
              value={form.address}
              onChange={set('address')}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Gender</label>
            <select className="form-control" value={form.gender} onChange={set('gender')}>
              {genders.map((g) => (
                <option key={g.id} value={g.name}>{g.name}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Change Language</label>
            <select className="form-control" value={form.language} onChange={set('language')}>
              {languages.map((l) => (
                <option key={l.id} value={l.name}>{l.name}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Login Allowed?</label>
            <div className="radio-row">
              <label className="form-radio">
                <input
                  type="radio"
                  checked={form.login_allowed}
                  onChange={() => setForm((f) => ({ ...f, login_allowed: true }))}
                />
                Yes
              </label>
              <label className="form-radio">
                <input
                  type="radio"
                  checked={!form.login_allowed}
                  onChange={() => setForm((f) => ({ ...f, login_allowed: false }))}
                />
                No
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="form-footer">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          <IconCheck size={16} /> Save
        </button>
        <button type="button" className="btn btn-ghost link-cancel" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
