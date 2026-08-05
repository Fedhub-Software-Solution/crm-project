import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  useCreatePaymentMutation,
  useGetPaymentQuery,
  useUpdatePaymentMutation,
  useGetProjectsQuery,
  useGetInvoicesQuery,
  useGetBankAccountsQuery,
  useGetPaymentGatewaysQuery,
  useGetCurrenciesQuery,
  useGetClientsQuery,
} from '../../shared/api/api';
import { IconCheck } from '../../shared/components/Icons';
import type { FinanceInvoice } from '../../shared/types';

interface PaymentFormProps {
  id?: number;
  /** Pre-select client when creating (e.g. from View Client). */
  defaultClientId?: number;
  /** Filter projects/invoices to this client and show a readonly client label. */
  lockClient?: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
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

export default function PaymentForm({ id, defaultClientId, lockClient = false, onClose, onSaved }: PaymentFormProps) {
  const isEdit = Boolean(id);
  const { data: existing } = useGetPaymentQuery(id as number, { skip: !id });
  const { data: allProjects = [] } = useGetProjectsQuery({});
  const { data: invoices = [] } = useGetInvoicesQuery(defaultClientId ? { client_id: defaultClientId } : {});
  const { data: bankAccounts = [] } = useGetBankAccountsQuery({ status: 'Active' });
  const { data: gateways = [] } = useGetPaymentGatewaysQuery();
  const { data: currencies = [] } = useGetCurrenciesQuery();
  const { data: clients = [] } = useGetClientsQuery({}, { skip: !defaultClientId });

  const projects = useMemo(() => {
    if (!defaultClientId) return allProjects;
    return allProjects.filter(
      (p) => !p.client_id || Number(p.client_id) === Number(defaultClientId)
    );
  }, [allProjects, defaultClientId]);

  const clientName = useMemo(() => {
    if (!defaultClientId) return '';
    const client = clients.find((c) => Number(c.id) === Number(defaultClientId));
    if (client) return client.company_name ? `${client.name} (${client.company_name})` : client.name;
    const invWithClient = invoices.find((inv) => inv.client_name);
    return invWithClient?.client_name || `Client #${defaultClientId}`;
  }, [clients, defaultClientId, invoices]);

  const [projectId, setProjectId] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [paidOn, setPaidOn] = useState(todayStr());
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [exchangeRate, setExchangeRate] = useState('1');
  const [transactionId, setTransactionId] = useState('');
  const [gateway, setGateway] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [remark, setRemark] = useState('');
  const [receiptName, setReceiptName] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  const [createPayment, { isLoading: creating }] = useCreatePaymentMutation();
  const [updatePayment, { isLoading: updating }] = useUpdatePaymentMutation();
  const saving = creating || updating;

  const filteredInvoices = useMemo(() => {
    if (!projectId) return invoices;
    return invoices.filter((inv) => !inv.project_id || String(inv.project_id) === projectId);
  }, [invoices, projectId]);

  useEffect(() => {
    if (!existing) return;
    setProjectId(existing.project_id ? String(existing.project_id) : '');
    setInvoiceId(existing.invoice_id ? String(existing.invoice_id) : '');
    setPaidOn(existing.paid_on ? String(existing.paid_on).slice(0, 10) : todayStr());
    setAmount(String(existing.amount ?? ''));
    setCurrency(existing.currency || 'USD');
    setExchangeRate(String(existing.exchange_rate ?? 1));
    setTransactionId(existing.transaction_id || '');
    setGateway(existing.payment_gateway || '');
    setBankAccount(existing.bank_account || '');
    setRemark(existing.remark || '');
    setReceiptName(existing.receipt_name || '');
    setReceiptUrl(existing.receipt_url || '');
  }, [existing]);

  const onInvoiceChange = (value: string) => {
    setInvoiceId(value);
    const inv = invoices.find((i) => String(i.id) === value) as FinanceInvoice | undefined;
    if (!inv) return;
    if (inv.project_id) setProjectId(String(inv.project_id));
    if (inv.currency) setCurrency(inv.currency);
    const unpaid = Number(inv.unpaid ?? Number(inv.amount) - Number(inv.paid || 0));
    if (!amount || Number(amount) === 0) setAmount(String(Math.max(0, unpaid) || inv.amount));
  };

  const onReceipt = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const payload = await readFileAsDataUrl(file);
      setReceiptName(payload.name);
      setReceiptUrl(payload.url);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!amount || Number(amount) <= 0) nextErrors.amount = 'Amount is required';
    if (!paidOn) nextErrors.paidOn = 'Paid on date is required';
    if (!exchangeRate || Number(exchangeRate) <= 0) nextErrors.exchangeRate = 'Exchange rate is required';
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length) return;

    const body = {
      client_id: defaultClientId
        || invoices.find((i) => String(i.id) === invoiceId)?.client_id
        || projects.find((p) => String(p.id) === projectId)?.client_id
        || null,
      project_id: projectId || null,
      invoice_id: invoiceId || null,
      paid_on: paidOn,
      amount,
      currency,
      exchange_rate: exchangeRate,
      transaction_id: transactionId,
      payment_gateway: gateway,
      bank_account: bankAccount,
      remark,
      receipt_name: receiptName || null,
      receipt_url: receiptUrl || null,
      status: 'Complete',
    };

    try {
      if (isEdit && id) {
        await updatePayment({ id, ...body }).unwrap();
      } else {
        await createPayment(body).unwrap();
      }
      onSaved?.();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save payment.')
          : 'Could not save payment.';
      setFormError(message);
    }
  };

  return (
    <form className="form-card proposal-form" onSubmit={(e) => void onSubmit(e)} noValidate>
      <div className="form-section-title">Payment details</div>
      <div className="form-body">
        {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

        {lockClient && (
          <div className="form-group">
            <label className="form-label">Client</label>
            <input className="form-control" value={clientName} readOnly disabled />
          </div>
        )}

        <div className="proposal-form-grid proposal-form-grid-4">
          <div className="form-group">
            <label className="form-label">Project</label>
            <select className="form-control" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">--</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Invoice</label>
            <select className="form-control" value={invoiceId} onChange={(e) => onInvoiceChange(e.target.value)}>
              <option value="">--</option>
              {filteredInvoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.invoice_no}
                  {inv.client_name ? ` — ${inv.client_name}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Paid On</label>
            <input
              type="date"
              className={`form-control ${errors.paidOn ? 'is-invalid' : ''}`}
              value={paidOn}
              onChange={(e) => setPaidOn(e.target.value)}
            />
            {errors.paidOn && <div className="field-error">{errors.paidOn}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Amount<span className="req">*</span></label>
            <input
              className={`form-control ${errors.amount ? 'is-invalid' : ''}`}
              type="number"
              min="0"
              step="0.01"
              placeholder="e.g. 10000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            {errors.amount && <div className="field-error">{errors.amount}</div>}
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-4">
          <div className="form-group">
            <label className="form-label">Currency</label>
            <select className="form-control" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {currencies.map((c) => (
                <option key={c.id} value={c.code}>{c.code} ({c.symbol})</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Exchange Rate<span className="req">*</span></label>
            <input
              className={`form-control ${errors.exchangeRate ? 'is-invalid' : ''}`}
              type="number"
              min="0"
              step="0.000001"
              value={exchangeRate}
              onChange={(e) => setExchangeRate(e.target.value)}
            />
            {errors.exchangeRate && <div className="field-error">{errors.exchangeRate}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Transaction Id</label>
            <input
              className="form-control"
              placeholder="Enter transaction ID of the payment"
              value={transactionId}
              onChange={(e) => setTransactionId(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Payment Gateway</label>
            <select className="form-control" value={gateway} onChange={(e) => setGateway(e.target.value)}>
              <option value="">--</option>
              {gateways.map((g) => (
                <option key={g.id} value={g.name}>{g.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-2">
          <div className="form-group">
            <label className="form-label">Bank Account</label>
            <select className="form-control" value={bankAccount} onChange={(e) => setBankAccount(e.target.value)}>
              <option value="">--</option>
              {bankAccounts.map((b) => (
                <option key={b.id} value={`${b.bank_name} | ${b.account_holder_name}`}>
                  {b.bank_name} | {b.account_holder_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Receipt</label>
          <label className="file-dropzone">
            <input type="file" hidden onChange={(e) => void onReceipt(e)} />
            {receiptName || 'Choose a file'}
          </label>
        </div>

        <div className="form-group">
          <label className="form-label">Remark</label>
          <textarea
            className="form-control"
            rows={3}
            placeholder="Enter a summary of the payment."
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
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
