import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  useCreateEstimateMutation,
  useGetEstimateQuery,
  useUpdateEstimateMutation,
  useGetNextEstimateNumberQuery,
  useGetClientsQuery,
  useGetProjectsQuery,
  useGetProductsQuery,
  useGetTaxesQuery,
  useGetUnitTypesQuery,
  useGetCurrenciesQuery,
} from '../../shared/api/api';
import SlideOver from '../../shared/components/SlideOver';
import { IconPlus, IconFilter, IconTrash } from '../../shared/components/Icons';
import ProductForm from '../proposals/ProductForm';
import ClientForm from '../clients/ClientForm';
import type { EstimateItem, Product } from '../../shared/types';

interface EstimateFormProps {
  id?: number;
  /** Pre-select client when creating (e.g. from View Client). */
  defaultClientId?: number;
  /** Lock client field (no change / no Add Client). */
  lockClient?: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

type LineItem = {
  key: string;
  product_id: string;
  item_name: string;
  description: string;
  quantity: string;
  unit_type: string;
  unit_price: string;
  tax_id: string;
  tax_percent: string;
  file_name: string;
  file_url: string;
};

function defaultValidTill() {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

function emptyItem(): LineItem {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    product_id: '',
    item_name: '',
    description: '',
    quantity: '1',
    unit_type: 'Pcs',
    unit_price: '0',
    tax_id: '',
    tax_percent: '0',
    file_name: '',
    file_url: '',
  };
}

function moneyFmt(n: number) {
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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

export default function EstimateForm({
  id,
  defaultClientId,
  lockClient = false,
  onClose,
  onSaved,
}: EstimateFormProps) {
  const isEdit = Boolean(id);
  const { data: existing } = useGetEstimateQuery(id as number, { skip: !id });
  const { data: nextNumber } = useGetNextEstimateNumberQuery(undefined, { skip: isEdit });
  const { data: clients = [], refetch: refetchClients } = useGetClientsQuery({});
  const { data: products = [], refetch: refetchProducts } = useGetProductsQuery();
  const { data: taxes = [] } = useGetTaxesQuery();
  const { data: unitTypes = [] } = useGetUnitTypesQuery();
  const { data: currencies = [] } = useGetCurrenciesQuery();

  const [estimateSuffix, setEstimateSuffix] = useState('');
  const [clientId, setClientId] = useState(defaultClientId ? String(defaultClientId) : '');
  const [projectId, setProjectId] = useState('');
  const [validTill, setValidTill] = useState(defaultValidTill());
  const [currency, setCurrency] = useState('USD');
  const [calculateTax, setCalculateTax] = useState('after_discount');
  const [description, setDescription] = useState('');
  const [items, setItems] = useState<LineItem[]>([emptyItem()]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [discountValue, setDiscountValue] = useState('0');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [note, setNote] = useState('');
  const [terms, setTerms] = useState('Thank you for your business.');
  const [productDrawer, setProductDrawer] = useState(false);
  const [clientDrawer, setClientDrawer] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  const editorRef = useRef<HTMLDivElement>(null);
  const [createEstimate, { isLoading: creating }] = useCreateEstimateMutation();
  const [updateEstimate, { isLoading: updating }] = useUpdateEstimateMutation();
  const saving = creating || updating;

  const effectiveClientId = clientId || (defaultClientId ? String(defaultClientId) : '');
  const clientIdNum = effectiveClientId ? Number(effectiveClientId) : 0;
  const { data: allProjects = [] } = useGetProjectsQuery({}, { skip: !clientIdNum });
  const projects = useMemo(
    () =>
      allProjects.filter(
        (p) => !p.client_id || Number(p.client_id) === clientIdNum
      ),
    [allProjects, clientIdNum]
  );

  useEffect(() => {
    if (isEdit || !nextNumber) return;
    setEstimateSuffix(nextNumber.suffix);
  }, [isEdit, nextNumber]);

  useEffect(() => {
    if (isEdit || !defaultClientId || !clients.length) return;
    const idStr = String(defaultClientId);
    setClientId((prev) => prev || idStr);
  }, [isEdit, defaultClientId, clients]);

  useEffect(() => {
    if (!existing) return;
    const suffix = String(existing.estimate_no || '').replace(/^EST#/i, '');
    setEstimateSuffix(suffix);
    setClientId(existing.client_id ? String(existing.client_id) : '');
    setProjectId(existing.project_id ? String(existing.project_id) : '');
    setValidTill(existing.valid_till ? String(existing.valid_till).slice(0, 10) : defaultValidTill());
    setCurrency(existing.currency || 'USD');
    setCalculateTax(existing.calculate_tax || 'after_discount');
    setDescription(existing.description || '');
    setDiscountValue(String(existing.discount_value ?? 0));
    setDiscountType((existing.discount_type as 'percent' | 'fixed') || 'percent');
    setNote(existing.note_for_recipient || '');
    setTerms(existing.terms || 'Thank you for your business.');
    if (existing.items?.length) {
      setItems(
        existing.items.map((item: EstimateItem, index) => ({
          key: `existing-${item.id || index}`,
          product_id: item.product_id ? String(item.product_id) : '',
          item_name: item.item_name || '',
          description: item.description || '',
          quantity: String(item.quantity ?? 1),
          unit_type: item.unit_type || 'Pcs',
          unit_price: String(item.unit_price ?? 0),
          tax_id: item.tax_id ? String(item.tax_id) : '',
          tax_percent: String(item.tax_percent ?? 0),
          file_name: item.file_name || '',
          file_url: item.file_url || '',
        }))
      );
    }
    if (editorRef.current) editorRef.current.innerHTML = existing.description || '';
  }, [existing]);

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

  const runCmd = (cmd: string, val?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, val);
    setDescription(editorRef.current?.innerHTML || '');
  };

  const updateItem = (key: string, patch: Partial<LineItem>) => {
    setItems((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const applyProduct = (product: Product, targetKey?: string) => {
    const tax = taxes.find((t) => t.id === product.tax_id);
    const patch: Partial<LineItem> = {
      product_id: String(product.id),
      item_name: product.name,
      description: product.description || '',
      unit_price: String(product.price ?? 0),
      unit_type: product.unit_type || 'Pcs',
      tax_id: product.tax_id ? String(product.tax_id) : '',
      tax_percent: String(tax?.rate_percent ?? product.tax_rate ?? 0),
      file_name: product.file_name || '',
      file_url: product.file_url || '',
    };
    if (targetKey) {
      updateItem(targetKey, patch);
      return;
    }
    setItems((prev) => {
      const blank = prev.find((p) => !p.item_name.trim());
      if (blank) return prev.map((p) => (p.key === blank.key ? { ...p, ...patch } : p));
      return [...prev, { ...emptyItem(), ...patch }];
    });
  };

  const onSelectProduct = (productId: string) => {
    setSelectedProductId(productId);
    const product = products.find((p) => String(p.id) === productId);
    if (product) applyProduct(product);
  };

  const onItemFile = async (key: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const payload = await readFileAsDataUrl(file);
      updateItem(key, { file_name: payload.name, file_url: payload.url });
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  const onClientChange = (value: string) => {
    setClientId(value);
    setProjectId('');
  };

  const saveWithStatus = async (status: string) => {
    const resolvedClientId = clientId || (defaultClientId ? String(defaultClientId) : '');
    const nextErrors: Record<string, string> = {};
    if (!estimateSuffix.trim()) nextErrors.estimateSuffix = 'Estimate number is required';
    if (!resolvedClientId) nextErrors.clientId = 'Client is required';
    if (!validTill) nextErrors.validTill = 'Valid till is required';
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length) return;

    const suffix = estimateSuffix.replace(/\D/g, '').padStart(3, '0');
    const payloadItems = items
      .filter((item) => item.item_name.trim() || Number(item.unit_price) > 0)
      .map((item, index) => ({
        product_id: item.product_id || null,
        item_name: item.item_name.trim() || 'Item',
        description: item.description,
        quantity: item.quantity,
        unit_type: item.unit_type,
        unit_price: item.unit_price,
        tax_id: item.tax_id || null,
        tax_percent: item.tax_percent,
        file_name: item.file_name || null,
        file_url: item.file_url || null,
        sort_order: index,
      }));

    const body = {
      estimate_no: `EST#${suffix}`,
      client_id: resolvedClientId,
      project_id: projectId || null,
      valid_till: validTill,
      currency,
      calculate_tax: calculateTax,
      description,
      discount_value: discountValue,
      discount_type: discountType,
      note_for_recipient: note,
      terms,
      items: payloadItems,
      status,
    };

    try {
      if (isEdit && id) {
        await updateEstimate({ id, ...body }).unwrap();
      } else {
        await createEstimate(body).unwrap();
      }
      onSaved?.();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save estimate.')
          : 'Could not save estimate.';
      setFormError(message);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void saveWithStatus('Waiting');
  };

  return (
    <>
      <form className="form-card proposal-form" onSubmit={onSubmit} noValidate>
        <div className="form-section-title">Estimate Details</div>
        <div className="form-body">
          {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

          <div className="proposal-form-grid proposal-form-grid-3">
            <div className="form-group">
              <label className="form-label">Estimate Number<span className="req">*</span></label>
              <div className="input-prefix-group">
                <span className="input-prefix">EST#</span>
                <input
                  className={`form-control ${errors.estimateSuffix ? 'is-invalid' : ''}`}
                  value={estimateSuffix}
                  onChange={(e) => setEstimateSuffix(e.target.value.replace(/\D/g, ''))}
                  placeholder="009"
                  inputMode="numeric"
                />
              </div>
              {errors.estimateSuffix && <div className="field-error">{errors.estimateSuffix}</div>}
            </div>
            <div className="form-group">
              <label className="form-label">Valid Till<span className="req">*</span></label>
              <input
                type="date"
                className={`form-control ${errors.validTill ? 'is-invalid' : ''}`}
                value={validTill}
                onChange={(e) => setValidTill(e.target.value)}
              />
              {errors.validTill && <div className="field-error">{errors.validTill}</div>}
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
              <label className="form-label">Client<span className="req">*</span></label>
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
                <div className="form-inline-add">
                  <select
                    className={`form-control ${errors.clientId ? 'is-invalid' : ''}`}
                    value={clientId}
                    onChange={(e) => onClientChange(e.target.value)}
                  >
                    <option value="">--</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}{c.company_name ? ` — ${c.company_name}` : ''}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="btn" onClick={() => setClientDrawer(true)}>Add</button>
                </div>
              )}
              {errors.clientId && <div className="field-error">{errors.clientId}</div>}
            </div>
            <div className="form-group">
              <label className="form-label">Project</label>
              <select
                className="form-control"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                disabled={!effectiveClientId}
              >
                <option value="">--</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              {!effectiveClientId && <span className="form-hint">Select a client to load projects.</span>}
              {Boolean(effectiveClientId) && projects.length === 0 && (
                <span className="form-hint">No projects for this client.</span>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Calculate Tax</label>
              <select className="form-control" value={calculateTax} onChange={(e) => setCalculateTax(e.target.value)}>
                <option value="after_discount">After Discount</option>
                <option value="before_discount">Before Discount</option>
              </select>
            </div>
          </div>

          <div className="form-group proposal-form-full">
            <label className="form-label">Description</label>
            <div className="rich-editor rich-editor-lg">
              <div className="rich-toolbar">
                <button type="button" onClick={() => runCmd('bold')}><b>B</b></button>
                <button type="button" onClick={() => runCmd('italic')}><i>I</i></button>
                <button type="button" onClick={() => runCmd('underline')}><u>U</u></button>
                <button type="button" onClick={() => runCmd('strikeThrough')}><s>S</s></button>
                <span className="rich-toolbar-sep" />
                <button type="button" onClick={() => runCmd('insertUnorderedList')}>• List</button>
                <button type="button" onClick={() => runCmd('insertOrderedList')}>1. List</button>
                <span className="rich-toolbar-sep" />
                <button type="button" onClick={() => runCmd('justifyLeft')}>Left</button>
                <button type="button" onClick={() => runCmd('justifyCenter')}>Center</button>
                <button type="button" onClick={() => runCmd('justifyRight')}>Right</button>
              </div>
              <div
                ref={editorRef}
                className="rich-editor-body"
                contentEditable
                role="textbox"
                aria-multiline="true"
                data-placeholder="Write estimate description…"
                onInput={() => setDescription(editorRef.current?.innerHTML || '')}
                suppressContentEditableWarning
              />
            </div>
          </div>

          <div className="proposal-product-toolbar">
            <select
              className="form-control"
              value={selectedProductId}
              onChange={(e) => onSelectProduct(e.target.value)}
            >
              <option value="">Select Product</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <button type="button" className="btn" title="Refresh products" onClick={() => void refetchProducts()}>
              <IconFilter size={16} />
            </button>
            <button type="button" className="btn" onClick={() => setProductDrawer(true)}>
              Add
            </button>
          </div>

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
                  <label className="file-dropzone file-dropzone-sm">
                    <input type="file" hidden onChange={(e) => void onItemFile(item.key, e)} />
                    {item.file_name || 'Choose a file'}
                  </label>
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
                    onClick={() => setItems((prev) => (prev.length === 1 ? [emptyItem()] : prev.filter((p) => p.key !== item.key)))}
                  >
                    <IconTrash size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button type="button" className="btn btn-ghost add-item-btn" onClick={() => setItems((prev) => [...prev, emptyItem()])}>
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
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
          <button
            type="button"
            className="btn"
            disabled={saving}
            onClick={() => void saveWithStatus('Draft')}
          >
            Save As Draft
          </button>
          <button type="button" className="link-cancel" onClick={onClose} disabled={saving}>
            Cancel
          </button>
        </div>
      </form>

      <SlideOver open={productDrawer} title="Add Products" onClose={() => setProductDrawer(false)}>
        <ProductForm
          onClose={() => setProductDrawer(false)}
          onSaved={(product, addMore) => {
            applyProduct(product);
            setSelectedProductId(String(product.id));
            void refetchProducts();
            if (!addMore) setProductDrawer(false);
          }}
        />
      </SlideOver>

      <SlideOver open={clientDrawer} title="Add Client" onClose={() => setClientDrawer(false)}>
        <ClientForm
          onClose={async () => {
            const result = await refetchClients();
            const latest = [...(result.data || [])].sort((a, b) => b.id - a.id)[0];
            if (latest) {
              onClientChange(String(latest.id));
            }
            setClientDrawer(false);
          }}
        />
      </SlideOver>
    </>
  );
}
