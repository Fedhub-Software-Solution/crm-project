import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  useCreateBankAccountMutation,
  useGetBankAccountQuery,
  useUpdateBankAccountMutation,
  useGetCurrenciesQuery,
} from '../../shared/api/api';
import { IconCheck } from '../../shared/components/Icons';

interface BankAccountFormProps {
  id?: number;
  onClose: () => void;
  onSaved?: () => void;
}

async function readFileAsDataUrl(file: File) {
  if (file.size > 5 * 1024 * 1024) throw new Error('File must be under 5MB');
  return new Promise<{ url: string; name: string }>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ url: String(reader.result), name: file.name });
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export default function BankAccountForm({ id, onClose, onSaved }: BankAccountFormProps) {
  const isEdit = Boolean(id);
  const { data: existing } = useGetBankAccountQuery(id as number, { skip: !id });
  const { data: currencies = [] } = useGetCurrenciesQuery();
  const [createAccount, { isLoading: creating }] = useCreateBankAccountMutation();
  const [updateAccount, { isLoading: updating }] = useUpdateBankAccountMutation();
  const saving = creating || updating;

  const [type, setType] = useState<'bank' | 'cash'>('bank');
  const [sortCode, setSortCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [holderName, setHolderName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountType, setAccountType] = useState('Saving');
  const [currency, setCurrency] = useState('USD');
  const [contactNumber, setContactNumber] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [status, setStatus] = useState('Active');
  const [logoName, setLogoName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!existing) return;
    setType(existing.type === 'cash' ? 'cash' : 'bank');
    setSortCode(existing.sort_code || '');
    setBankName(existing.bank_name || '');
    setHolderName(existing.account_holder_name || '');
    setAccountNumber(existing.account_number || '');
    setAccountType(existing.account_type || 'Saving');
    setCurrency(existing.currency || 'USD');
    setContactNumber(existing.contact_number || '');
    setOpeningBalance(String(existing.opening_balance ?? ''));
    setStatus(existing.status || 'Active');
    setLogoName(existing.logo_name || '');
    setLogoUrl(existing.logo_url || '');
  }, [existing]);

  const onLogo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const payload = await readFileAsDataUrl(file);
      setLogoName(payload.name);
      setLogoUrl(payload.url);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!bankName.trim()) nextErrors.bankName = type === 'cash' ? 'Account name is required' : 'Bank name is required';
    if (!holderName.trim()) nextErrors.holderName = 'Account holder name is required';
    if (!contactNumber.trim()) nextErrors.contactNumber = 'Contact number is required';
    if (!currency) nextErrors.currency = 'Currency is required';
    if (!status) nextErrors.status = 'Status is required';
    if (!isEdit && (!openingBalance || Number(openingBalance) < 0)) {
      nextErrors.openingBalance = 'Opening balance is required';
    }
    if (type === 'bank' && !accountNumber.trim()) nextErrors.accountNumber = 'Account number is required';
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length) return;

    const body = {
      type,
      bank_name: bankName.trim(),
      sort_code: type === 'bank' ? sortCode : '',
      account_holder_name: holderName.trim(),
      account_number: type === 'bank' ? accountNumber.trim() : '',
      account_type: type === 'bank' ? accountType : '',
      currency,
      contact_number: contactNumber.trim(),
      opening_balance: isEdit ? existing?.opening_balance : openingBalance,
      status,
      logo_name: type === 'bank' ? (logoName || null) : null,
      logo_url: type === 'bank' ? (logoUrl || null) : null,
    };

    try {
      if (isEdit && id) {
        await updateAccount({ id, ...body }).unwrap();
      } else {
        await createAccount(body).unwrap();
      }
      onSaved?.();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save bank account.')
          : 'Could not save bank account.';
      setFormError(message);
    }
  };

  return (
    <form className="form-card proposal-form" onSubmit={(e) => void onSubmit(e)} noValidate>
      <div className="form-section-title">{isEdit ? 'Edit Bank Account' : 'Add Bank Account'}</div>
      <div className="form-body">
        {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

        <div className="form-group">
          <label className="form-label">Type</label>
          <div className="bank-type-toggle">
            <label className="radio-inline">
              <input
                type="radio"
                name="ba-type"
                checked={type === 'bank'}
                onChange={() => setType('bank')}
              />
              Bank
            </label>
            <label className="radio-inline">
              <input
                type="radio"
                name="ba-type"
                checked={type === 'cash'}
                onChange={() => setType('cash')}
              />
              Cash
            </label>
          </div>
        </div>

        {type === 'bank' ? (
          <>
            <div className="proposal-form-grid proposal-form-grid-3">
              <div className="form-group">
                <label className="form-label">Sort Code</label>
                <input
                  className="form-control"
                  placeholder="Enter sort code"
                  value={sortCode}
                  onChange={(e) => setSortCode(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Bank Name<span className="req">*</span></label>
                <input
                  className={`form-control ${errors.bankName ? 'is-invalid' : ''}`}
                  placeholder="e.g. Federal Bank"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                />
                {errors.bankName && <div className="field-error">{errors.bankName}</div>}
              </div>
              <div className="form-group">
                <label className="form-label">Account Holder Name<span className="req">*</span></label>
                <input
                  className={`form-control ${errors.holderName ? 'is-invalid' : ''}`}
                  placeholder="e.g. John Doe"
                  value={holderName}
                  onChange={(e) => setHolderName(e.target.value)}
                />
                {errors.holderName && <div className="field-error">{errors.holderName}</div>}
              </div>
            </div>

            <div className="proposal-form-grid proposal-form-grid-3">
              <div className="form-group">
                <label className="form-label">Account Number<span className="req">*</span></label>
                <input
                  className={`form-control ${errors.accountNumber ? 'is-invalid' : ''}`}
                  placeholder="e.g. 123456789"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                />
                {errors.accountNumber && <div className="field-error">{errors.accountNumber}</div>}
              </div>
              <div className="form-group">
                <label className="form-label">Account Type</label>
                <select className="form-control" value={accountType} onChange={(e) => setAccountType(e.target.value)}>
                  <option value="Saving">Saving</option>
                  <option value="Current">Current</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Currency<span className="req">*</span></label>
                <select
                  className={`form-control ${errors.currency ? 'is-invalid' : ''}`}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                >
                  {currencies.map((c) => (
                    <option key={c.id} value={c.code}>{c.code} ({c.symbol})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="proposal-form-grid proposal-form-grid-3">
              <div className="form-group">
                <label className="form-label">Contact Number<span className="req">*</span></label>
                <input
                  className={`form-control ${errors.contactNumber ? 'is-invalid' : ''}`}
                  placeholder="e.g. 1234567890"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                />
                {errors.contactNumber && <div className="field-error">{errors.contactNumber}</div>}
              </div>
              {!isEdit && (
                <div className="form-group">
                  <label className="form-label">Opening Balance<span className="req">*</span></label>
                  <input
                    className={`form-control ${errors.openingBalance ? 'is-invalid' : ''}`}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="e.g. 10000"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                  />
                  {errors.openingBalance && <div className="field-error">{errors.openingBalance}</div>}
                </div>
              )}
              <div className="form-group">
                <label className="form-label">Status<span className="req">*</span></label>
                <select
                  className={`form-control ${errors.status ? 'is-invalid' : ''}`}
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="">--</option>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
                {errors.status && <div className="field-error">{errors.status}</div>}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Bank Logo</label>
              <label className="file-dropzone">
                <input type="file" accept="image/*" hidden onChange={(e) => void onLogo(e)} />
                {logoName || 'Choose a file'}
              </label>
            </div>
          </>
        ) : (
          <>
            <div className="proposal-form-grid proposal-form-grid-3">
              <div className="form-group">
                <label className="form-label">Account Name<span className="req">*</span></label>
                <input
                  className={`form-control ${errors.bankName ? 'is-invalid' : ''}`}
                  placeholder="e.g. Petty Cash"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                />
                {errors.bankName && <div className="field-error">{errors.bankName}</div>}
              </div>
              <div className="form-group">
                <label className="form-label">Account Holder Name<span className="req">*</span></label>
                <input
                  className={`form-control ${errors.holderName ? 'is-invalid' : ''}`}
                  placeholder="e.g. John Doe"
                  value={holderName}
                  onChange={(e) => setHolderName(e.target.value)}
                />
                {errors.holderName && <div className="field-error">{errors.holderName}</div>}
              </div>
              <div className="form-group">
                <label className="form-label">Currency<span className="req">*</span></label>
                <select className="form-control" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  {currencies.map((c) => (
                    <option key={c.id} value={c.code}>{c.code} ({c.symbol})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="proposal-form-grid proposal-form-grid-3">
              <div className="form-group">
                <label className="form-label">Contact Number<span className="req">*</span></label>
                <input
                  className={`form-control ${errors.contactNumber ? 'is-invalid' : ''}`}
                  placeholder="e.g. 1234567890"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                />
                {errors.contactNumber && <div className="field-error">{errors.contactNumber}</div>}
              </div>
              {!isEdit && (
                <div className="form-group">
                  <label className="form-label">Opening Balance<span className="req">*</span></label>
                  <input
                    className={`form-control ${errors.openingBalance ? 'is-invalid' : ''}`}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="e.g. 10000"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                  />
                  {errors.openingBalance && <div className="field-error">{errors.openingBalance}</div>}
                </div>
              )}
              <div className="form-group">
                <label className="form-label">Status<span className="req">*</span></label>
                <select className="form-control" value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">--</option>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="form-footer">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          <IconCheck size={16} /> {saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" className="link-cancel" onClick={onClose} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}
