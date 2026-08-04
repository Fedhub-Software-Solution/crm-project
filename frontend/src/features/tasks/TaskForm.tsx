import { useEffect, useRef, useState } from 'react';
import {
  useGetTaskQuery,
  useCreateTaskMutation,
  useUpdateTaskMutation,
  useGetProjectsQuery,
  useGetUsersQuery,
  useGetTaskStatusesQuery,
  useGetTaskCategoriesQuery,
  useCreateTaskCategoryMutation,
  useGetTaskPrioritiesQuery,
} from '../../shared/api/api';
import { IconCheck } from '../../shared/components/Icons';

interface TaskFormState {
  title: string;
  category_id: string;
  project_id: string;
  start_date: string;
  due_date: string;
  without_due_date: boolean;
  status_id: string;
  assigned_to: string;
  description: string;
  priority: string;
  estimated_minutes: string;
}

type FieldErrors = Partial<Record<string, string>>;

const today = () => new Date().toISOString().slice(0, 10);

const emptyForm = (): TaskFormState => ({
  title: '',
  category_id: '',
  project_id: '',
  start_date: today(),
  due_date: today(),
  without_due_date: false,
  status_id: '',
  assigned_to: '',
  description: '',
  priority: 'Medium',
  estimated_minutes: '0',
});

interface TaskFormProps {
  id?: number;
  onClose?: () => void;
  onSaved?: (opts?: { addMore?: boolean }) => void;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="field-error">{message}</span>;
}

function RichEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (html: string) => void;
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
    <div className="rich-editor rich-editor-lg">
      <div className="rich-toolbar">
        <button type="button" onClick={() => run('bold')}><b>B</b></button>
        <button type="button" onClick={() => run('italic')}><i>I</i></button>
        <button type="button" onClick={() => run('underline')}><u>U</u></button>
        <button type="button" onClick={() => run('strikeThrough')}><s>S</s></button>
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
        data-placeholder="Write task description…"
        onInput={() => onChange(ref.current?.innerHTML || '')}
        suppressContentEditableWarning
      />
    </div>
  );
}

export default function TaskForm({ id, onClose, onSaved }: TaskFormProps) {
  const isEdit = Boolean(id);
  const { data: task } = useGetTaskQuery(id!, { skip: !id });
  const { data: projects = [] } = useGetProjectsQuery({});
  const { data: users = [] } = useGetUsersQuery();
  const { data: categories = [] } = useGetTaskCategoriesQuery();
  const { data: priorities = [] } = useGetTaskPrioritiesQuery();
  const [createCategory] = useCreateTaskCategoryMutation();
  const [createTask, { isLoading: creating }] = useCreateTaskMutation();
  const [updateTask, { isLoading: updating }] = useUpdateTaskMutation();

  const [form, setForm] = useState<TaskFormState>(emptyForm());
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [otherOpen, setOtherOpen] = useState(false);
  const [showCategoryInput, setShowCategoryInput] = useState(false);
  const [newCategory, setNewCategory] = useState('');

  const { data: statuses = [] } = useGetTaskStatusesQuery(
    form.project_id ? { project_id: form.project_id } : undefined
  );

  useEffect(() => {
    if (!task) return;
    setForm({
      title: task.title || '',
      category_id: task.category_id ? String(task.category_id) : '',
      project_id: task.project_id ? String(task.project_id) : '',
      start_date: task.start_date ? task.start_date.slice(0, 10) : today(),
      due_date: task.due_date ? task.due_date.slice(0, 10) : today(),
      without_due_date: Boolean(task.without_due_date),
      status_id: task.status_id ? String(task.status_id) : '',
      assigned_to: task.assigned_to ? String(task.assigned_to) : '',
      description: task.description || '',
      priority: task.priority || 'Medium',
      estimated_minutes: String(task.estimated_minutes ?? 0),
    });
  }, [task]);

  useEffect(() => {
    if (!statuses.length) return;
    if (form.status_id && statuses.some((s) => String(s.id) === form.status_id)) return;
    const incomplete = statuses.find((s) => s.name === 'Incomplete') || statuses[0];
    if (incomplete) setForm((f) => ({ ...f, status_id: String(incomplete.id) }));
  }, [statuses, form.status_id]);

  const set = <K extends keyof TaskFormState>(key: K, value: TaskFormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const validate = () => {
    const next: FieldErrors = {};
    if (!form.title.trim()) next.title = 'Title is required';
    if (!form.start_date) next.start_date = 'Start date is required';
    if (!form.without_due_date && !form.due_date) next.due_date = 'Due date is required';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const payload = () => ({
    title: form.title.trim(),
    category_id: form.category_id || null,
    project_id: form.project_id || null,
    start_date: form.start_date,
    due_date: form.without_due_date ? undefined : form.due_date,
    without_due_date: form.without_due_date,
    status_id: form.status_id || null,
    assigned_to: form.assigned_to || null,
    description: form.description,
    priority: form.priority,
    estimated_minutes: Number(form.estimated_minutes) || 0,
  });

  const handleSubmit = async (addMore = false) => {
    setFormError('');
    if (!validate()) return;
    try {
      if (isEdit && id) {
        await updateTask({ id, ...payload() }).unwrap();
        onSaved?.();
      } else {
        await createTask(payload()).unwrap();
        if (addMore) {
          setForm(emptyForm());
          setErrors({});
          onSaved?.({ addMore: true });
        } else {
          onSaved?.();
        }
      }
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Failed to save task.')
          : 'Failed to save task.';
      setFormError(message);
    }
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

  const saving = creating || updating;

  return (
    <form
      className="detail-card project-form-card"
      onSubmit={(e) => {
        e.preventDefault();
        void handleSubmit(false);
      }}
    >
      <div className="form-section-title">Task Info</div>
      <div className="form-body">
        {formError && <div className="auth-error" style={{ marginBottom: 14 }}>{formError}</div>}

        <div className="form-grid cols-2">
          <div className="form-group">
            <label className="form-label">Title<span className="req">*</span></label>
            <input
              className={`form-control ${errors.title ? 'is-invalid' : ''}`}
              placeholder="Enter a task title"
              value={form.title}
              onChange={(e) => set('title', e.target.value)}
            />
            <FieldError message={errors.title} />
          </div>
          <div className="form-group">
            <label className="form-label">Task category</label>
            <div className="form-inline-add">
              <select className="form-control" value={form.category_id} onChange={(e) => set('category_id', e.target.value)}>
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
        </div>

        <div className="form-group" style={{ marginTop: 8 }}>
          <label className="form-label">Project</label>
          <select
            className="form-control"
            value={form.project_id}
            onChange={(e) => {
              set('project_id', e.target.value);
              set('status_id', '');
            }}
          >
            <option value="">--</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>

        <div className="form-grid form-grid-3" style={{ marginTop: 8 }}>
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
            <label className="form-label">Due Date{!form.without_due_date && <span className="req">*</span>}</label>
            <div className="deadline-row">
              <input
                type="date"
                className={`form-control ${errors.due_date ? 'is-invalid' : ''}`}
                value={form.due_date}
                disabled={form.without_due_date}
                onChange={(e) => set('due_date', e.target.value)}
              />
              <label className="checkbox-inline">
                <input
                  type="checkbox"
                  checked={form.without_due_date}
                  onChange={(e) => {
                    set('without_due_date', e.target.checked);
                    if (e.target.checked) set('due_date', '');
                  }}
                />
                Without Due Date
              </label>
            </div>
            <FieldError message={errors.due_date} />
          </div>
          <div className="form-group">
            <label className="form-label">Status</label>
            <select className="form-control" value={form.status_id} onChange={(e) => set('status_id', e.target.value)}>
              {statuses.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-group" style={{ marginTop: 8 }}>
          <label className="form-label">Assigned To</label>
          <div className="form-inline-add">
            <select className="form-control" value={form.assigned_to} onChange={(e) => set('assigned_to', e.target.value)}>
              <option value="">Nothing selected</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-group" style={{ marginTop: 12 }}>
          <label className="form-label">Description</label>
          <RichEditor value={form.description} onChange={(html) => set('description', html)} />
        </div>

        <button type="button" className="other-details-toggle" onClick={() => setOtherOpen((v) => !v)}>
          Other Details <span>{otherOpen ? '▲' : '▼'}</span>
        </button>

        {otherOpen && (
          <div className="other-details-body">
            <div className="form-grid cols-2">
              <div className="form-group">
                <label className="form-label">Priority</label>
                <select className="form-control" value={form.priority} onChange={(e) => set('priority', e.target.value)}>
                  {priorities.map((p) => (
                    <option key={p.id} value={p.name}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Estimated Minutes</label>
                <input
                  className="form-control"
                  value={form.estimated_minutes}
                  onChange={(e) => set('estimated_minutes', e.target.value)}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="form-footer">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          <IconCheck size={16} /> Save
        </button>
        {!isEdit && (
          <button type="button" className="btn" disabled={saving} onClick={() => void handleSubmit(true)}>
            <IconCheck size={16} /> Save & Add More
          </button>
        )}
        <button type="button" className="btn btn-ghost link-cancel" onClick={onClose} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}
