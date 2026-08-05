import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  useCreateCreditNoteMutation,
  useGetCreditNoteQuery,
  useUpdateCreditNoteMutation,
  useGetNextCreditNoteNumberQuery,
  useGetClientsQuery,
  useGetInvoicesQuery,
  useGetCreditNoteReasonsQuery,
  useGetCurrenciesQuery,
} from '../../shared/api/api';
import { IconCheck } from '../../shared/components/Icons';

interface CreditNoteFormProps {
  id?: number;
  /** Pre-select client when creating (e.g. from View Client). */
  defaultClientId?: number;
  /** Lock client field (no change). */
  lockClient?: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export default function CreditNoteForm({ id, defaultClientId, lockClient = false, onClose, onSaved }: CreditNoteFormProps) {
  const isEdit = Boolean(id);
  const { data: existing } = useGetCreditNoteQuery(id as number, { skip: !id });
  const { data: nextNumber } = useGetNextCreditNoteNumberQuery(undefined, { skip: isEdit });
  const { data: clients = [] } = useGetClientsQuery({});
  const { data: invoices = [] } = useGetInvoicesQuery({});
  const { data: reasons = [] } = useGetCreditNoteReasonsQuery();
  const { data: currencies = [] } = useGetCurrenciesQuery();
  const [createNote, { isLoading: creating }] = useCreateCreditNoteMutation();
  const [updateNote, { isLoading: updating }] = useUpdateCreditNoteMutation();
  const saving = creating || updating;

  const [suffix, setSuffix] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [clientId, setClientId] = useState(defaultClientId ? String(defaultClientId) : '');
  const [name, setName] = useState('');
  const [total, setTotal] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [noteDate, setNoteDate] = useState(todayStr());
  const [status, setStatus] = useState('Open');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  const effectiveClientId = clientId || (defaultClientId ? String(defaultClientId) : '');

  const filteredInvoices = useMemo(() => {
    if (!effectiveClientId) return invoices;
    return invoices.filter((inv) => !inv.client_id || String(inv.client_id) === effectiveClientId);
  }, [invoices, effectiveClientId]);

  useEffect(() => {
    if (isEdit || !nextNumber) return;
    setSuffix(nextNumber.suffix);
  }, [isEdit, nextNumber]);

  useEffect(() => {
    if (isEdit || !defaultClientId || !clients.length) return;
    const idStr = String(defaultClientId);
    setClientId((prev) => prev || idStr);
  }, [isEdit, defaultClientId, clients]);

  useEffect(() => {
    if (!existing) return;
    setSuffix(String(existing.credit_note_no || '').replace(/^CN#/i, ''));
    setInvoiceId(existing.invoice_id ? String(existing.invoice_id) : '');
    setClientId(existing.client_id ? String(existing.client_id) : '');
    setName(existing.name || '');
    setTotal(String(existing.total ?? ''));
    setCurrency(existing.currency || 'USD');
    setNoteDate(existing.credit_note_date ? String(existing.credit_note_date).slice(0, 10) : todayStr());
    setStatus(existing.status || 'Open');
    setReason(existing.reason || '');
    setNote(existing.note || '');
  }, [existing]);

  const onInvoiceChange = (value: string) => {
    setInvoiceId(value);
    const inv = invoices.find((i) => String(i.id) === value);
    if (!inv) return;
    if (inv.client_id) setClientId(String(inv.client_id));
    if (inv.currency) setCurrency(inv.currency);
    setName((prev) => prev || `Credit for ${inv.invoice_no}`);
    const unpaid = Number(inv.unpaid ?? Number(inv.amount) - Number(inv.paid || 0));
    if (!total || Number(total) === 0) setTotal(String(Math.max(0, unpaid) || inv.amount));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!suffix.trim()) nextErrors.suffix = 'Credit note number is required';
    if (!total || Number(total) <= 0) nextErrors.total = 'Total is required';
    if (!noteDate) nextErrors.noteDate = 'Date is required';
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length) return;

    const padded = suffix.replace(/\D/g, '').padStart(3, '0');
    const body = {
      credit_note_no: `CN#${padded}`,
      invoice_id: invoiceId || null,
      client_id: effectiveClientId || null,
      name,
      total,
      currency,
      credit_note_date: noteDate,
      status,
      reason,
      note,
    };

    try {
      if (isEdit && id) {
        await updateNote({ id, ...body }).unwrap();
      } else {
        await createNote(body).unwrap();
      }
      onSaved?.();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save credit note.')
          : 'Could not save credit note.';
      setFormError(message);
    }
  };

  return (
    <form className="form-card proposal-form" onSubmit={(e) => void onSubmit(e)} noValidate>
      <div className="form-section-title">Credit Note Details</div>
      <div className="form-body">
        {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

        <div className="proposal-form-grid proposal-form-grid-3">
          <div className="form-group">
            <label className="form-label">Credit Note Number<span className="req">*</span></label>
            <div className="input-prefix-group">
              <span className="input-prefix">CN#</span>
              <input
                className={`form-control ${errors.suffix ? 'is-invalid' : ''}`}
                value={suffix}
                onChange={(e) => setSuffix(e.target.value.replace(/\D/g, ''))}
                placeholder="001"
                inputMode="numeric"
              />
            </div>
            {errors.suffix && <div className="field-error">{errors.suffix}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Invoice</label>
            <select className="form-control" value={invoiceId} onChange={(e) => onInvoiceChange(e.target.value)}>
              <option value="">--</option>
              {filteredInvoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.invoice_no}{inv.client_name ? ` — ${inv.client_name}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Client</label>
            {lockClient ? (
              <input
                className="form-control"
                value={(() => {
                  const c = clients.find((x) => String(x.id) === effectiveClientId);
                  if (!c) return effectiveClientId ? `Client #${effectiveClientId}` : '';
                  return c.company_name ? `${c.name} (${c.company_name})` : c.name;
                })()}
                readOnly
                disabled
              />
            ) : (
              <select className="form-control" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                <option value="">--</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-3">
          <div className="form-group">
            <label className="form-label">Name</label>
            <input
              className="form-control"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Credit note name"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Total<span className="req">*</span></label>
            <input
              className={`form-control ${errors.total ? 'is-invalid' : ''}`}
              type="number"
              min="0"
              step="0.01"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
            />
            {errors.total && <div className="field-error">{errors.total}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Currency</label>
            <select className="form-control" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {currencies.map((c) => (
                <option key={c.id} value={c.code}>{c.code} ({c.symbol})</option>
              ))}
            </select>
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-3">
          <div className="form-group">
            <label className="form-label">Credit Note Date<span className="req">*</span></label>
            <input
              type="date"
              className={`form-control ${errors.noteDate ? 'is-invalid' : ''}`}
              value={noteDate}
              onChange={(e) => setNoteDate(e.target.value)}
            />
            {errors.noteDate && <div className="field-error">{errors.noteDate}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Status</label>
            <select className="form-control" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Open">Open</option>
              <option value="Closed">Closed</option>
              <option value="Paid">Paid</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Reason</label>
            <select className="form-control" value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">--</option>
              {reasons.map((r) => (
                <option key={r.id} value={r.name}>{r.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Note</label>
          <textarea
            className="form-control"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional notes"
          />
        </div>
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
