import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import {
  useGetClientQuery,
  useCreateClientMutation,
  useUpdateClientMutation,
  useGetUsersQuery,
  useGetClientCategoriesQuery,
  useCreateClientCategoryMutation,
  useGetClientSubCategoriesQuery,
  useCreateClientSubCategoryMutation,
  useGetSalutationsQuery,
  useGetGendersQuery,
  useGetLanguagesQuery,
  useGetCountriesQuery,
} from '../../shared/api/api';
import { Avatar } from '../../shared/components/common';
import { IconCheck, IconPlus } from '../../shared/components/Icons';
import { selectCurrentUser } from '../auth/authSlice';

interface ClientFormState {
  salutation: string;
  name: string;
  email: string;
  password: string;
  country: string;
  mobile: string;
  mobile_country_code: string;
  gender: string;
  language: string;
  category: string;
  sub_category: string;
  login_allowed: boolean;
  email_notifications: boolean;
  company_name: string;
  website: string;
  tax_name: string;
  gst_number: string;
  office_phone: string;
  city: string;
  state: string;
  postal_code: string;
  address: string;
  shipping_address: string;
  note: string;
  status: string;
  avatar_url: string;
  company_logo_url: string;
  added_by: string | number;
}

type FieldErrors = Partial<Record<string, string>>;

const emptyForm = (addedBy: string | number = ''): ClientFormState => ({
  salutation: '',
  name: '',
  email: '',
  password: '',
  country: '',
  mobile: '',
  mobile_country_code: '',
  gender: 'Male',
  language: 'English',
  category: '',
  sub_category: '',
  login_allowed: false,
  email_notifications: true,
  company_name: '',
  website: '',
  tax_name: '',
  gst_number: '',
  office_phone: '',
  city: '',
  state: '',
  postal_code: '',
  address: '',
  shipping_address: '',
  note: '',
  status: 'active',
  avatar_url: '',
  company_logo_url: '',
  added_by: addedBy,
});

interface ClientFormProps {
  id?: number;
  onClose?: () => void;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="field-error">{message}</span>;
}

function readFileAsDataUrl(file: File, maxSize = 512): Promise<string> {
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

export default function ClientForm({ id, onClose }: ClientFormProps) {
  const isEdit = Boolean(id);
  const currentUser = useSelector(selectCurrentUser);

  const { data: users = [] } = useGetUsersQuery();
  const { data: categories = [] } = useGetClientCategoriesQuery();
  const { data: salutations = [] } = useGetSalutationsQuery();
  const { data: genders = [] } = useGetGendersQuery();
  const { data: languages = [] } = useGetLanguagesQuery();
  const { data: countries = [] } = useGetCountriesQuery();
  const { data: existing } = useGetClientQuery(id as number, { skip: !isEdit });

  const [form, setForm] = useState<ClientFormState>(() => emptyForm(currentUser?.id || ''));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const [newSubCategory, setNewSubCategory] = useState<string | null>(null);
  const noteRef = useRef<HTMLDivElement>(null);

  const { data: subCategories = [] } = useGetClientSubCategoriesQuery(
    { category: form.category },
    { skip: !form.category }
  );

  const [createClient, { isLoading: creating }] = useCreateClientMutation();
  const [updateClient, { isLoading: updating }] = useUpdateClientMutation();
  const [createCategory] = useCreateClientCategoryMutation();
  const [createSubCategory] = useCreateClientSubCategoryMutation();
  const saving = creating || updating;

  useEffect(() => {
    if (!isEdit && currentUser?.id && !form.added_by) {
      setForm((f) => ({ ...f, added_by: currentUser.id }));
    }
  }, [currentUser, isEdit, form.added_by]);

  useEffect(() => {
    if (isEdit || !countries.length) return;
    setForm((f) => {
      if (f.mobile_country_code || !f.country) return f;
      const dial = countries.find((c) => c.name === f.country)?.dial_code || '';
      return dial ? { ...f, mobile_country_code: dial } : f;
    });
  }, [countries, isEdit]);

  useEffect(() => {
    if (!existing) return;
    const countryName = existing.country || '';
    const dialFromCountry = countries.find((c) => c.name === countryName)?.dial_code
      || existing.mobile_country_code
      || '';
    setForm({
      salutation: existing.salutation || '',
      name: existing.name || '',
      email: existing.email || '',
      password: '',
      country: countryName,
      mobile: existing.mobile || '',
      mobile_country_code: existing.mobile_country_code || dialFromCountry,
      gender: existing.gender || 'Male',
      language: existing.language || 'English',
      category: existing.category || '',
      sub_category: existing.sub_category || '',
      login_allowed: Boolean(existing.login_allowed),
      email_notifications: existing.email_notifications !== false,
      company_name: existing.company_name || '',
      website: existing.website || '',
      tax_name: existing.tax_name || '',
      gst_number: existing.gst_number || '',
      office_phone: existing.office_phone || '',
      city: existing.city || '',
      state: existing.state || '',
      postal_code: existing.postal_code || '',
      address: existing.address || '',
      shipping_address: existing.shipping_address || '',
      note: existing.note || '',
      status: existing.status || 'active',
      avatar_url: existing.avatar_url || '',
      company_logo_url: existing.company_logo_url || '',
      added_by: existing.added_by || currentUser?.id || '',
    });
    if (noteRef.current) noteRef.current.innerHTML = existing.note || '';
  }, [existing, currentUser?.id, countries]);

  const set = (k: keyof ClientFormState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const value = e.target.value;
      setForm((f) => {
        if (k === 'country') {
          const dial = countries.find((c) => c.name === value)?.dial_code || '';
          return {
            ...f,
            country: value,
            mobile_country_code: dial,
          };
        }
        if (k === 'category') {
          return { ...f, category: value, sub_category: '' };
        }
        return { ...f, [k]: value };
      });
    };

  const validate = () => {
    const next: FieldErrors = {};
    if (!form.name.trim()) next.name = 'Client name is required';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      next.email = 'Enter a valid email';
    }
    if (form.password && form.password.length < 8) {
      next.password = 'Must have at least 8 characters';
    }
    if (form.website && form.website.trim()) {
      try {
        // eslint-disable-next-line no-new
        new URL(form.website.startsWith('http') ? form.website : `https://${form.website}`);
      } catch {
        next.website = 'Enter a valid website URL';
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const payload = () => ({
    salutation: form.salutation || undefined,
    name: form.name.trim(),
    email: form.email || undefined,
    password: form.password || undefined,
    country: form.country || undefined,
    mobile: form.mobile || undefined,
    mobile_country_code: form.mobile_country_code || undefined,
    gender: form.gender || undefined,
    language: form.language || undefined,
    category: form.category || undefined,
    sub_category: form.sub_category || undefined,
    login_allowed: form.login_allowed,
    email_notifications: form.email_notifications,
    company_name: form.company_name || undefined,
    website: form.website || undefined,
    tax_name: form.tax_name || undefined,
    gst_number: form.gst_number || undefined,
    office_phone: form.office_phone || undefined,
    city: form.city || undefined,
    state: form.state || undefined,
    postal_code: form.postal_code || undefined,
    address: form.address || undefined,
    shipping_address: form.shipping_address || undefined,
    note: noteRef.current?.innerHTML || form.note || undefined,
    status: form.status || 'active',
    avatar_url: form.avatar_url || null,
    company_logo_url: form.company_logo_url || null,
    added_by: form.added_by || null,
  });

  const save = async (addMore: boolean) => {
    if (!validate()) return;
    setFormError('');
    try {
      if (isEdit) {
        await updateClient({ id: id as number, ...payload() }).unwrap();
        onClose?.();
        return;
      }
      await createClient(payload()).unwrap();
      if (addMore) {
        setForm(emptyForm(currentUser?.id || ''));
        if (noteRef.current) noteRef.current.innerHTML = '';
        setErrors({});
        return;
      }
      onClose?.();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save client.')
          : 'Could not save client.';
      setFormError(message);
    }
  };

  const onPickFile = async (field: 'avatar_url' | 'company_logo_url', file?: File | null) => {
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
      const dataUrl = await readFileAsDataUrl(file, field === 'company_logo_url' ? 640 : 320);
      setFormError('');
      setForm((f) => ({ ...f, [field]: dataUrl }));
    } catch {
      setFormError('Failed to process image. Try a smaller file.');
    }
  };

  const saveNewCategory = async () => {
    const name = (newCategory || '').trim();
    if (!name) return setNewCategory(null);
    const created = await createCategory({ name }).unwrap();
    setForm((f) => ({ ...f, category: created.name, sub_category: '' }));
    setNewCategory(null);
  };

  const saveNewSubCategory = async () => {
    const name = (newSubCategory || '').trim();
    if (!name || !form.category) return setNewSubCategory(null);
    const created = await createSubCategory({ name, category: form.category }).unwrap();
    setForm((f) => ({ ...f, sub_category: created.name }));
    setNewSubCategory(null);
  };

  const runNoteCmd = (command: string) => {
    noteRef.current?.focus();
    document.execCommand(command, false);
    setForm((f) => ({ ...f, note: noteRef.current?.innerHTML || '' }));
  };

  const addedByUser = users.find((u) => String(u.id) === String(form.added_by));

  return (
    <form
      className="form-card"
      onSubmit={(e) => {
        e.preventDefault();
        void save(false);
      }}
      noValidate
    >
      <div className="form-section-title">Account Details</div>
      <div className="form-body">
        {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

        <div className="form-grid form-grid-4">
          <div className="form-group">
            <label className="form-label">Salutation</label>
            <select className="form-control" value={form.salutation} onChange={set('salutation')}>
              <option value="">--</option>
              {salutations.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Client Name<span className="req">*</span></label>
            <input
              className={`form-control ${errors.name ? 'is-invalid' : ''}`}
              placeholder="e.g. John Doe"
              value={form.name}
              onChange={set('name')}
            />
            <FieldError message={errors.name} />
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
                onChange={(e) => void onPickFile('avatar_url', e.target.files?.[0])}
              />
            </label>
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
              />
              <button type="button" className="btn btn-attached" onClick={() => setShowPassword((v) => !v)}>
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            <span className="form-hint">Must have at least 8 characters</span>
            <FieldError message={errors.password} />
          </div>

          <div className="form-group">
            <label className="form-label">Country</label>
            <select className="form-control" value={form.country} onChange={set('country')}>
              {countries.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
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

          <div className="form-group">
            <label className="form-label">Gender</label>
            <select className="form-control" value={form.gender} onChange={set('gender')}>
              {genders.map((g) => <option key={g.id} value={g.name}>{g.name}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Change Language</label>
            <select className="form-control" value={form.language} onChange={set('language')}>
              {languages.map((l) => <option key={l.id} value={l.name}>{l.name}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Client Category</label>
            {newCategory === null ? (
              <div className="input-with-btn">
                <select className="form-control" value={form.category} onChange={set('category')}>
                  <option value="">--</option>
                  {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                </select>
                <button type="button" className="btn btn-attached" onClick={() => setNewCategory('')}>Add</button>
              </div>
            ) : (
              <div className="input-with-btn">
                <input
                  className="form-control"
                  autoFocus
                  placeholder="New category"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') { e.preventDefault(); void saveNewCategory(); }
                    if (e.key === 'Escape') { e.preventDefault(); setNewCategory(null); }
                  }}
                />
                <button type="button" className="btn btn-attached" onClick={() => void saveNewCategory()}>
                  <IconPlus size={14} /> Save
                </button>
              </div>
            )}
          </div>

          <div className="form-group">
            <label className="form-label">Client Sub Category</label>
            {newSubCategory === null ? (
              <div className="input-with-btn">
                <select
                  className="form-control"
                  value={form.sub_category}
                  onChange={set('sub_category')}
                  disabled={!form.category}
                >
                  <option value="">--</option>
                  {subCategories.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
                </select>
                <button
                  type="button"
                  className="btn btn-attached"
                  disabled={!form.category}
                  onClick={() => setNewSubCategory('')}
                >
                  Add
                </button>
              </div>
            ) : (
              <div className="input-with-btn">
                <input
                  className="form-control"
                  autoFocus
                  placeholder="New sub category"
                  value={newSubCategory}
                  onChange={(e) => setNewSubCategory(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') { e.preventDefault(); void saveNewSubCategory(); }
                    if (e.key === 'Escape') { e.preventDefault(); setNewSubCategory(null); }
                  }}
                />
                <button type="button" className="btn btn-attached" onClick={() => void saveNewSubCategory()}>
                  <IconPlus size={14} /> Save
                </button>
              </div>
            )}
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

          <div className="form-group">
            <label className="form-label">Receive email notifications?</label>
            <div className="radio-row">
              <label className="form-radio">
                <input
                  type="radio"
                  checked={form.email_notifications}
                  onChange={() => setForm((f) => ({ ...f, email_notifications: true }))}
                />
                Yes
              </label>
              <label className="form-radio">
                <input
                  type="radio"
                  checked={!form.email_notifications}
                  onChange={() => setForm((f) => ({ ...f, email_notifications: false }))}
                />
                No
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="form-section-title">Company Details</div>
      <div className="form-body">
        <div className="form-grid form-grid-4">
          <div className="form-group">
            <label className="form-label">Company Name</label>
            <input
              className="form-control"
              placeholder="e.g. Acme Corporation"
              value={form.company_name}
              onChange={set('company_name')}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Official Website</label>
            <input
              className={`form-control ${errors.website ? 'is-invalid' : ''}`}
              placeholder="e.g. https://www.example.com"
              value={form.website}
              onChange={set('website')}
            />
            <FieldError message={errors.website} />
          </div>
          <div className="form-group">
            <label className="form-label">Tax Name</label>
            <input className="form-control" placeholder="e.g. GST/VAT" value={form.tax_name} onChange={set('tax_name')} />
          </div>
          <div className="form-group">
            <label className="form-label">GST/VAT Number</label>
            <input
              className="form-control"
              placeholder="e.g. 18AABCU960XXXXX"
              value={form.gst_number}
              onChange={set('gst_number')}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Office Phone Number</label>
            <input
              className="form-control"
              placeholder="e.g. +19876543"
              value={form.office_phone}
              onChange={set('office_phone')}
            />
          </div>
          <div className="form-group">
            <label className="form-label">City</label>
            <input className="form-control" placeholder="e.g. New York, Jaipur, Dubai" value={form.city} onChange={set('city')} />
          </div>
          <div className="form-group">
            <label className="form-label">State</label>
            <input
              className="form-control"
              placeholder="e.g. California, Rajasthan, Dubai"
              value={form.state}
              onChange={set('state')}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Postal code</label>
            <input className="form-control" placeholder="e.g. 90250" value={form.postal_code} onChange={set('postal_code')} />
          </div>

          <div className="form-group">
            <label className="form-label">Added By</label>
            <select className="form-control" value={form.added_by} onChange={set('added_by')}>
              <option value="">--</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
            {addedByUser && (
              <div className="profile-user" style={{ marginTop: 8 }}>
                <Avatar name={addedByUser.name} url={addedByUser.avatar_url} sm />
                <div>
                  <div className="profile-user-name">
                    {addedByUser.name}
                    {String(addedByUser.id) === String(currentUser?.id) && (
                      <span className="user-chip-badge">It's you</span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="form-group full-2">
            <label className="form-label">Company Address</label>
            <textarea
              className="form-control"
              rows={3}
              placeholder="e.g. 132, My Street, Kingston, New York 12401"
              value={form.address}
              onChange={set('address')}
            />
          </div>
          <div className="form-group full-2">
            <label className="form-label">Shipping Address</label>
            <textarea
              className="form-control"
              rows={3}
              placeholder="e.g. 132, My Street, Kingston, New York 12401"
              value={form.shipping_address}
              onChange={set('shipping_address')}
            />
          </div>

          <div className="form-group full">
            <label className="form-label">Note</label>
            <div className="rich-editor">
              <div className="rich-toolbar">
                <button type="button" onClick={() => runNoteCmd('bold')}><b>B</b></button>
                <button type="button" onClick={() => runNoteCmd('italic')}><i>I</i></button>
                <button type="button" onClick={() => runNoteCmd('underline')}><u>U</u></button>
                <span className="rich-toolbar-sep" />
                <button type="button" onClick={() => runNoteCmd('insertUnorderedList')}>• List</button>
                <button type="button" onClick={() => runNoteCmd('insertOrderedList')}>1. List</button>
              </div>
              <div
                ref={noteRef}
                className="rich-editor-body"
                contentEditable
                role="textbox"
                aria-multiline="true"
                data-placeholder="Write a note…"
                onInput={() => setForm((f) => ({ ...f, note: noteRef.current?.innerHTML || '' }))}
                suppressContentEditableWarning
              />
            </div>
          </div>

          <div className="form-group full">
            <label className="form-label">Company Logo</label>
            <label className="file-drop file-drop-wide">
              {form.company_logo_url ? (
                <img src={form.company_logo_url} alt="Company logo" className="file-drop-preview lg" />
              ) : (
                <span className="file-drop-placeholder">Choose a file</span>
              )}
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => void onPickFile('company_logo_url', e.target.files?.[0])}
              />
            </label>
          </div>
        </div>
      </div>

      <div className="form-footer">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          <IconCheck size={16} /> Save
        </button>
        {!isEdit && (
          <button type="button" className="btn btn-dark" disabled={saving} onClick={() => void save(true)}>
            <IconPlus size={14} /> Save & Add More
          </button>
        )}
        <button type="button" className="btn btn-ghost link-cancel" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}
