import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  useCreateInvoiceMutation,
  useGetNextInvoiceNumberQuery,
  useLazyGetTimelogInvoicePreviewQuery,
  useGetProjectsQuery,
  useGetTaxesQuery,
  useGetUnitTypesQuery,
  useGetCurrenciesQuery,
  useGetClientsQuery,
} from '../../shared/api/api';
import { IconCheck, IconPlus, IconTrash } from '../../shared/components/Icons';
import type { TimelogPreview, TimelogPreviewItem } from '../../shared/types';

interface TimelogInvoiceFormProps {
  onClose: () => void;
  onSaved?: () => void;
}

type LineItem = {
  key: string;
  task_id: string;
  item_name: string;
  description: string;
  quantity: string;
  unit_type: string;
  unit_price: string;
  tax_id: string;
  tax_percent: string;
};

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function defaultDueDate(from?: string) {
  const d = from ? new Date(from) : new Date();
  if (Number.isNaN(d.getTime())) d.setTime(Date.now());
  d.setDate(d.getDate() + 15);
  return d.toISOString().slice(0, 10);
}

function emptyItem(): LineItem {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    task_id: '',
    item_name: '',
    description: '',
    quantity: '1',
    unit_type: 'Hrs',
    unit_price: '0',
    tax_id: '',
    tax_percent: '0',
  };
}

function moneyFmt(n: number) {
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDate(dateStr: string) {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function previewItemToLine(item: TimelogPreviewItem, index: number): LineItem {
  return {
    key: `preview-${item.task_id}-${index}`,
    task_id: String(item.task_id),
    item_name: item.item_name,
    description: item.description,
    quantity: String(item.quantity),
    unit_type: item.unit_type || 'Hrs',
    unit_price: String(item.unit_price),
    tax_id: '',
    tax_percent: '0',
  };
}

function formatClientLabel(name?: string | null, company?: string | null) {
  if (!name) return '';
  return company ? `${name} (${company})` : name;
}

export default function TimelogInvoiceForm({ onClose, onSaved }: TimelogInvoiceFormProps) {
  const { data: nextNumber } = useGetNextInvoiceNumberQuery();
  const { data: projects = [] } = useGetProjectsQuery({});
  const { data: taxes = [] } = useGetTaxesQuery();
  const { data: unitTypes = [] } = useGetUnitTypesQuery();
  const { data: currencies = [] } = useGetCurrenciesQuery();
  useGetClientsQuery({});

  const [fetchPreview, { data: preview, isFetching: previewLoading }] =
    useLazyGetTimelogInvoicePreviewQuery();
  const [createInvoice, { isLoading: saving }] = useCreateInvoiceMutation();

  const [invoiceSuffix, setInvoiceSuffix] = useState('');
  const [projectId, setProjectId] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayStr());
  const [dueDate, setDueDate] = useState(defaultDueDate());
  const [currency, setCurrency] = useState('USD');
  const [exchangeRate, setExchangeRate] = useState('1');
  const [timeLogFrom, setTimeLogFrom] = useState('');
  const [timeLogTo, setTimeLogTo] = useState('');
  const [calculateTax, setCalculateTax] = useState('after_discount');
  const [generatedBy, setGeneratedBy] = useState('FedHub CRM');
  const [items, setItems] = useState<LineItem[]>([emptyItem()]);
  const [discountValue, setDiscountValue] = useState('0');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [note, setNote] = useState('');
  const [terms, setTerms] = useState('Thank you for your business.');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [previewFetched, setPreviewFetched] = useState(false);

  const selectedProject = useMemo(
    () => projects.find((p) => String(p.id) === projectId),
    [projects, projectId]
  );

  const resolvedClientId = useMemo(() => {
    if (selectedProject?.client_id) return Number(selectedProject.client_id);
    if (preview?.project?.client_id) return Number(preview.project.client_id);
    return 0;
  }, [selectedProject, preview]);

  const clientDisplay = useMemo(() => {
    if (preview?.project?.client_name) {
      return formatClientLabel(preview.project.client_name, preview.project.client_company);
    }
    if (selectedProject?.client_name) {
      return formatClientLabel(selectedProject.client_name, selectedProject.client_company);
    }
    return '';
  }, [preview, selectedProject]);

  const generatedByOptions = useMemo(() => {
    const opts = ['FedHub CRM'];
    if (selectedProject?.name && !opts.includes(selectedProject.name)) {
      opts.push(selectedProject.name);
    }
    return opts;
  }, [selectedProject]);

  useEffect(() => {
    if (!nextNumber) return;
    setInvoiceSuffix(nextNumber.suffix.replace(/^INV#/i, ''));
  }, [nextNumber]);

  useEffect(() => {
    if (!selectedProject?.currency) return;
    setCurrency(selectedProject.currency);
  }, [selectedProject]);

  useEffect(() => {
    if (!projectId || !timeLogFrom || !timeLogTo) {
      setPreviewFetched(false);
      return;
    }
    if (timeLogFrom > timeLogTo) {
      setPreviewFetched(false);
      return;
    }

    let cancelled = false;
    void fetchPreview({
      project_id: Number(projectId),
      from: timeLogFrom,
      to: timeLogTo,
    })
      .unwrap()
      .then((data: TimelogPreview) => {
        if (cancelled) return;
        setPreviewFetched(true);
        if (data.items.length) {
          setItems(data.items.map(previewItemToLine));
        } else {
          setItems([emptyItem()]);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setPreviewFetched(true);
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, timeLogFrom, timeLogTo, fetchPreview]);

  const totals = useMemo(() => {
    const rows = items.map((item) => {
      const quantity = Math.max(0, Number(item.quantity) || 0);
      const unitPrice = Math.max(0, Number(item.unit_price) || 0);
      const taxPercent = Math.max(0, Number(item.tax_percent) || 0);
      const line = quantity * unitPrice;
      return { line, taxPercent };
    });
    const subTotal = rows.reduce((s, r) => s + r.line, 0);
    const discRaw = Math.max(0, Number(discountValue) || 0);
    const discount =
      discountType === 'fixed'
        ? Math.min(subTotal, discRaw)
        : Math.min(subTotal, (subTotal * discRaw) / 100);

    let taxTotal = 0;
    const amounts = rows.map((r) => {
      let taxable = r.line;
      if (calculateTax === 'after_discount' && subTotal > 0) {
        taxable = r.line - (discount * r.line) / subTotal;
      }
      const taxAmount = (taxable * r.taxPercent) / 100;
      taxTotal += taxAmount;
      return calculateTax === 'before_discount'
        ? r.line + (r.line * r.taxPercent) / 100
        : taxable + taxAmount;
    });

    if (calculateTax === 'before_discount') {
      taxTotal = rows.reduce((s, r) => s + (r.line * r.taxPercent) / 100, 0);
    }

    const total =
      calculateTax === 'before_discount'
        ? subTotal + taxTotal - discount
        : subTotal - discount + taxTotal;

    return {
      subTotal,
      discount,
      taxTotal,
      total: Math.max(0, total),
      amounts,
    };
  }, [items, discountValue, discountType, calculateTax]);

  const updateItem = (key: string, patch: Partial<LineItem>) => {
    setItems((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const onProjectChange = (value: string) => {
    setProjectId(value);
    setPreviewFetched(false);
    setGeneratedBy('FedHub CRM');
  };

  const save = async () => {
    const nextErrors: Record<string, string> = {};
    if (!invoiceSuffix.trim()) nextErrors.invoiceSuffix = 'Invoice number is required';
    if (!projectId) nextErrors.projectId = 'Project is required';
    if (!resolvedClientId) nextErrors.clientId = 'Client is required (select a project with a client)';
    if (!invoiceDate) nextErrors.invoiceDate = 'Invoice date is required';
    if (!dueDate) nextErrors.dueDate = 'Due date is required';
    if (!exchangeRate.trim() || Number(exchangeRate) <= 0) {
      nextErrors.exchangeRate = 'Exchange rate is required';
    }
    if (!timeLogFrom) nextErrors.timeLogFrom = 'Time log from date is required';
    if (!timeLogTo) nextErrors.timeLogTo = 'Time log to date is required';
    if (timeLogFrom && timeLogTo && timeLogFrom > timeLogTo) {
      nextErrors.timeLogTo = 'Time log to must be on or after from date';
    }

    const namedItems = items.filter((item) => item.item_name.trim());
    if (!namedItems.length) nextErrors.items = 'At least one line item with a name is required';

    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length) return;

    const suffix = invoiceSuffix.replace(/\D/g, '').padStart(3, '0');
    const projectName =
      selectedProject?.name || preview?.project?.name || `Project #${projectId}`;
    const fromLabel = fmtDate(timeLogFrom);
    const toLabel = fmtDate(timeLogTo);

    const payloadItems = namedItems.map((item, index) => ({
      item_name: item.item_name.trim(),
      description: item.description,
      quantity: item.quantity,
      unit_type: item.unit_type,
      unit_price: item.unit_price,
      tax_id: item.tax_id || null,
      tax_percent: item.tax_percent,
      sort_order: index,
    }));

    const body = {
      invoice_no: `INV#${suffix}`,
      client_id: resolvedClientId,
      project_id: projectId,
      invoice_date: invoiceDate,
      due_date: dueDate,
      currency,
      exchange_rate: exchangeRate,
      calculate_tax: calculateTax,
      generated_by: generatedBy,
      discount_value: discountValue,
      discount_type: discountType,
      note_for_recipient: note,
      terms,
      title: `TimeLog Invoice - ${projectName} (${fromLabel} to ${toLabel})`,
      notes: `Invoice for time logged from ${fromLabel} to ${toLabel}.`,
      items: payloadItems,
      status: 'Unpaid',
    };

    try {
      await createInvoice(body).unwrap();
      onSaved?.();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save invoice.')
          : 'Could not save invoice.';
      setFormError(message);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void save();
  };

  const showZeroItemsHint =
    previewFetched && !previewLoading && projectId && timeLogFrom && timeLogTo && !items.some((i) => i.item_name.trim());

  return (
    <form className="form-card proposal-form" onSubmit={onSubmit} noValidate>
      <div className="form-section-title">Create TimeLog Invoice</div>
      <div className="form-body">
        {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

        <div className="proposal-form-grid proposal-form-grid-3">
          <div className="form-group">
            <label className="form-label">Invoice Number<span className="req">*</span></label>
            <div className="input-prefix-group">
              <span className="input-prefix">INV#</span>
              <input
                className={`form-control ${errors.invoiceSuffix ? 'is-invalid' : ''}`}
                value={invoiceSuffix}
                onChange={(e) => setInvoiceSuffix(e.target.value.replace(/\D/g, ''))}
                placeholder="009"
                inputMode="numeric"
              />
            </div>
            {errors.invoiceSuffix && <div className="field-error">{errors.invoiceSuffix}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Project<span className="req">*</span></label>
            <select
              className={`form-control ${errors.projectId ? 'is-invalid' : ''}`}
              value={projectId}
              onChange={(e) => onProjectChange(e.target.value)}
            >
              <option value="">--</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code ? `${p.code} — ` : ''}{p.name}
                </option>
              ))}
            </select>
            {errors.projectId && <div className="field-error">{errors.projectId}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Client</label>
            <input
              className={`form-control ${errors.clientId ? 'is-invalid' : ''}`}
              value={clientDisplay || (projectId ? '—' : '')}
              readOnly
              placeholder={projectId ? 'No client on project' : 'Select a project'}
            />
            {errors.clientId && <div className="field-error">{errors.clientId}</div>}
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-3">
          <div className="form-group">
            <label className="form-label">Invoice Date<span className="req">*</span></label>
            <input
              type="date"
              className={`form-control ${errors.invoiceDate ? 'is-invalid' : ''}`}
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
            />
            {errors.invoiceDate && <div className="field-error">{errors.invoiceDate}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Due Date<span className="req">*</span></label>
            <input
              type="date"
              className={`form-control ${errors.dueDate ? 'is-invalid' : ''}`}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
            {errors.dueDate && <div className="field-error">{errors.dueDate}</div>}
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

        <div className="proposal-form-grid proposal-form-grid-2">
          <div className="form-group">
            <label className="form-label">Exchange Rate<span className="req">*</span></label>
            <input
              className={`form-control ${errors.exchangeRate ? 'is-invalid' : ''}`}
              type="number"
              min="0"
              step="0.0001"
              value={exchangeRate}
              onChange={(e) => setExchangeRate(e.target.value)}
            />
            {errors.exchangeRate && <div className="field-error">{errors.exchangeRate}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Time Log From<span className="req">*</span></label>
            <input
              type="date"
              className={`form-control ${errors.timeLogFrom ? 'is-invalid' : ''}`}
              value={timeLogFrom}
              onChange={(e) => setTimeLogFrom(e.target.value)}
            />
            {errors.timeLogFrom && <div className="field-error">{errors.timeLogFrom}</div>}
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-3">
          <div className="form-group">
            <label className="form-label">Time Log To<span className="req">*</span></label>
            <input
              type="date"
              className={`form-control ${errors.timeLogTo ? 'is-invalid' : ''}`}
              value={timeLogTo}
              onChange={(e) => setTimeLogTo(e.target.value)}
            />
            {errors.timeLogTo && <div className="field-error">{errors.timeLogTo}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Calculate Tax</label>
            <select className="form-control" value={calculateTax} onChange={(e) => setCalculateTax(e.target.value)}>
              <option value="after_discount">After Discount</option>
              <option value="before_discount">Before Discount</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Generated By</label>
            <select className="form-control" value={generatedBy} onChange={(e) => setGeneratedBy(e.target.value)}>
              {generatedByOptions.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>
        </div>

        {previewLoading && (
          <p className="form-hint" style={{ marginBottom: 12 }}>Loading time log preview…</p>
        )}
        {showZeroItemsHint && (
          <p className="form-hint" style={{ marginBottom: 12 }}>
            No billable time logs found for the selected project and date range.
          </p>
        )}
        {errors.items && <div className="field-error" style={{ marginBottom: 12 }}>{errors.items}</div>}

        <div className="proposal-items-table">
          <div className="proposal-items-head">
            <span>Description</span>
            <span>Quantity</span>
            <span>Unit Price</span>
            <span>Tax</span>
            <span>Amount</span>
            <span />
          </div>
          {items.map((item, index) => (
            <div key={item.key} className="proposal-item-row">
              <div className="proposal-item-desc">
                <input
                  className="form-control"
                  placeholder="Item Name"
                  value={item.item_name}
                  onChange={(e) => updateItem(item.key, { item_name: e.target.value })}
                />
                <textarea
                  className="form-control"
                  rows={2}
                  placeholder="Enter Description (optional)"
                  value={item.description}
                  onChange={(e) => updateItem(item.key, { description: e.target.value })}
                />
              </div>
              <div className="proposal-item-qty">
                <input
                  className="form-control"
                  type="number"
                  min="0"
                  step="0.01"
                  value={item.quantity}
                  onChange={(e) => updateItem(item.key, { quantity: e.target.value })}
                />
                <select
                  className="form-control"
                  value={item.unit_type}
                  onChange={(e) => updateItem(item.key, { unit_type: e.target.value })}
                >
                  {unitTypes.map((u) => (
                    <option key={u.id} value={u.name}>{u.name}</option>
                  ))}
                </select>
              </div>
              <div className="proposal-item-price">
                <input
                  className="form-control"
                  type="number"
                  min="0"
                  step="0.01"
                  value={item.unit_price}
                  onChange={(e) => updateItem(item.key, { unit_price: e.target.value })}
                />
              </div>
              <div>
                <select
                  className="form-control"
                  value={item.tax_id}
                  onChange={(e) => {
                    const tax = taxes.find((t) => String(t.id) === e.target.value);
                    updateItem(item.key, {
                      tax_id: e.target.value,
                      tax_percent: String(tax?.rate_percent ?? 0),
                    });
                  }}
                >
                  <option value="">Nothing selected</option>
                  {taxes.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
              <div className="proposal-item-amount">{moneyFmt(totals.amounts[index] || 0)}</div>
              <div>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  title="Remove item"
                  onClick={() =>
                    setItems((prev) =>
                      prev.length === 1 ? [emptyItem()] : prev.filter((p) => p.key !== item.key)
                    )
                  }
                >
                  <IconTrash size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          className="btn btn-ghost add-item-btn"
          onClick={() => setItems((prev) => [...prev, emptyItem()])}
        >
          <IconPlus size={16} /> Add Item
        </button>

        <div className="proposal-totals">
          <div className="proposal-total-row">
            <span>Sub Total</span>
            <strong>{moneyFmt(totals.subTotal)}</strong>
          </div>
          <div className="proposal-total-row proposal-discount-row">
            <span>Discount</span>
            <div className="proposal-discount-inputs">
              <input
                className="form-control"
                type="number"
                min="0"
                step="0.01"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
              />
              <select
                className="form-control"
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as 'percent' | 'fixed')}
              >
                <option value="percent">%</option>
                <option value="fixed">{currency}</option>
              </select>
              <strong>{moneyFmt(totals.discount)}</strong>
            </div>
          </div>
          <div className="proposal-total-row">
            <span>Tax</span>
            <strong>{moneyFmt(totals.taxTotal)}</strong>
          </div>
          <div className="proposal-total-row proposal-total-final">
            <span>Total</span>
            <strong>{moneyFmt(totals.total)}</strong>
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-2">
          <div className="form-group">
            <label className="form-label">Note for the recipient</label>
            <textarea
              className="form-control"
              rows={4}
              placeholder="e.g. Thank you for your business"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Terms and Conditions</label>
            <textarea
              className="form-control"
              rows={4}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="form-footer">
        <button type="submit" className="btn btn-primary" disabled={saving || previewLoading}>
          <IconCheck size={16} /> {saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" className="link-cancel" onClick={onClose} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}
