import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  useCreateExpenseMutation,
  useGetExpenseQuery,
  useUpdateExpenseMutation,
  useGetExpenseCategoriesQuery,
  useCreateExpenseCategoryMutation,
  useGetProjectsQuery,
  useGetUsersQuery,
  useGetBankAccountsQuery,
  useGetCurrenciesQuery,
} from '../../shared/api/api';
import { IconCheck } from '../../shared/components/Icons';

interface ExpenseFormProps {
  id?: number;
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

export default function ExpenseForm({ id, onClose, onSaved }: ExpenseFormProps) {
  const isEdit = Boolean(id);
  const { data: existing } = useGetExpenseQuery(id as number, { skip: !id });
  const { data: categories = [], refetch: refetchCategories } = useGetExpenseCategoriesQuery();
  const { data: projects = [] } = useGetProjectsQuery({});
  const { data: users = [] } = useGetUsersQuery();
  const { data: bankAccounts = [] } = useGetBankAccountsQuery({ status: 'Active' });
  const { data: currencies = [] } = useGetCurrenciesQuery();
  const [createCategory] = useCreateExpenseCategoryMutation();
  const [createExpense, { isLoading: creating }] = useCreateExpenseMutation();
  const [updateExpense, { isLoading: updating }] = useUpdateExpenseMutation();
  const saving = creating || updating;

  const [itemName, setItemName] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [exchangeRate, setExchangeRate] = useState('1');
  const [price, setPrice] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(todayStr());
  const [employeeId, setEmployeeId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [purchasedFrom, setPurchasedFrom] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [description, setDescription] = useState('');
  const [billName, setBillName] = useState('');
  const [billUrl, setBillUrl] = useState('');
  const [showCategoryInput, setShowCategoryInput] = useState(false);
  const [newCategory, setNewCategory] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!existing) return;
    setItemName(existing.item_name || '');
    setCurrency(existing.currency || 'USD');
    setExchangeRate(String(existing.exchange_rate ?? 1));
    setPrice(String(existing.price ?? ''));
    setPurchaseDate(existing.purchase_date ? String(existing.purchase_date).slice(0, 10) : todayStr());
    setEmployeeId(existing.employee_id ? String(existing.employee_id) : '');
    setProjectId(existing.project_id ? String(existing.project_id) : '');
    setCategoryId(existing.category_id ? String(existing.category_id) : '');
    setPurchasedFrom(existing.purchased_from || '');
    setBankAccount(existing.bank_account || '');
    setDescription(existing.description || '');
    setBillName(existing.bill_name || '');
    setBillUrl(existing.bill_url || '');
    if (editorRef.current) editorRef.current.innerHTML = existing.description || '';
  }, [existing]);

  const runCmd = (cmd: string, val?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, val);
    setDescription(editorRef.current?.innerHTML || '');
  };

  const onBill = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const payload = await readFileAsDataUrl(file);
      setBillName(payload.name);
      setBillUrl(payload.url);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  const addCategory = async () => {
    const name = newCategory.trim();
    if (!name) return;
    try {
      const created = await createCategory({ name }).unwrap();
      await refetchCategories();
      setCategoryId(String(created.id));
      setNewCategory('');
      setShowCategoryInput(false);
    } catch {
      window.alert('Could not add category.');
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!itemName.trim()) nextErrors.itemName = 'Item name is required';
    if (!currency) nextErrors.currency = 'Currency is required';
    if (!exchangeRate || Number(exchangeRate) <= 0) nextErrors.exchangeRate = 'Exchange rate is required';
    if (!price || Number(price) <= 0) nextErrors.price = 'Price is required';
    if (!purchaseDate) nextErrors.purchaseDate = 'Purchase date is required';
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length) return;

    const body = {
      item_name: itemName.trim(),
      currency,
      exchange_rate: exchangeRate,
      price,
      purchase_date: purchaseDate,
      employee_id: employeeId || null,
      project_id: projectId || null,
      category_id: categoryId || null,
      purchased_from: purchasedFrom,
      bank_account: bankAccount,
      description,
      bill_name: billName || null,
      bill_url: billUrl || null,
      status: existing?.status || 'Pending',
    };

    try {
      if (isEdit && id) {
        await updateExpense({ id, ...body }).unwrap();
      } else {
        await createExpense(body).unwrap();
      }
      onSaved?.();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save expense.')
          : 'Could not save expense.';
      setFormError(message);
    }
  };

  return (
    <form className="form-card proposal-form" onSubmit={(e) => void onSubmit(e)} noValidate>
      <div className="form-section-title">Expense Details</div>
      <div className="form-body">
        {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

        <div className="proposal-form-grid proposal-form-grid-4">
          <div className="form-group">
            <label className="form-label">Item Name<span className="req">*</span></label>
            <input
              className={`form-control ${errors.itemName ? 'is-invalid' : ''}`}
              placeholder="e.g. Wireless Keyboard"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
            />
            {errors.itemName && <div className="field-error">{errors.itemName}</div>}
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
            <label className="form-label">Price<span className="req">*</span></label>
            <input
              className={`form-control ${errors.price ? 'is-invalid' : ''}`}
              type="number"
              min="0"
              step="0.01"
              placeholder="e.g. 10000"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
            {errors.price && <div className="field-error">{errors.price}</div>}
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-3">
          <div className="form-group">
            <label className="form-label">Purchase Date<span className="req">*</span></label>
            <input
              type="date"
              className={`form-control ${errors.purchaseDate ? 'is-invalid' : ''}`}
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
            />
            {errors.purchaseDate && <div className="field-error">{errors.purchaseDate}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Employee</label>
            <select className="form-control" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
              <option value="">--</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}{u.designation ? ` — ${u.designation}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Project</label>
            <select className="form-control" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">--</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-3">
          <div className="form-group">
            <label className="form-label">Expense Category</label>
            <div className="form-inline-add">
              <select className="form-control" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">--</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <button type="button" className="btn" onClick={() => setShowCategoryInput((v) => !v)}>Add</button>
            </div>
            {showCategoryInput && (
              <div className="form-inline-add" style={{ marginTop: 8 }}>
                <input
                  className="form-control"
                  placeholder="New category"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                />
                <button type="button" className="btn btn-primary" onClick={() => void addCategory()}>Save</button>
              </div>
            )}
          </div>
          <div className="form-group">
            <label className="form-label">Purchased From</label>
            <input
              className="form-control"
              placeholder="e.g. Acme Corporation"
              value={purchasedFrom}
              onChange={(e) => setPurchasedFrom(e.target.value)}
            />
          </div>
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

        <div className="form-group proposal-form-full">
          <label className="form-label">Description</label>
          <div className="rich-editor rich-editor-lg">
            <div className="rich-toolbar">
              <button type="button" onClick={() => runCmd('bold')}><b>B</b></button>
              <button type="button" onClick={() => runCmd('italic')}><i>I</i></button>
              <button type="button" onClick={() => runCmd('underline')}><u>U</u></button>
              <span className="rich-toolbar-sep" />
              <button type="button" onClick={() => runCmd('insertUnorderedList')}>• List</button>
              <button type="button" onClick={() => runCmd('insertOrderedList')}>1. List</button>
            </div>
            <div
              ref={editorRef}
              className="rich-editor-body"
              contentEditable
              role="textbox"
              aria-multiline="true"
              data-placeholder="Write expense description…"
              onInput={() => setDescription(editorRef.current?.innerHTML || '')}
              suppressContentEditableWarning
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Bill</label>
          <label className="file-dropzone">
            <input type="file" hidden onChange={(e) => void onBill(e)} />
            {billName || 'Choose a file'}
          </label>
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
