import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import {
  useGetLeadQuery, useCreateLeadMutation, useUpdateLeadMutation,
  useGetLeadSourcesQuery, useCreateLeadSourceMutation, useGetUsersQuery,
  useGetPipelinesQuery, useGetStagesQuery, useCreateDealMutation,
  useGetDealCategoriesQuery, useCreateDealCategoryMutation,
  useGetSalutationsQuery, useGetCountriesQuery, useGetProductsQuery,
} from '../../shared/api/api';
import { selectCurrentUser } from '../auth/authSlice';
import { Avatar } from '../../shared/components/common';
import { IconCheck, IconPlus } from '../../shared/components/Icons';

interface LeadFormState {
  salutation: string;
  name: string;
  email: string;
  lead_source_id: string | number;
  added_by: string | number;
  lead_owner_id: string | number;
  company_name: string;
  website: string;
  mobile: string;
  office_phone: string;
  country: string;
  state: string;
  city: string;
  postal_code: string;
  address: string;
}

interface DealDraftState {
  name: string;
  pipeline_id: string | number;
  stage_id: string | number;
  value: string;
  close_date: string;
  category: string;
  agent_id: string | number;
  products: string;
  watcher_id: string | number;
}

const emptyLead: LeadFormState = {
  salutation: '', name: '', email: '', lead_source_id: '', added_by: '', lead_owner_id: '',
  company_name: '', website: '', mobile: '', office_phone: '',
  country: '', state: '', city: '', postal_code: '', address: '',
};

const emptyDeal = (): DealDraftState => ({
  name: '', pipeline_id: '', stage_id: '', value: '0', close_date: '', category: '',
  agent_id: '', products: '', watcher_id: '',
});

type FieldErrors = Partial<Record<string, string>>;

interface LeadFormProps {
  id?: number;
  readOnly?: boolean;
  onClose?: () => void;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="field-error">{message}</span>;
}

export default function LeadForm({ id, readOnly = false, onClose }: LeadFormProps) {
  const isEdit = Boolean(id);
  const currentUser = useSelector(selectCurrentUser);

  const { data: sources = [] } = useGetLeadSourcesQuery();
  const { data: users = [] } = useGetUsersQuery();
  const { data: pipelines = [] } = useGetPipelinesQuery();
  const { data: categories = [] } = useGetDealCategoriesQuery();
  const { data: salutations = [] } = useGetSalutationsQuery();
  const { data: countries = [] } = useGetCountriesQuery();
  const { data: products = [] } = useGetProductsQuery();
  const { data: existing } = useGetLeadQuery(id as number, { skip: !isEdit });

  const [form, setForm] = useState<LeadFormState>(emptyLead);
  const [createDeal, setCreateDeal] = useState(false);
  const [autoConvert, setAutoConvert] = useState(false);
  const [deal, setDeal] = useState<DealDraftState>(emptyDeal());
  const [companyOpen, setCompanyOpen] = useState(true);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [newSource, setNewSource] = useState<string | null>(null);
  const [newCategory, setNewCategory] = useState<string | null>(null);

  const { data: stages = [] } = useGetStagesQuery(
    { pipeline_id: deal.pipeline_id },
    { skip: !deal.pipeline_id }
  );

  const [createLead, { isLoading: creating }] = useCreateLeadMutation();
  const [updateLead, { isLoading: updating }] = useUpdateLeadMutation();
  const [createDealMut] = useCreateDealMutation();
  const [createLeadSource] = useCreateLeadSourceMutation();
  const [createDealCategory] = useCreateDealCategoryMutation();

  const saving = creating || updating;

  useEffect(() => {
    if (!existing) return;
    setForm({
      salutation: existing.salutation || '',
      name: existing.name || '',
      email: existing.email || '',
      lead_source_id: existing.lead_source_id || '',
      added_by: existing.added_by || '',
      lead_owner_id: existing.lead_owner_id || '',
      company_name: existing.company_name || '',
      website: existing.website || '',
      mobile: existing.mobile || '',
      office_phone: existing.office_phone || '',
      country: existing.country || '',
      state: existing.state || '',
      city: existing.city || '',
      postal_code: existing.postal_code || '',
      address: existing.address || '',
    });
    setAutoConvert(Boolean(existing.auto_convert_to_client));
  }, [existing]);

  useEffect(() => {
    if (!isEdit && currentUser?.id) {
      setForm((f) => ({ ...f, added_by: f.added_by || currentUser.id }));
      setDeal((d) => ({
        ...d,
        watcher_id: d.watcher_id || currentUser.id,
        agent_id: d.agent_id || '',
      }));
    }
  }, [currentUser, isEdit]);

  useEffect(() => {
    if (pipelines.length && !deal.pipeline_id) {
      const def = pipelines.find((p) => p.is_default) || pipelines[0];
      setDeal((d) => ({ ...d, pipeline_id: def.id }));
    }
  }, [pipelines, deal.pipeline_id]);

  useEffect(() => {
    if (createDeal && stages.length && !deal.stage_id) {
      setDeal((d) => ({ ...d, stage_id: stages[0].id }));
    }
  }, [createDeal, stages, deal.stage_id]);

  const set = (k: keyof LeadFormState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      setForm((f) => ({ ...f, [k]: e.target.value }));
      setErrors((err) => ({ ...err, [k]: undefined }));
    };

  const setD = (k: keyof DealDraftState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      setDeal((d) => ({ ...d, [k]: e.target.value }));
      setErrors((err) => ({ ...err, [`deal_${k}`]: undefined }));
    };

  const addedByUser = users.find((u) => String(u.id) === String(form.added_by)) || currentUser;
  const watcherUser = users.find((u) => String(u.id) === String(deal.watcher_id));
  const selectedStage = stages.find((s) => String(s.id) === String(deal.stage_id));

  const validate = (): boolean => {
    const next: FieldErrors = {};
    if (!form.name.trim()) next.name = 'Name is required';
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Enter a valid email address';
    }
    if (form.website.trim() && !/^https?:\/\/.+/i.test(form.website.trim()) && !/^[a-z0-9.-]+\.[a-z]{2,}/i.test(form.website.trim())) {
      next.website = 'Enter a valid website URL';
    }

    if (!isEdit && createDeal) {
      if (!deal.name.trim()) next.deal_name = 'Deal name is required';
      if (!deal.pipeline_id) next.deal_pipeline_id = 'Pipeline is required';
      if (!deal.stage_id) next.deal_stage_id = 'Deal stage is required';
      if (deal.value === '' || Number.isNaN(Number(deal.value))) next.deal_value = 'Deal value is required';
      if (!deal.close_date) next.deal_close_date = 'Close date is required';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const buildLeadPayload = () => ({
    salutation: form.salutation || undefined,
    name: form.name.trim(),
    email: form.email.trim() || undefined,
    lead_source_id: form.lead_source_id || null,
    added_by: form.added_by || null,
    lead_owner_id: form.lead_owner_id || null,
    company_name: form.company_name.trim() || undefined,
    website: form.website.trim() || undefined,
    mobile: form.mobile.trim() || undefined,
    office_phone: form.office_phone.trim() || undefined,
    country: form.country || undefined,
    state: form.state.trim() || undefined,
    city: form.city.trim() || undefined,
    postal_code: form.postal_code.trim() || undefined,
    address: form.address.trim() || undefined,
    auto_convert_to_client: autoConvert,
  });

  const save = async (addMore: boolean) => {
    setFormError('');
    if (!validate()) {
      setFormError('Please fix the highlighted fields.');
      return;
    }

    try {
      let saved;
      const payload = buildLeadPayload();
      if (isEdit) saved = await updateLead({ id: id as number, ...payload }).unwrap();
      else saved = await createLead(payload).unwrap();

      if (!isEdit && createDeal) {
        await createDealMut({
          name: deal.name.trim(),
          lead_contact_id: saved.id,
          pipeline_id: deal.pipeline_id,
          stage_id: deal.stage_id || stages[0]?.id,
          value: Number(deal.value) || 0,
          close_date: deal.close_date || null,
          category: deal.category || undefined,
          agent_id: deal.agent_id || null,
          watcher_id: deal.watcher_id || null,
          products: deal.products || undefined,
        }).unwrap();
      }

      if (addMore && !isEdit) {
        setForm({
          ...emptyLead,
          added_by: currentUser?.id || '',
        });
        setDeal({
          ...emptyDeal(),
          pipeline_id: pipelines.find((p) => p.is_default)?.id || pipelines[0]?.id || '',
          watcher_id: currentUser?.id || '',
        });
        setCreateDeal(false);
        setAutoConvert(false);
        setErrors({});
        setFormError('');
        return;
      }

      onClose?.();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'The given data was invalid.')
          : 'The given data was invalid.';
      setFormError(message);
    }
  };

  const saveNewSource = async () => {
    const name = (newSource || '').trim();
    if (!name) return setNewSource(null);
    const created = await createLeadSource({ name }).unwrap();
    setForm((f) => ({ ...f, lead_source_id: created.id }));
    setNewSource(null);
  };

  const saveNewCategory = async () => {
    const name = (newCategory || '').trim();
    if (!name) return setNewCategory(null);
    const created = await createDealCategory({ name }).unwrap();
    setDeal((d) => ({ ...d, category: created.name }));
    setNewCategory(null);
  };

  return (
    <form
      className={`form-card ${readOnly ? 'is-readonly' : ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        if (readOnly) return;
        void save(false);
      }}
      noValidate
    >
      <div className="form-section-title">Lead Contact Detail</div>
      <fieldset className="form-body" disabled={readOnly}>
        {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

        <div className="form-grid">
          <div className="form-group">
            <label className="form-label">Salutation</label>
            <select className="form-control" value={form.salutation} onChange={set('salutation')}>
              <option value="">--</option>
              {salutations.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Name<span className="req">*</span></label>
            <input
              className={`form-control ${errors.name ? 'is-invalid' : ''}`}
              placeholder="e.g. John Doe"
              value={form.name}
              onChange={set('name')}
            />
            <FieldError message={errors.name} />
          </div>

          <div className="form-group">
            <label className="form-label">Email</label>
            <input
              type="email"
              className={`form-control ${errors.email ? 'is-invalid' : ''}`}
              placeholder="e.g. johndoe@example.com"
              value={form.email}
              onChange={set('email')}
            />
            <div className="field-hint">Email will be used to send proposals.</div>
            <FieldError message={errors.email} />
          </div>

          <div className="form-group">
            <label className="form-label">Lead Source</label>
            {newSource === null ? (
              <div className="input-with-btn">
                <select className="form-control" value={form.lead_source_id} onChange={set('lead_source_id')}>
                  <option value="">--</option>
                  {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <button type="button" className="btn btn-attached" onClick={() => setNewSource('')}>Add</button>
              </div>
            ) : (
              <div className="input-with-btn">
                <input
                  className="form-control"
                  autoFocus
                  placeholder="New lead source"
                  value={newSource}
                  onChange={(e) => setNewSource(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') { e.preventDefault(); void saveNewSource(); }
                    if (e.key === 'Escape') { e.preventDefault(); setNewSource(null); }
                  }}
                />
                <button type="button" className="btn btn-attached" onClick={() => void saveNewSource()}>
                  <IconPlus size={14} /> Save
                </button>
              </div>
            )}
          </div>

          <div className="form-group">
            <label className="form-label">Added By</label>
            <div className="user-chip-field">
              <Avatar name={addedByUser?.name} url={addedByUser?.avatar_url} sm />
              <span className="user-chip-name">{addedByUser?.name || '--'}</span>
              {String(addedByUser?.id) === String(currentUser?.id) && (
                <span className="user-chip-badge">It's you</span>
              )}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Lead Owner</label>
            <select className="form-control" value={form.lead_owner_id} onChange={set('lead_owner_id')}>
              <option value="">--</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
        </div>

        {!isEdit && !readOnly && (
          <>
            <div className="check-row">
              <label className="form-check">
                <input type="checkbox" checked={createDeal} onChange={(e) => setCreateDeal(e.target.checked)} /> Create Deal
              </label>
              <label className="form-check">
                <input type="checkbox" checked={autoConvert} onChange={(e) => setAutoConvert(e.target.checked)} />
                Auto convert lead to client when deal stage is set to 'Win'
              </label>
            </div>

            {createDeal && (
              <div className="form-grid" style={{ marginTop: 8 }}>
                <div className="form-group">
                  <label className="form-label">Deal Name<span className="req">*</span></label>
                  <input
                    className={`form-control ${errors.deal_name ? 'is-invalid' : ''}`}
                    placeholder="e.g. John Doe"
                    value={deal.name}
                    onChange={setD('name')}
                  />
                  <FieldError message={errors.deal_name} />
                </div>

                <div className="form-group">
                  <label className="form-label">Pipeline<span className="req">*</span></label>
                  <select
                    className={`form-control ${errors.deal_pipeline_id ? 'is-invalid' : ''}`}
                    value={deal.pipeline_id}
                    onChange={setD('pipeline_id')}
                  >
                    <option value="">--</option>
                    {pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <FieldError message={errors.deal_pipeline_id} />
                </div>

                <div className="form-group">
                  <label className="form-label">Deal Stages<span className="req">*</span></label>
                  <div className="select-with-dot">
                    {selectedStage && (
                      <span className="badge-dot" style={{ background: selectedStage.color || '#facc15' }} />
                    )}
                    <select
                      className={`form-control ${errors.deal_stage_id ? 'is-invalid' : ''}`}
                      value={deal.stage_id}
                      onChange={setD('stage_id')}
                    >
                      <option value="">--</option>
                      {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                  <FieldError message={errors.deal_stage_id} />
                </div>

                <div className="form-group">
                  <label className="form-label">Deal Value<span className="req">*</span></label>
                  <div className="input-prefix">
                    <span className="prefix">USD ($)</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={`form-control ${errors.deal_value ? 'is-invalid' : ''}`}
                      value={deal.value}
                      onChange={setD('value')}
                    />
                  </div>
                  <FieldError message={errors.deal_value} />
                </div>

                <div className="form-group">
                  <label className="form-label">Close Date<span className="req">*</span></label>
                  <input
                    type="date"
                    className={`form-control ${errors.deal_close_date ? 'is-invalid' : ''}`}
                    value={deal.close_date}
                    onChange={setD('close_date')}
                  />
                  <FieldError message={errors.deal_close_date} />
                </div>

                <div className="form-group">
                  <label className="form-label">Deal Category</label>
                  {newCategory === null ? (
                    <div className="input-with-btn">
                      <select className="form-control" value={deal.category} onChange={setD('category')}>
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
                  <div className="input-with-btn">
                    <select className="form-control" value={deal.agent_id} onChange={setD('agent_id')}>
                      <option value="">--</option>
                      {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Products</label>
                  <select className="form-control" value={deal.products} onChange={setD('products')}>
                    <option value="">Select Product</option>
                    {products.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Deal Watcher</label>
                  <select className="form-control" value={deal.watcher_id} onChange={setD('watcher_id')}>
                    <option value="">--</option>
                    {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                  {watcherUser && String(watcherUser.id) === String(currentUser?.id) && (
                    <span className="form-hint" style={{ marginTop: 6 }}>It's you</span>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        <div className="accordion-block">
          <button
            type="button"
            className={`accordion-header ${companyOpen ? 'is-open' : ''}`}
            onClick={() => setCompanyOpen((o) => !o)}
          >
            <span className={`accordion-caret ${companyOpen ? 'open' : ''}`}>▾</span>
            Company Details
          </button>

          {companyOpen && (
            <div className="accordion-body">
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Company Name</label>
                  <input className="form-control" placeholder="e.g. Acme Corporation" value={form.company_name} onChange={set('company_name')} />
                </div>
                <div className="form-group">
                  <label className="form-label">Website</label>
                  <input
                    className={`form-control ${errors.website ? 'is-invalid' : ''}`}
                    placeholder="e.g. https://www.example.com"
                    value={form.website}
                    onChange={set('website')}
                  />
                  <FieldError message={errors.website} />
                </div>
                <div className="form-group">
                  <label className="form-label">Mobile</label>
                  <input className="form-control" placeholder="e.g. 1234567890" value={form.mobile} onChange={set('mobile')} />
                </div>
                <div className="form-group">
                  <label className="form-label">Office Phone Number</label>
                  <input className="form-control" value={form.office_phone} onChange={set('office_phone')} />
                </div>
                <div className="form-group">
                  <label className="form-label">Country</label>
                  <select className="form-control" value={form.country} onChange={set('country')}>
                    <option value="">--</option>
                    {countries.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">State</label>
                  <input className="form-control" placeholder="e.g. California, Rajasthan, Dubai" value={form.state} onChange={set('state')} />
                </div>
                <div className="form-group">
                  <label className="form-label">City</label>
                  <input className="form-control" placeholder="e.g. New York, Jaipur, Dubai" value={form.city} onChange={set('city')} />
                </div>
                <div className="form-group">
                  <label className="form-label">Postal code</label>
                  <input className="form-control" placeholder="e.g. 90250" value={form.postal_code} onChange={set('postal_code')} />
                </div>
                <div className="form-group full">
                  <label className="form-label">Address</label>
                  <textarea
                    className="form-control"
                    placeholder="e.g. 132, My Street, Kingston, New York 12401"
                    value={form.address}
                    onChange={set('address')}
                    rows={3}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </fieldset>

      <div className="form-footer">
        {!readOnly && (
          <>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <IconCheck size={16} /> {isEdit ? 'Update' : 'Save'}
            </button>
            {!isEdit && (
              <button
                type="button"
                className="btn btn-dark"
                disabled={saving}
                onClick={() => void save(true)}
              >
                <IconPlus size={14} /> Save & Add More
              </button>
            )}
          </>
        )}
        <button type="button" className="btn btn-ghost link-cancel" onClick={onClose}>
          {readOnly ? 'Close' : 'Cancel'}
        </button>
      </div>
    </form>
  );
}
