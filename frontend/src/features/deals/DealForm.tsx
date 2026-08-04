import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import {
  useGetDealQuery,
  useCreateDealMutation,
  useUpdateDealMutation,
  useGetPipelinesQuery,
  useGetStagesQuery,
  useGetUsersQuery,
  useGetLeadsQuery,
  useGetDealCategoriesQuery,
  useCreateDealCategoryMutation,
  useGetProductsQuery,
} from '../../shared/api/api';
import { Avatar } from '../../shared/components/common';
import { IconCheck, IconPlus } from '../../shared/components/Icons';
import { selectCurrentUser } from '../auth/authSlice';

interface DealFormState {
  name: string;
  lead_contact_id: string | number;
  pipeline_id: string | number;
  stage_id: string | number;
  category: string;
  agent_id: string | number;
  watcher_id: string | number;
  value: string;
  currency: string;
  products: string;
  close_date: string;
  next_follow_up: string;
  contact_details: string;
}

type FieldErrors = Partial<Record<string, string>>;

const emptyForm = (defaults?: Partial<DealFormState>): DealFormState => ({
  name: '',
  lead_contact_id: '',
  pipeline_id: '',
  stage_id: '',
  category: '',
  agent_id: '',
  watcher_id: '',
  value: '0',
  currency: 'USD',
  products: '',
  close_date: '',
  next_follow_up: '',
  contact_details: '',
  ...defaults,
});

interface DealFormProps {
  id?: number;
  /** Prefill / lock lead when opened from a lead profile. */
  defaultLeadId?: number;
  defaultLeadName?: string;
  defaultContactDetails?: string;
  onClose?: () => void;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="field-error">{message}</span>;
}

export default function DealForm({
  id,
  defaultLeadId,
  defaultLeadName,
  defaultContactDetails,
  onClose,
}: DealFormProps) {
  const isEdit = Boolean(id);
  const currentUser = useSelector(selectCurrentUser);

  const { data: pipelines = [] } = useGetPipelinesQuery();
  const { data: users = [] } = useGetUsersQuery();
  const { data: leads = [] } = useGetLeadsQuery({}, { skip: Boolean(defaultLeadId) && !isEdit });
  const { data: categories = [] } = useGetDealCategoriesQuery();
  const { data: products = [] } = useGetProductsQuery();
  const { data: existing } = useGetDealQuery(id as number, { skip: !isEdit });

  const [form, setForm] = useState<DealFormState>(() =>
    emptyForm({
      lead_contact_id: defaultLeadId || '',
      contact_details: defaultContactDetails || '',
      watcher_id: currentUser?.id || '',
    })
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [newCategory, setNewCategory] = useState<string | null>(null);

  const { data: stages = [] } = useGetStagesQuery(
    { pipeline_id: form.pipeline_id },
    { skip: !form.pipeline_id }
  );

  const [createDeal, { isLoading: creating }] = useCreateDealMutation();
  const [updateDeal, { isLoading: updating }] = useUpdateDealMutation();
  const [createDealCategory] = useCreateDealCategoryMutation();
  const saving = creating || updating;

  useEffect(() => {
    if (!existing) return;
    setForm({
      name: existing.name || '',
      lead_contact_id: existing.lead_contact_id || '',
      pipeline_id: existing.pipeline_id || '',
      stage_id: existing.stage_id || '',
      category: existing.category || '',
      agent_id: existing.agent_id || '',
      watcher_id: existing.watcher_id || '',
      value: String(existing.value ?? 0),
      currency: existing.currency || 'USD',
      products: existing.products || '',
      close_date: existing.close_date ? existing.close_date.slice(0, 10) : '',
      next_follow_up: existing.next_follow_up ? existing.next_follow_up.slice(0, 10) : '',
      contact_details: existing.contact_details || '',
    });
  }, [existing]);

  useEffect(() => {
    if (isEdit || !pipelines.length || form.pipeline_id) return;
    const def = pipelines.find((p) => p.is_default) || pipelines[0];
    setForm((f) => ({ ...f, pipeline_id: def.id }));
  }, [pipelines, isEdit, form.pipeline_id]);

  useEffect(() => {
    if (isEdit || !stages.length) return;
    setForm((f) => (f.stage_id ? f : { ...f, stage_id: stages[0].id }));
  }, [stages, isEdit]);

  useEffect(() => {
    if (isEdit || !defaultLeadId) return;
    setForm((f) => ({
      ...f,
      lead_contact_id: defaultLeadId,
      contact_details: f.contact_details || defaultContactDetails || '',
    }));
  }, [defaultLeadId, defaultContactDetails, isEdit]);

  const set = (k: keyof DealFormState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const value = e.target.value;
      setForm((f) => {
        if (k === 'pipeline_id') return { ...f, pipeline_id: value, stage_id: '' };
        return { ...f, [k]: value };
      });
    };

  const validate = () => {
    const next: FieldErrors = {};
    if (!String(form.lead_contact_id)) next.lead_contact_id = 'Lead contact is required';
    if (!form.name.trim()) next.name = 'Deal name is required';
    if (!form.pipeline_id) next.pipeline_id = 'Pipeline is required';
    if (!form.stage_id) next.stage_id = 'Deal stage is required';
    if (form.value === '' || Number.isNaN(Number(form.value))) next.value = 'Deal value is required';
    if (!form.close_date) next.close_date = 'Close date is required';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const payload = () => ({
    name: form.name.trim(),
    lead_contact_id: form.lead_contact_id || null,
    pipeline_id: form.pipeline_id,
    stage_id: form.stage_id,
    category: form.category || undefined,
    agent_id: form.agent_id || null,
    watcher_id: form.watcher_id || null,
    value: Number(form.value) || 0,
    currency: form.currency || 'USD',
    products: form.products || undefined,
    close_date: form.close_date || null,
    next_follow_up: form.next_follow_up || null,
    contact_details: form.contact_details || undefined,
  });

  const save = async (addMore: boolean) => {
    if (!validate()) return;
    setFormError('');
    try {
      if (isEdit) {
        await updateDeal({ id: id as number, ...payload() }).unwrap();
        onClose?.();
        return;
      }
      await createDeal(payload()).unwrap();
      if (addMore) {
        setForm((f) =>
          emptyForm({
            lead_contact_id: defaultLeadId || f.lead_contact_id,
            pipeline_id: f.pipeline_id,
            stage_id: f.stage_id,
            contact_details: defaultContactDetails || f.contact_details,
            watcher_id: currentUser?.id || f.watcher_id,
          })
        );
        setErrors({});
        return;
      }
      onClose?.();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save deal.')
          : 'Could not save deal.';
      setFormError(message);
    }
  };

  const saveNewCategory = async () => {
    const name = (newCategory || '').trim();
    if (!name) return setNewCategory(null);
    const created = await createDealCategory({ name }).unwrap();
    setForm((f) => ({ ...f, category: created.name }));
    setNewCategory(null);
  };

  const selectedStage = stages.find((s) => String(s.id) === String(form.stage_id));
  const watcherUser = users.find((u) => String(u.id) === String(form.watcher_id));
  const lockedLead = Boolean(defaultLeadId) && !isEdit;

  return (
    <form
      className="form-card"
      onSubmit={(e) => {
        e.preventDefault();
        void save(false);
      }}
      noValidate
    >
      <div className="form-section-title">Deal Details</div>
      <div className="form-body">
        {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

        <div className="form-grid">
          <div className="form-group">
            <label className="form-label">Lead Contacts<span className="req">*</span></label>
            {lockedLead ? (
              <input className="form-control" value={defaultLeadName || `Lead #${defaultLeadId}`} readOnly />
            ) : (
              <select
                className={`form-control ${errors.lead_contact_id ? 'is-invalid' : ''}`}
                value={form.lead_contact_id}
                onChange={set('lead_contact_id')}
              >
                <option value="">--</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {[l.salutation, l.name].filter(Boolean).join(' ')}
                  </option>
                ))}
              </select>
            )}
            <FieldError message={errors.lead_contact_id} />
          </div>

          <div className="form-group">
            <label className="form-label">Deal Name<span className="req">*</span></label>
            <input
              className={`form-control ${errors.name ? 'is-invalid' : ''}`}
              placeholder="e.g. John Doe"
              value={form.name}
              onChange={set('name')}
            />
            <FieldError message={errors.name} />
          </div>

          <div className="form-group">
            <label className="form-label">Pipeline<span className="req">*</span></label>
            <select
              className={`form-control ${errors.pipeline_id ? 'is-invalid' : ''}`}
              value={form.pipeline_id}
              onChange={set('pipeline_id')}
            >
              <option value="">--</option>
              {pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <FieldError message={errors.pipeline_id} />
          </div>

          <div className="form-group">
            <label className="form-label">Deal Stages<span className="req">*</span></label>
            <div className="select-with-dot">
              {selectedStage && (
                <span className="badge-dot" style={{ background: selectedStage.color || '#facc15' }} />
              )}
              <select
                className={`form-control ${errors.stage_id ? 'is-invalid' : ''}`}
                value={form.stage_id}
                onChange={set('stage_id')}
              >
                <option value="">--</option>
                {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <FieldError message={errors.stage_id} />
          </div>

          <div className="form-group">
            <label className="form-label">Deal Value<span className="req">*</span></label>
            <div className="input-prefix">
              <span className="prefix">USD ($)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                className={`form-control ${errors.value ? 'is-invalid' : ''}`}
                value={form.value}
                onChange={set('value')}
              />
            </div>
            <FieldError message={errors.value} />
          </div>

          <div className="form-group">
            <label className="form-label">Close Date<span className="req">*</span></label>
            <input
              type="date"
              className={`form-control ${errors.close_date ? 'is-invalid' : ''}`}
              value={form.close_date}
              onChange={set('close_date')}
            />
            <FieldError message={errors.close_date} />
          </div>

          <div className="form-group">
            <label className="form-label">Deal Category</label>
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
            <label className="form-label">Deal Agent</label>
            <select className="form-control" value={form.agent_id} onChange={set('agent_id')}>
              <option value="">--</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Products</label>
            <select className="form-control" value={form.products} onChange={set('products')}>
              <option value="">Select Product</option>
              {products.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Deal Watcher</label>
            <select className="form-control" value={form.watcher_id} onChange={set('watcher_id')}>
              <option value="">--</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
            {watcherUser && String(watcherUser.id) === String(currentUser?.id) && (
              <div className="profile-user" style={{ marginTop: 8 }}>
                <Avatar name={watcherUser.name} url={watcherUser.avatar_url} sm />
                <div>
                  <div className="profile-user-name">
                    {watcherUser.name}
                    <span className="user-chip-badge">It's you</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="form-group">
            <label className="form-label">Contact Details</label>
            <input
              className="form-control"
              placeholder="Phone / email"
              value={form.contact_details}
              onChange={set('contact_details')}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Next Follow Up</label>
            <input type="date" className="form-control" value={form.next_follow_up} onChange={set('next_follow_up')} />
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
