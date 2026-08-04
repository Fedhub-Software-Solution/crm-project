import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  useCreateEventMutation,
  useGetEventQuery,
  useUpdateEventMutation,
  useGetUsersQuery,
  useGetClientsQuery,
  useGetProjectDepartmentsQuery,
} from '../../shared/api/api';
import { IconCheck } from '../../shared/components/Icons';

interface EventFormProps {
  id?: number;
  onClose: () => void;
  onSaved?: () => void;
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function nowTimeStr() {
  const d = new Date();
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function splitIso(iso?: string | null) {
  if (!iso) return { date: todayStr(), time: nowTimeStr() };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: todayStr(), time: nowTimeStr() };
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return { date, time };
}

function combineLocal(date: string, time: string) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0).toISOString();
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

const COLOR_PRESETS = ['#FF0000', '#F59E0B', '#10B981', '#3B82F6', '#8B5CF6', '#EC4899', '#111827'];

export default function EventForm({ id, onClose, onSaved }: EventFormProps) {
  const isEdit = Boolean(id);
  const [searchParams] = useSearchParams();
  const { data: existing } = useGetEventQuery(id as number, { skip: !id });
  const { data: users = [] } = useGetUsersQuery();
  const { data: clients = [] } = useGetClientsQuery({});
  const { data: departments = [] } = useGetProjectDepartmentsQuery();
  const [createEvent, { isLoading: creating }] = useCreateEventMutation();
  const [updateEvent, { isLoading: updating }] = useUpdateEventMutation();
  const saving = creating || updating;

  const prefillDate = searchParams.get('date') || todayStr();

  const [name, setName] = useState('');
  const [labelColor, setLabelColor] = useState('#FF0000');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(prefillDate);
  const [startTime, setStartTime] = useState(nowTimeStr());
  const [endDate, setEndDate] = useState(prefillDate);
  const [endTime, setEndTime] = useState(nowTimeStr());
  const [departmentId, setDepartmentId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [clientId, setClientId] = useState('');
  const [hostId, setHostId] = useState('');
  const [status, setStatus] = useState('Pending');
  const [sendReminder, setSendReminder] = useState(false);
  const [eventLink, setEventLink] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const editorRef = useRef<HTMLDivElement>(null);
  const hydrated = useRef(false);

  useEffect(() => {
    if (!existing || hydrated.current) return;
    hydrated.current = true;
    setName(existing.name || '');
    setLabelColor(existing.label_color || '#FF0000');
    setLocation(existing.location || '');
    setDescription(existing.description || '');
    const s = splitIso(existing.starts_at);
    const e = splitIso(existing.ends_at);
    setStartDate(s.date);
    setStartTime(s.time);
    setEndDate(e.date);
    setEndTime(e.time);
    setDepartmentId(existing.department_id ? String(existing.department_id) : '');
    setEmployeeId(existing.employee_id ? String(existing.employee_id) : '');
    setClientId(existing.client_id ? String(existing.client_id) : '');
    setHostId(existing.host_id ? String(existing.host_id) : '');
    setStatus(existing.status || 'Pending');
    setSendReminder(Boolean(existing.send_reminder));
    setEventLink(existing.event_link || '');
    setFileName(existing.file_name || '');
    setFileUrl(existing.file_url || '');
    if (editorRef.current) editorRef.current.innerHTML = existing.description || '';
  }, [existing]);

  const runCmd = (cmd: string, val?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, val);
    setDescription(editorRef.current?.innerHTML || '');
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

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'Event name is required';
    if (!location.trim()) next.location = 'Location is required';
    if (!startDate || !startTime) next.start = 'Start date/time is required';
    if (!endDate || !endTime) next.end = 'End date/time is required';
    if (!employeeId) next.employee_id = 'Employee is required';
    if (!clientId) next.client_id = 'Client is required';
    const starts = combineLocal(startDate, startTime);
    const ends = combineLocal(endDate, endTime);
    if (new Date(ends).getTime() < new Date(starts).getTime()) next.end = 'End must be after start';
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length) return;

    const payload = {
      name: name.trim(),
      label_color: labelColor,
      location: location.trim(),
      description: editorRef.current?.innerHTML || description,
      starts_at: starts,
      ends_at: ends,
      department_id: departmentId || null,
      employee_id: employeeId,
      client_id: clientId,
      host_id: hostId || null,
      status,
      send_reminder: sendReminder,
      event_link: eventLink.trim(),
      file_name: fileName || null,
      file_url: fileUrl || null,
    };

    try {
      if (isEdit && id) await updateEvent({ id, ...payload }).unwrap();
      else await createEvent(payload).unwrap();
      onSaved?.();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save event.')
          : 'Could not save event.';
      setFormError(message);
    }
  };

  return (
    <form className="form-card proposal-form" onSubmit={(e) => void onSubmit(e)} noValidate>
      <div className="form-section-title">Event Details</div>
      <div className="form-body">
        {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

        <div className="proposal-form-grid proposal-form-grid-3">
          <div className="form-group">
            <label className="form-label">Event Name<span className="req">*</span></label>
            <input
              className={`form-control ${errors.name ? 'is-invalid' : ''}`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Client kickoff meeting"
            />
            {errors.name && <div className="field-error">{errors.name}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Label Color<span className="req">*</span></label>
            <div className="event-color-row">
              <input
                className="form-control"
                value={labelColor}
                onChange={(e) => setLabelColor(e.target.value)}
                placeholder="#FF0000"
              />
              <input
                type="color"
                className="event-color-picker"
                value={/^#[0-9A-Fa-f]{6}$/.test(labelColor) ? labelColor : '#FF0000'}
                onChange={(e) => setLabelColor(e.target.value.toUpperCase())}
                title="Pick color"
              />
              <span className="event-color-swatch" style={{ background: labelColor }} aria-hidden />
            </div>
            <div className="event-color-presets">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`event-color-preset${labelColor.toUpperCase() === c ? ' active' : ''}`}
                  style={{ background: c }}
                  onClick={() => setLabelColor(c)}
                  aria-label={c}
                />
              ))}
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Where<span className="req">*</span></label>
            <input
              className={`form-control ${errors.location ? 'is-invalid' : ''}`}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Conference Room A / Zoom"
            />
            {errors.location && <div className="field-error">{errors.location}</div>}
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
              <button type="button" onClick={() => runCmd('createLink', window.prompt('URL') || undefined)}>Link</button>
            </div>
            <div
              ref={editorRef}
              className="rich-editor-body"
              contentEditable
              role="textbox"
              aria-multiline="true"
              data-placeholder="Write event description…"
              onInput={() => setDescription(editorRef.current?.innerHTML || '')}
              suppressContentEditableWarning
            />
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-4">
          <div className="form-group">
            <label className="form-label">Starts On Date<span className="req">*</span></label>
            <input
              type="date"
              className={`form-control ${errors.start ? 'is-invalid' : ''}`}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Starts On Time<span className="req">*</span></label>
            <input
              type="time"
              className={`form-control ${errors.start ? 'is-invalid' : ''}`}
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
            {errors.start && <div className="field-error">{errors.start}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Ends On Date<span className="req">*</span></label>
            <input
              type="date"
              className={`form-control ${errors.end ? 'is-invalid' : ''}`}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Ends On Time<span className="req">*</span></label>
            <input
              type="time"
              className={`form-control ${errors.end ? 'is-invalid' : ''}`}
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
            {errors.end && <div className="field-error">{errors.end}</div>}
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-1">
          <div className="form-group">
            <label className="form-label">Department</label>
            <select className="form-control" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              <option value="">Nothing selected</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-2">
          <div className="form-group">
            <label className="form-label">Select Employee<span className="req">*</span></label>
            <select
              className={`form-control ${errors.employee_id ? 'is-invalid' : ''}`}
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
            >
              <option value="">Nothing selected</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}{u.designation ? ` — ${u.designation}` : ''}
                </option>
              ))}
            </select>
            {errors.employee_id && <div className="field-error">{errors.employee_id}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Select Client<span className="req">*</span></label>
            <select
              className={`form-control ${errors.client_id ? 'is-invalid' : ''}`}
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
            >
              <option value="">Nothing selected</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.company_name || c.name}</option>
              ))}
            </select>
            {errors.client_id && <div className="field-error">{errors.client_id}</div>}
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-2">
          <div className="form-group">
            <label className="form-label">Host</label>
            <select className="form-control" value={hostId} onChange={(e) => setHostId(e.target.value)}>
              <option value="">--</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Status</label>
            <div className="select-with-dot">
              <span
                className={`status-dot status-dot-${status.toLowerCase()}`}
                aria-hidden
              />
              <select className="form-control" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="Pending">Pending</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>
        </div>

        <div className="proposal-form-grid proposal-form-grid-2">
          <div className="form-group" style={{ justifyContent: 'flex-end', paddingTop: 28 }}>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={sendReminder}
                onChange={(e) => setSendReminder(e.target.checked)}
              />
              Send Reminder
            </label>
          </div>
          <div className="form-group">
            <label className="form-label">Event Link</label>
            <input
              className="form-control"
              value={eventLink}
              onChange={(e) => setEventLink(e.target.value)}
              placeholder="e.g. https://www.example.com"
            />
          </div>
        </div>

        <div className="form-group proposal-form-full">
          <label className="form-label">Add File</label>
          <label className="file-dropzone">
            <input type="file" hidden onChange={(e) => void onFile(e)} />
            {fileName || 'Choose a file'}
          </label>
          {fileName && (
            <button
              type="button"
              className="btn-link"
              style={{ marginTop: 8, alignSelf: 'flex-start' }}
              onClick={() => { setFileName(''); setFileUrl(''); }}
            >
              Remove file
            </button>
          )}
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
