import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  useCreateProductMutation,
  useCreateProductCategoryMutation,
  useCreateProductSubCategoryMutation,
  useCreateTaxMutation,
  useGetProductCategoriesQuery,
  useGetProductSubCategoriesQuery,
  useGetTaxesQuery,
  useGetUnitTypesQuery,
} from '../../shared/api/api';
import type { Product } from '../../shared/types';

interface ProductFormProps {
  onClose: () => void;
  onSaved: (product: Product, addMore?: boolean) => void;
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

export default function ProductForm({ onClose, onSaved }: ProductFormProps) {
  const { data: categories = [] } = useGetProductCategoriesQuery();
  const { data: taxes = [] } = useGetTaxesQuery();
  const { data: unitTypes = [] } = useGetUnitTypesQuery();
  const [createProduct, { isLoading }] = useCreateProductMutation();
  const [createCategory] = useCreateProductCategoryMutation();
  const [createSubCategory] = useCreateProductSubCategoryMutation();
  const [createTax] = useCreateTaxMutation();

  const [name, setName] = useState('');
  const [price, setPrice] = useState('0');
  const [categoryId, setCategoryId] = useState('');
  const [subCategoryId, setSubCategoryId] = useState('');
  const [taxId, setTaxId] = useState('');
  const [hsnSac, setHsnSac] = useState('');
  const [unitType, setUnitType] = useState('Pcs');
  const [clientCanPurchase, setClientCanPurchase] = useState(false);
  const [downloadable, setDownloadable] = useState(false);
  const [sku, setSku] = useState('');
  const [description, setDescription] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [nameError, setNameError] = useState('');
  const [priceError, setPriceError] = useState('');
  const [formError, setFormError] = useState('');

  const { data: subCategories = [] } = useGetProductSubCategoriesQuery(
    categoryId ? { category_id: categoryId } : undefined
  );

  const filteredSubs = useMemo(
    () => (categoryId ? subCategories.filter((s) => String(s.category_id || '') === categoryId || !s.category_id) : subCategories),
    [subCategories, categoryId]
  );

  useEffect(() => {
    setSubCategoryId('');
  }, [categoryId]);

  const addCategory = async () => {
    const value = window.prompt('Product category name');
    if (!value?.trim()) return;
    const created = await createCategory({ name: value.trim() }).unwrap();
    setCategoryId(String(created.id));
  };

  const addSubCategory = async () => {
    const value = window.prompt('Product sub category name');
    if (!value?.trim()) return;
    const created = await createSubCategory({
      name: value.trim(),
      category_id: categoryId || null,
    }).unwrap();
    setSubCategoryId(String(created.id));
  };

  const addTax = async () => {
    const nameValue = window.prompt('Tax name (e.g. GST 18%)');
    if (!nameValue?.trim()) return;
    const rateValue = window.prompt('Tax rate percent', '18');
    const rate = Number(rateValue);
    if (!Number.isFinite(rate) || rate < 0) {
      window.alert('Enter a valid rate');
      return;
    }
    const created = await createTax({ name: nameValue.trim(), rate_percent: rate }).unwrap();
    setTaxId(String(created.id));
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const payload = await readFileAsDataUrl(file);
      setFileName(payload.name);
      setFileUrl(payload.url);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  const save = async (addMore = false) => {
    setNameError('');
    setPriceError('');
    setFormError('');
    if (!name.trim()) {
      setNameError('Name is required');
      return;
    }
    if (!Number.isFinite(Number(price)) || Number(price) < 0) {
      setPriceError('Price is required');
      return;
    }
    try {
      const product = await createProduct({
        name: name.trim(),
        price,
        category_id: categoryId || null,
        sub_category_id: subCategoryId || null,
        tax_id: taxId || null,
        hsn_sac: hsnSac,
        unit_type: unitType,
        client_can_purchase: clientCanPurchase,
        downloadable,
        sku,
        description,
        file_name: fileName,
        file_url: fileUrl,
      }).unwrap();
      if (addMore) {
        setName('');
        setPrice('0');
        setSku('');
        setDescription('');
        setHsnSac('');
        setFileName(null);
        setFileUrl(null);
        onSaved(product, true);
      } else {
        onSaved(product, false);
      }
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save product.')
          : 'Could not save product.';
      setFormError(message);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void save(false);
  };

  return (
    <form className="form-card product-form" onSubmit={onSubmit}>
      <div className="form-section-title">Add Products</div>
      <div className="form-body" style={{ paddingTop: 8 }}>
        {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

        <div className="form-grid">
          <div className="form-group">
            <label className="form-label">Name<span className="req">*</span></label>
            <input
              className={`form-control ${nameError ? 'is-invalid' : ''}`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Web Hosting, Laptop, Notebook, Mobile App etc."
            />
            {nameError && <div className="field-error">{nameError}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Price<span className="req">*</span></label>
            <input
              className={`form-control ${priceError ? 'is-invalid' : ''}`}
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
            {priceError && <div className="field-error">{priceError}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Product Category</label>
            <div className="form-inline-add">
              <select className="form-control" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">--</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <button type="button" className="btn" onClick={() => void addCategory()}>Add</button>
            </div>
          </div>
        </div>

        <div className="form-grid" style={{ marginTop: 16 }}>
          <div className="form-group">
            <label className="form-label">Product Sub Category</label>
            <div className="form-inline-add">
              <select className="form-control" value={subCategoryId} onChange={(e) => setSubCategoryId(e.target.value)}>
                <option value="">--</option>
                {filteredSubs.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <button type="button" className="btn" onClick={() => void addSubCategory()}>Add</button>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Tax</label>
            <div className="form-inline-add">
              <select className="form-control" value={taxId} onChange={(e) => setTaxId(e.target.value)}>
                <option value="">Nothing selected</option>
                {taxes.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <button type="button" className="btn" onClick={() => void addTax()}>Add</button>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Hsn/Sac</label>
            <input className="form-control" value={hsnSac} onChange={(e) => setHsnSac(e.target.value)} placeholder="e.g. 995431" />
          </div>
        </div>

        <div className="form-grid form-grid-2" style={{ marginTop: 16 }}>
          <div className="form-group">
            <label className="form-label">Unit Type</label>
            <select className="form-control" value={unitType} onChange={(e) => setUnitType(e.target.value)}>
              {unitTypes.map((u) => (
                <option key={u.id} value={u.name}>{u.name}</option>
              ))}
            </select>
          </div>
          <div className="form-group" style={{ justifyContent: 'flex-end', paddingTop: 28 }}>
            <div className="radio-row" style={{ gap: 20 }}>
              <label className="form-checkbox">
                <input type="checkbox" checked={clientCanPurchase} onChange={(e) => setClientCanPurchase(e.target.checked)} />
                Client can purchase
              </label>
              <label className="form-checkbox">
                <input type="checkbox" checked={downloadable} onChange={(e) => setDownloadable(e.target.checked)} />
                Downloadable
              </label>
            </div>
          </div>
        </div>

        <div className="form-group" style={{ marginTop: 16 }}>
          <label className="form-label">SKU</label>
          <input className="form-control" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="Write the product's sku here" />
        </div>

        <div className="form-group" style={{ marginTop: 16 }}>
          <label className="form-label">Description</label>
          <textarea className="form-control" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>

        <div className="form-group" style={{ marginTop: 16 }}>
          <label className="form-label">Add File</label>
          <label className="file-dropzone">
            <input type="file" hidden onChange={(e) => void onFile(e)} />
            {fileName ? fileName : 'Choose a file'}
          </label>
        </div>
      </div>

      <div className="form-footer">
        <button type="submit" className="btn btn-primary" disabled={isLoading}>
          {isLoading ? 'Saving…' : 'Save'}
        </button>
        <button type="button" className="btn" disabled={isLoading} onClick={() => void save(true)}>
          Save & Add More
        </button>
        <button type="button" className="link-cancel" onClick={onClose} disabled={isLoading}>Cancel</button>
      </div>
    </form>
  );
}
