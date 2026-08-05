import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  useGetProjectQuery,
  useCreateProjectMutation,
  useUpdateProjectMutation,
  useGetClientsQuery,
  useGetUsersQuery,
  useGetProjectCategoriesQuery,
  useCreateProjectCategoryMutation,
  useGetProjectLabelsQuery,
  useCreateProjectLabelMutation,
  useGetProjectDepartmentsQuery,
  useGetCurrenciesQuery,
  useGetProjectStatusesQuery,
} from '../../shared/api/api';
import SlideOver from '../../shared/components/SlideOver';
import ClientForm from '../clients/ClientForm';
import { IconCheck } from '../../shared/components/Icons';

const PROGRESS_CALC_OPTIONS = [
  { value: '', label: '--' },
  { value: 'tasks', label: 'Tasks' },
  { value: 'milestones', label: 'Milestones' },
  { value: 'manual', label: 'Manual' },
];

interface ProjectFormState {
  code: string;
  name: string;
  start_date: string;
  deadline: string;
  without_deadline: boolean;
  category_id: string;
  department: string;
  client_id: string;
  summary: string;
  notes: string;
  public_gantt: boolean;
  public_task_board: boolean;
  task_approval: boolean;
  label_ids: string[];
  is_public: boolean;
  member_ids: string[];
  currency: string;
  budget: string;
  hours_estimate: string;
  progress_calc: string;
  allow_manual_time: boolean;
  enable_miroboard: boolean;
  notify_client: boolean;
  file_url: string;
  file_name: string;
  status: string;
  progress: string;
}

type FieldErrors = Partial<Record<string, string>>;

const emptyForm = (): ProjectFormState => ({
  code: '',
  name: '',
  start_date: '',
  deadline: '',
  without_deadline: false,
  category_id: '',
  department: '',
  client_id: '',
  summary: '',
  notes: '',
  public_gantt: true,
  public_task_board: true,
  task_approval: false,
  label_ids: [],
  is_public: false,
  member_ids: [],
  currency: 'USD',
  budget: '',
  hours_estimate: '',
  progress_calc: '',
  allow_manual_time: false,
  enable_miroboard: false,
  notify_client: false,
  file_url: '',
  file_name: '',
  status: 'in progress',
  progress: '0',
});

interface ProjectFormProps {
  id?: number;
  /** Pre-select client when creating (e.g. from View Client). */
  defaultClientId?: number;
  /** Lock client field (no change / no Add Client). */
  lockClient?: boolean;
  onClose?: () => void;
  onSaved?: () => void;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="field-error">{message}</span>;
}

function RichEditor({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== value) {
      ref.current.innerHTML = value || '';
    }
  }, [value]);

  const run = (command: string, val?: string) => {
    ref.current?.focus();
    document.execCommand(command, false, val);
    onChange(ref.current?.innerHTML || '');
  };

  return (
    <div className="rich-editor">
      <div className="rich-toolbar">
        <button type="button" onClick={() => run('bold')}><b>B</b></button>
        <button type="button" onClick={() => run('italic')}><i>I</i></button>
        <button type="button" onClick={() => run('underline')}><u>U</u></button>
        <span className="rich-toolbar-sep" />
        <button type="button" onClick={() => run('insertUnorderedList')}>• List</button>
        <button type="button" onClick={() => run('insertOrderedList')}>1. List</button>
        <button type="button" onClick={() => run('justifyLeft')}>Left</button>
        <button type="button" onClick={() => run('justifyCenter')}>Center</button>
        <button type="button" onClick={() => run('createLink', window.prompt('URL') || undefined)}>Link</button>
      </div>
      <div
        ref={ref}
        className="rich-editor-body"
        contentEditable
        role="textbox"
        aria-multiline="true"
        data-placeholder={placeholder || ''}
        onInput={() => onChange(ref.current?.innerHTML || '')}
        suppressContentEditableWarning
      />
    </div>
  );
}

function RadioEnable({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="project-radio-group">
      <div className="form-label">{label}</div>
      <div className="project-radio-options">
        <label className="radio-inline">
          <input type="radio" checked={value} onChange={() => onChange(true)} /> Enable
        </label>
        <label className="radio-inline">
          <input type="radio" checked={!value} onChange={() => onChange(false)} /> Disable
        </label>
      </div>
    </div>
  );
}

export default function ProjectForm({
  id,
  defaultClientId,
  lockClient = false,
  onClose,
  onSaved,
}: ProjectFormProps) {
  const isEdit = Boolean(id);
  const { data: project } = useGetProjectQuery(id!, { skip: !id });
  const { data: clients = [], refetch: refetchClients } = useGetClientsQuery({});
  const { data: users = [] } = useGetUsersQuery();
  const { data: categories = [] } = useGetProjectCategoriesQuery();
  const { data: labels = [] } = useGetProjectLabelsQuery();
  const { data: departments = [] } = useGetProjectDepartmentsQuery();
  const { data: currencies = [] } = useGetCurrenciesQuery();
  const { data: projectStatuses = [] } = useGetProjectStatusesQuery();
  const [createProject, { isLoading: creating }] = useCreateProjectMutation();
  const [updateProject, { isLoading: updating }] = useUpdateProjectMutation();
  const [createCategory] = useCreateProjectCategoryMutation();
  const [createLabel] = useCreateProjectLabelMutation();

  const [form, setForm] = useState<ProjectFormState>(() => ({
    ...emptyForm(),
    client_id: defaultClientId ? String(defaultClientId) : '',
  }));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [otherOpen, setOtherOpen] = useState(true);
  const [clientDrawer, setClientDrawer] = useState(false);
  const [showCategoryInput, setShowCategoryInput] = useState(false);
  const [newCategory, setNewCategory] = useState('');
  const [showLabelInput, setShowLabelInput] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEdit || !defaultClientId) return;
    setForm((f) => (f.client_id ? f : { ...f, client_id: String(defaultClientId) }));
  }, [defaultClientId, isEdit]);

  useEffect(() => {
    if (!project) return;
    setForm({
      code: project.code || '',
      name: project.name || '',
      start_date: project.start_date ? project.start_date.slice(0, 10) : '',
      deadline: project.deadline ? project.deadline.slice(0, 10) : '',
      without_deadline: Boolean(project.without_deadline),
      category_id: project.category_id ? String(project.category_id) : '',
      department: project.department || '',
      client_id: project.client_id ? String(project.client_id) : '',
      summary: project.summary || '',
      notes: project.notes || '',
      public_gantt: project.public_gantt !== false,
      public_task_board: project.public_task_board !== false,
      task_approval: Boolean(project.task_approval),
      label_ids: (project.labels || []).map((l) => String(l.id)),
      is_public: Boolean(project.is_public),
      member_ids: (project.member_users || []).map((m) => String(m.id)),
      currency: project.currency || 'USD',
      budget: project.budget != null ? String(project.budget) : '',
      hours_estimate: project.hours_estimate != null ? String(project.hours_estimate) : '',
      progress_calc: project.progress_calc || '',
      allow_manual_time: Boolean(project.allow_manual_time),
      enable_miroboard: Boolean(project.enable_miroboard),
      notify_client: Boolean(project.notify_client),
      file_url: project.file_url || '',
      file_name: project.file_name || '',
      status: project.status || 'in progress',
      progress: String(project.progress ?? 0),
    });
  }, [project]);

  const set = <K extends keyof ProjectFormState>(key: K, value: ProjectFormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const toggleMulti = (key: 'member_ids' | 'label_ids', value: string) => {
    setForm((f) => {
      const setVals = new Set(f[key]);
      if (setVals.has(value)) setVals.delete(value);
      else setVals.add(value);
      return { ...f, [key]: Array.from(setVals) };
    });
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const validate = () => {
    const next: FieldErrors = {};
    if (!form.name.trim()) next.name = 'Project name is required';
    if (!form.start_date) next.start_date = 'Start date is required';
    if (!form.without_deadline && !form.deadline) next.deadline = 'Deadline is required';
    if (!form.member_ids.length) next.member_ids = 'Select at least one member';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5_000_000) {
      setFormError('File is too large (max 5MB).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((f) => ({
        ...f,
        file_url: String(reader.result || ''),
        file_name: file.name,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleAddCategory = async () => {
    const name = newCategory.trim();
    if (!name) return;
    try {
      const created = await createCategory({ name }).unwrap();
      set('category_id', String(created.id));
      setNewCategory('');
      setShowCategoryInput(false);
    } catch {
      window.alert('Failed to add category.');
    }
  };

  const handleAddLabel = async () => {
    const name = newLabel.trim();
    if (!name) return;
    try {
      const created = await createLabel({ name }).unwrap();
      setForm((f) => ({ ...f, label_ids: [...f.label_ids, String(created.id)] }));
      setNewLabel('');
      setShowLabelInput(false);
    } catch {
      window.alert('Failed to add label.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!validate()) return;

    const payload = {
      code: form.code.trim() || undefined,
      name: form.name.trim(),
      start_date: form.start_date,
      deadline: form.without_deadline ? undefined : form.deadline,
      without_deadline: form.without_deadline,
      category_id: form.category_id || null,
      department: form.department || undefined,
      client_id: form.client_id || (defaultClientId ? String(defaultClientId) : null),
      summary: form.summary,
      notes: form.notes,
      public_gantt: form.public_gantt,
      public_task_board: form.public_task_board,
      task_approval: form.task_approval,
      is_public: form.is_public,
      member_ids: form.member_ids.map(Number),
      label_ids: form.label_ids.map(Number),
      currency: form.currency,
      budget: form.budget || 0,
      hours_estimate: form.hours_estimate || undefined,
      progress_calc: form.progress_calc || undefined,
      allow_manual_time: form.allow_manual_time,
      enable_miroboard: form.enable_miroboard,
      notify_client: form.notify_client,
      file_url: form.file_url || undefined,
      file_name: form.file_name || undefined,
      status: form.status,
      progress: Number(form.progress) || 0,
    };

    try {
      if (isEdit && id) {
        await updateProject({ id, ...payload }).unwrap();
      } else {
        await createProject(payload).unwrap();
      }
      onSaved?.();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Failed to save project.')
          : 'Failed to save project.';
      setFormError(message);
    }
  };

  const saving = creating || updating;

  return (
    <>
      <form className="form-card project-form-card" onSubmit={(e) => void handleSubmit(e)}>
        <div className="form-section-title">Project Details</div>
        <div className="form-body">
          {formError && <div className="auth-error" style={{ marginBottom: 14 }}>{formError}</div>}

          <div className="form-grid cols-2">
            <div className="form-group">
              <label className="form-label">Short Code</label>
              <input
                className="form-control"
                placeholder="Project unique short code"
                value={form.code}
                onChange={(e) => set('code', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Project Name<span className="req">*</span></label>
              <input
                className={`form-control ${errors.name ? 'is-invalid' : ''}`}
                placeholder="Write a project name"
                value={form.name}
                onChange={(e) => set('name', e.target.value)}
              />
              <FieldError message={errors.name} />
            </div>
            <div className="form-group">
              <label className="form-label">Start Date<span className="req">*</span></label>
              <input
                type="date"
                className={`form-control ${errors.start_date ? 'is-invalid' : ''}`}
                value={form.start_date}
                onChange={(e) => set('start_date', e.target.value)}
              />
              <FieldError message={errors.start_date} />
            </div>
            <div className="form-group">
              <label className="form-label">Deadline{!form.without_deadline && <span className="req">*</span>}</label>
              <div className="deadline-row">
                <input
                  type="date"
                  className={`form-control ${errors.deadline ? 'is-invalid' : ''}`}
                  value={form.deadline}
                  disabled={form.without_deadline}
                  onChange={(e) => set('deadline', e.target.value)}
                />
                <label className="checkbox-inline">
                  <input
                    type="checkbox"
                    checked={form.without_deadline}
                    onChange={(e) => {
                      set('without_deadline', e.target.checked);
                      if (e.target.checked) set('deadline', '');
                    }}
                  />
                  There is no project deadline
                </label>
              </div>
              <FieldError message={errors.deadline} />
            </div>
            <div className="form-group">
              <label className="form-label">Project Category</label>
              <div className="form-inline-add">
                <select
                  className="form-control"
                  value={form.category_id}
                  onChange={(e) => set('category_id', e.target.value)}
                >
                  <option value="">--</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <button type="button" className="btn" onClick={() => setShowCategoryInput((v) => !v)}>Add</button>
              </div>
              {showCategoryInput && (
                <div className="inline-add-row">
                  <input className="form-control" placeholder="Category name" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} />
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleAddCategory()}>Save</button>
                </div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Department</label>
              <select
                className="form-control"
                value={form.department}
                onChange={(e) => set('department', e.target.value)}
              >
                <option value="">Nothing selected</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.name}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Client</label>
              {lockClient ? (
                <input
                  className="form-control"
                  value={(() => {
                    const c = clients.find((x) => String(x.id) === form.client_id);
                    if (!c) return form.client_id ? `Client #${form.client_id}` : '';
                    return c.company_name ? `${c.name} (${c.company_name})` : c.name;
                  })()}
                  readOnly
                  disabled
                />
              ) : (
                <div className="form-inline-add">
                  <select
                    className="form-control"
                    value={form.client_id}
                    onChange={(e) => set('client_id', e.target.value)}
                  >
                    <option value="">--</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}{c.company_name ? ` (${c.company_name})` : ''}</option>
                    ))}
                  </select>
                  <button type="button" className="btn" onClick={() => setClientDrawer(true)}>Add</button>
                </div>
              )}
            </div>
            {isEdit && (
              <>
                <div className="form-group">
                  <label className="form-label">Status</label>
                  <select className="form-control" value={form.status} onChange={(e) => set('status', e.target.value)}>
                    {projectStatuses.map((s) => (
                      <option key={s.id} value={s.name}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Progress %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    className="form-control"
                    value={form.progress}
                    onChange={(e) => set('progress', e.target.value)}
                  />
                </div>
              </>
            )}
          </div>

          <div className="form-grid cols-2" style={{ marginTop: 18 }}>
            <div className="form-group">
              <label className="form-label">Project Summary</label>
              <RichEditor value={form.summary} onChange={(html) => set('summary', html)} />
            </div>
            <div className="form-group">
              <label className="form-label">Notes</label>
              <RichEditor value={form.notes} onChange={(html) => set('notes', html)} />
            </div>
          </div>

          <div className="project-settings-row">
            <RadioEnable label="Public Gantt Chart" value={form.public_gantt} onChange={(v) => set('public_gantt', v)} />
            <RadioEnable label="Public Task Board" value={form.public_task_board} onChange={(v) => set('public_task_board', v)} />
            <RadioEnable
              label="Task needs approval by Admin / Project Admin"
              value={form.task_approval}
              onChange={(v) => set('task_approval', v)}
            />
          </div>

          <div className="form-grid cols-2" style={{ marginTop: 8 }}>
            <div className="form-group">
              <label className="form-label">Label</label>
              <div className="form-inline-add">
                <select
                  className="form-control"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) toggleMulti('label_ids', e.target.value);
                  }}
                >
                  <option value="">Nothing selected</option>
                  {labels.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
                <button type="button" className="btn" onClick={() => setShowLabelInput((v) => !v)}>Add</button>
              </div>
              {form.label_ids.length > 0 && (
                <div className="chip-row">
                  {form.label_ids.map((lid) => {
                    const label = labels.find((l) => String(l.id) === lid);
                    return (
                      <button
                        key={lid}
                        type="button"
                        className="chip"
                        style={{ borderColor: label?.color }}
                        onClick={() => toggleMulti('label_ids', lid)}
                      >
                        {label?.name || lid} ×
                      </button>
                    );
                  })}
                </div>
              )}
              {showLabelInput && (
                <div className="inline-add-row">
                  <input className="form-control" placeholder="Label name" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleAddLabel()}>Save</button>
                </div>
              )}
              <label className="checkbox-inline" style={{ marginTop: 10 }}>
                <input type="checkbox" checked={form.is_public} onChange={(e) => set('is_public', e.target.checked)} />
                Create Public Project
              </label>
            </div>

            <div className="form-group">
              <label className="form-label">Add Project Members<span className="req">*</span></label>
              <select
                className={`form-control ${errors.member_ids ? 'is-invalid' : ''}`}
                value=""
                onChange={(e) => {
                  if (e.target.value) toggleMulti('member_ids', e.target.value);
                }}
              >
                <option value="">Nothing selected</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
              <FieldError message={errors.member_ids} />
              {form.member_ids.length > 0 && (
                <div className="chip-row">
                  {form.member_ids.map((mid) => {
                    const user = users.find((u) => String(u.id) === mid);
                    return (
                      <button key={mid} type="button" className="chip" onClick={() => toggleMulti('member_ids', mid)}>
                        {user?.name || mid} ×
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            className="other-details-toggle"
            onClick={() => setOtherOpen((v) => !v)}
          >
            Other Details <span>{otherOpen ? '▲' : '▼'}</span>
          </button>

          {otherOpen && (
            <div className="other-details-body">
              <div className="form-group">
                <label className="form-label">Add File</label>
                <div className="file-drop-zone" onClick={() => fileInputRef.current?.click()}>
                  {form.file_name ? form.file_name : 'Choose a file'}
                </div>
                <input ref={fileInputRef} type="file" hidden onChange={handleFile} />
                {form.file_url && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ marginTop: 8 }}
                    onClick={() => setForm((f) => ({ ...f, file_url: '', file_name: '' }))}
                  >
                    Remove file
                  </button>
                )}
              </div>

              <div className="form-grid form-grid-3">
                <div className="form-group">
                  <label className="form-label">Currency</label>
                  <select className="form-control" value={form.currency} onChange={(e) => set('currency', e.target.value)}>
                    {currencies.map((c) => (
                      <option key={c.id} value={c.code}>{c.code} ({c.symbol})</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Project Budget</label>
                  <input
                    className="form-control"
                    placeholder="e.g. 10000"
                    value={form.budget}
                    onChange={(e) => set('budget', e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Hours Estimate (In Hours)</label>
                  <input
                    className="form-control"
                    placeholder="e.g. 500"
                    value={form.hours_estimate}
                    onChange={(e) => set('hours_estimate', e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid cols-2">
                <div className="form-group">
                  <label className="form-label">Calculate project progress through</label>
                  <select
                    className="form-control"
                    value={form.progress_calc}
                    onChange={(e) => set('progress_calc', e.target.value)}
                  >
                    {PROGRESS_CALC_OPTIONS.map((o) => (
                      <option key={o.value || 'blank'} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 10, justifyContent: 'flex-end' }}>
                  <label className="checkbox-inline">
                    <input type="checkbox" checked={form.allow_manual_time} onChange={(e) => set('allow_manual_time', e.target.checked)} />
                    Allow manual time logs
                  </label>
                  <label className="checkbox-inline">
                    <input type="checkbox" checked={form.enable_miroboard} onChange={(e) => set('enable_miroboard', e.target.checked)} />
                    Enable Miroboard
                  </label>
                </div>
              </div>

              <label className="checkbox-inline">
                <input type="checkbox" checked={form.notify_client} onChange={(e) => set('notify_client', e.target.checked)} />
                Send task notification to client
              </label>
            </div>
          )}
        </div>

        <div className="form-footer">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <IconCheck size={16} /> Save
          </button>
          <button type="button" className="btn btn-ghost link-cancel" onClick={onClose} disabled={saving}>
            Cancel
          </button>
        </div>
      </form>

      <SlideOver open={clientDrawer} onClose={() => setClientDrawer(false)} title="Add Client">
        <ClientForm
          onClose={async () => {
            const result = await refetchClients();
            const latest = [...(result.data || [])].sort((a, b) => b.id - a.id)[0];
            if (latest) set('client_id', String(latest.id));
            setClientDrawer(false);
          }}
        />
      </SlideOver>
    </>
  );
}
