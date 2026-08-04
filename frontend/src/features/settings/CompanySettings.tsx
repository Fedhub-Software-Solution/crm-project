import { useEffect, useState, type FormEvent } from 'react';
import {
  useGetCompanySettingsQuery,
  useUpdateCompanySettingsMutation,
} from '../../shared/api/api';
import { IconCheck } from '../../shared/components/Icons';

export default function CompanySettings() {
  const { data, isLoading } = useGetCompanySettingsQuery();
  const [updateSettings, { isLoading: saving }] = useUpdateCompanySettingsMutation();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!data) return;
    setName(data.company_name || '');
    setEmail(data.company_email || '');
    setPhone(data.company_phone || '');
    setWebsite(data.company_website || '');
  }, [data]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'Required';
    if (!email.trim()) next.email = 'Required';
    if (!phone.trim()) next.phone = 'Required';
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length) return;

    try {
      await updateSettings({
        company_name: name.trim(),
        company_email: email.trim(),
        company_phone: phone.trim(),
        company_website: website.trim() || null,
      }).unwrap();
      setToast('Company settings saved.');
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save settings.')
          : 'Could not save settings.';
      setFormError(message);
    }
  };

  if (isLoading && !data) {
    return <div className="fr-loading">Loading company settings…</div>;
  }

  return (
    <form className="form-card proposal-form" onSubmit={(e) => void onSubmit(e)} noValidate>
      <div className="form-section-title">Company Settings</div>
      <div className="form-body">
        {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

        <div className="proposal-form-grid proposal-form-grid-2">
          <div className="form-group">
            <label className="form-label">Company Name<span className="req">*</span></label>
            <input
              className={`form-control ${errors.name ? 'is-invalid' : ''}`}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            {errors.name && <div className="field-error">{errors.name}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Company Email<span className="req">*</span></label>
            <input
              type="email"
              className={`form-control ${errors.email ? 'is-invalid' : ''}`}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {errors.email && <div className="field-error">{errors.email}</div>}
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-2">
          <div className="form-group">
            <label className="form-label">Company Phone<span className="req">*</span></label>
            <input
              className={`form-control ${errors.phone ? 'is-invalid' : ''}`}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            {errors.phone && <div className="field-error">{errors.phone}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Company Website</label>
            <input
              className="form-control"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://"
            />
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
