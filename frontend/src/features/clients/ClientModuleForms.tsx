import { useEffect, useState } from 'react';
import { IconCheck } from '../../shared/components/Icons';
import ContactFormView from './ContactForm';
import ClientNoteFormView from './ClientNoteForm';

interface FormProps {
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
  initial?: Record<string, unknown>;
  title: string;
}

function apiErrorMessage(err: unknown, fallback: string) {
  if (err && typeof err === 'object' && 'data' in err) {
    const message = (err as { data?: { message?: string } }).data?.message;
    if (message) return message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function toDateInput(value: unknown): string {
  if (!value) return '';
  const raw = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function SimpleForm({ onClose, onSave, initial, title, fields }: FormProps & {
  fields: Array<{ key: string; label: string; type?: string; required?: boolean; options?: string[] }>;
}) {
  const [form, setForm] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const next: Record<string, string> = {};
    fields.forEach((f) => {
      const v = initial?.[f.key];
      if (f.type === 'date') next[f.key] = toDateInput(v);
      else next[f.key] = v != null ? String(v) : '';
    });
    setForm(next);
  }, [initial, fields]);

  const submit = async () => {
    setError('');
    setSaving(true);
    try {
      const body: Record<string, unknown> = {};
      fields.forEach((f) => {
        const v = form[f.key]?.trim();
        if (f.type === 'number') body[f.key] = Number(v) || 0;
        else body[f.key] = v || (f.type === 'date' ? null : undefined);
      });
      await onSave(body);
      onClose();
    } catch (err: unknown) {
      setError(apiErrorMessage(err, 'Could not save.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="form-card" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <div className="form-section-title">{title}</div>
      <div className="form-body">
        {error && <div className="form-error">{error}</div>}
        <div className="form-grid form-grid-2">
          {fields.map((f) => (
            <div key={f.key} className="form-group">
              <label className="form-label">{f.label}{f.required && <span className="req">*</span>}</label>
              {f.options ? (
                <select className="form-control" value={form[f.key] || ''} onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}>
                  {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : (
                <input
                  type={f.type || 'text'}
                  className="form-control"
                  value={form[f.key] || ''}
                  onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                  required={f.required}
                  min={f.type === 'number' ? 0 : undefined}
                  max={f.key === 'progress' ? 100 : undefined}
                />
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="form-footer">
        <button type="submit" className="btn btn-primary" disabled={saving}><IconCheck size={16} /> Save</button>
        <button type="button" className="btn btn-ghost link-cancel" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}

export function InvoiceForm({ onClose, onSave, initial }: Omit<FormProps, 'title'>) {
  return (
    <SimpleForm title="Invoice Details" onClose={onClose} onSave={onSave} initial={initial}
      fields={[
        { key: 'code', label: 'Code' },
        { key: 'invoice_no', label: 'Invoice #', required: true },
        { key: 'project_name', label: 'Project' },
        { key: 'total', label: 'Total', type: 'number' },
        { key: 'paid', label: 'Paid', type: 'number' },
        { key: 'invoice_date', label: 'Invoice Date', type: 'date' },
        { key: 'status', label: 'Status', options: ['unpaid', 'paid', 'partial'] },
      ]}
    />
  );
}

export function EstimateForm({ onClose, onSave, initial }: Omit<FormProps, 'title'>) {
  return (
    <SimpleForm title="Estimate Details" onClose={onClose} onSave={onSave} initial={initial}
      fields={[
        { key: 'estimate_no', label: 'Estimate #', required: true },
        { key: 'project_name', label: 'Project' },
        { key: 'total', label: 'Total', type: 'number' },
        { key: 'valid_till', label: 'Valid Till', type: 'date' },
        { key: 'status', label: 'Status', options: ['draft', 'sent', 'accepted', 'rejected'] },
      ]}
    />
  );
}

export function CreditNoteForm({ onClose, onSave, initial }: Omit<FormProps, 'title'>) {
  return (
    <SimpleForm title="Credit Note" onClose={onClose} onSave={onSave} initial={initial}
      fields={[
        { key: 'credit_note_no', label: 'Credit Note #', required: true },
        { key: 'invoice_ref', label: 'Invoice' },
        { key: 'name', label: 'Name' },
        { key: 'total', label: 'Total', type: 'number' },
        { key: 'credit_note_date', label: 'Date', type: 'date' },
        { key: 'status', label: 'Status', options: ['open', 'closed'] },
      ]}
    />
  );
}

export function PaymentForm({ onClose, onSave, initial }: Omit<FormProps, 'title'>) {
  return (
    <SimpleForm title="Payment Details" onClose={onClose} onSave={onSave} initial={initial}
      fields={[
        { key: 'code', label: 'Code' },
        { key: 'project_name', label: 'Project' },
        { key: 'invoice_no', label: 'Invoice #' },
        { key: 'order_no', label: 'Order #' },
        { key: 'amount', label: 'Amount', type: 'number' },
        { key: 'paid_on', label: 'Paid On', type: 'date' },
        { key: 'payment_gateway', label: 'Payment Gateway' },
        { key: 'status', label: 'Status', options: ['complete', 'pending', 'failed'] },
      ]}
    />
  );
}

export function ContactForm({ onClose, onSave, initial }: Omit<FormProps, 'title'>) {
  return (
    <ContactFormView
      onClose={onClose}
      onSave={onSave}
      initial={initial}
    />
  );
}

export function TicketForm({ onClose, onSave, initial }: Omit<FormProps, 'title'>) {
  return (
    <SimpleForm title="Ticket" onClose={onClose} onSave={onSave} initial={initial}
      fields={[
        { key: 'subject', label: 'Subject', required: true },
        { key: 'status', label: 'Status', options: ['open', 'closed', 'pending'] },
        { key: 'priority', label: 'Priority', options: ['low', 'medium', 'high'] },
      ]}
    />
  );
}

export function OrderForm({ onClose, onSave, initial }: Omit<FormProps, 'title'>) {
  return (
    <SimpleForm title="Order" onClose={onClose} onSave={onSave} initial={initial}
      fields={[
        { key: 'order_no', label: 'Order #', required: true },
        { key: 'total', label: 'Total', type: 'number' },
        { key: 'status', label: 'Status', options: ['pending', 'complete', 'cancelled'] },
      ]}
    />
  );
}

export function ClientNoteFormSimple({ onClose, onSave, initial }: Omit<FormProps, 'title'>) {
  return (
    <ClientNoteFormView
      onClose={onClose}
      onSave={onSave}
      initial={initial}
    />
  );
}
