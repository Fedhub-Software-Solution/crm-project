import { useEffect, useMemo, useRef, useState } from 'react';
import {
  useGetContractQuery,
  useCreateContractMutation,
  useUpdateContractMutation,
  useGetClientsQuery,
  useGetContractTypesQuery,
  useCreateContractTypeMutation,
  useGetNextContractNumberQuery,
  useGetProjectsQuery,
  useGetCurrenciesQuery,
  useGetCountriesQuery,
} from '../../shared/api/api';
import SlideOver from '../../shared/components/SlideOver';
import ClientForm from '../clients/ClientForm';
import { IconCheck } from '../../shared/components/Icons';
import type { Client } from '../../shared/types';

interface ContractFormState {
  contract_suffix: string;
  subject: string;
  client_id: string | number;
  project_id: string | number;
  amount: string;
  currency: string;
  contract_type: string;
  start_date: string;
  end_date: string;
  without_due_date: boolean;
  content: string;
  client_mobile: string;
  client_office_phone: string;
  client_city: string;
  client_state: string;
  client_country: string;
  client_postal_code: string;
  client_alternate_address: string;
  notes: string;
}

type FieldErrors = Partial<Record<string, string>>;

const emptyForm = (defaults?: Partial<ContractFormState>): ContractFormState => ({
  contract_suffix: '',
  subject: '',
  client_id: '',
  project_id: '',
  amount: '',
  currency: 'USD',
  contract_type: '',
  start_date: '',
  end_date: '',
  without_due_date: false,
  content: '',
  client_mobile: '',
  client_office_phone: '',
  client_city: '',
  client_state: '',
  client_country: '',
  client_postal_code: '',
  client_alternate_address: '',
  notes: '',
  ...defaults,
});

interface ContractFormProps {
  id?: number;
  onClose?: () => void;
  onSaved?: (contractId?: number) => void;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="field-error">{message}</span>;
}

function stripHtml(html: string) {
  const el = document.createElement('div');
  el.innerHTML = html;
  return (el.textContent || el.innerText || '').trim();
}

function clientSnapshot(client: Client): Partial<ContractFormState> {
  return {
    client_mobile: client.mobile || '',
    client_office_phone: client.office_phone || '',
    client_city: client.city || '',
    client_state: client.state || '',
    client_country: client.country || '',
    client_postal_code: client.postal_code || '',
    client_alternate_address: client.shipping_address || client.address || '',
  };
}

export default function ContractForm({ id, onClose, onSaved }: ContractFormProps) {
  const isEdit = Boolean(id);
  const { data: contract } = useGetContractQuery(id!, { skip: !id });
  const { data: clients = [], refetch: refetchClients } = useGetClientsQuery({});
  const { data: types = [] } = useGetContractTypesQuery();
  const { data: currencies = [] } = useGetCurrenciesQuery();
  const { data: countries = [] } = useGetCountriesQuery();
  const { data: nextNumber } = useGetNextContractNumberQuery(undefined, { skip: isEdit });
  const [createContract, { isLoading: creating }] = useCreateContractMutation();
  const [updateContract, { isLoading: updating }] = useUpdateContractMutation();
  const [createType] = useCreateContractTypeMutation();

  const [form, setForm] = useState<ContractFormState>(emptyForm());
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [newType, setNewType] = useState('');
  const [showTypeInput, setShowTypeInput] = useState(false);
  const [clientDrawer, setClientDrawer] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const skipClientAutofillRef = useRef(false);

  const clientIdNum = form.client_id ? Number(form.client_id) : 0;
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
    setForm((f) => ({ ...f, contract_suffix: nextNumber.suffix }));
  }, [isEdit, nextNumber]);

  useEffect(() => {
    if (!contract || !isEdit) return;
    const suffix = contract.contract_no.replace(/^CONT#/i, '');
    setForm(
      emptyForm({
        contract_suffix: suffix,
        subject: contract.subject,
        client_id: contract.client_id || '',
        project_id: contract.project_id || '',
        amount: String(contract.amount ?? ''),
        currency: contract.currency || 'USD',
        contract_type: contract.contract_type || '',
        start_date: contract.start_date ? contract.start_date.slice(0, 10) : '',
        end_date: contract.end_date ? contract.end_date.slice(0, 10) : '',
        without_due_date: Boolean(contract.without_due_date),
        content: contract.content || '',
        client_mobile: contract.client_mobile || '',
        client_office_phone: contract.client_office_phone || '',
        client_city: contract.client_city || '',
        client_state: contract.client_state || '',
        client_country: contract.client_country || '',
        client_postal_code: contract.client_postal_code || '',
        client_alternate_address: contract.client_alternate_address || '',
        notes: contract.notes || '',
      })
    );
    if (editorRef.current) editorRef.current.innerHTML = contract.content || '';
    skipClientAutofillRef.current = true;
  }, [contract, isEdit]);

  useEffect(() => {
    if (!form.client_id) return;
    if (skipClientAutofillRef.current) {
      skipClientAutofillRef.current = false;
      return;
    }
    const client = clients.find((c) => String(c.id) === String(form.client_id));
    if (!client) return;
    setForm((f) => ({ ...f, ...clientSnapshot(client), project_id: '' }));
  }, [form.client_id, clients]);

  const set = <K extends keyof ContractFormState>(key: K, value: ContractFormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const runCmd = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    set('content', editorRef.current?.innerHTML || '');
  };

  const validate = () => {
    const next: FieldErrors = {};
    if (!form.contract_suffix.trim()) next.contract_suffix = 'Contract number is required';
    if (!form.subject.trim()) next.subject = 'Subject is required';
    if (!form.start_date) next.start_date = 'Start date is required';
    if (!form.contract_type) next.contract_type = 'Contract type is required';
    if (!form.amount.trim()) next.amount = 'Contract value is required';
    if (!form.client_id || !Number(form.client_id)) next.client_id = 'Client is required';
    setErrors(next);
    const valid = Object.keys(next).length === 0;
    if (!valid) {
      setFormError('Please complete all required fields marked with *.');
      window.setTimeout(() => {
        document.querySelector('.form-control.is-invalid, .field-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 0);
    }
    return valid;
  };

  const buildBody = () => {
    const suffix = form.contract_suffix.replace(/\D/g, '').padStart(3, '0');
    const selectedProject = projects.find((p) => String(p.id) === String(form.project_id));
    const clientId = Number(form.client_id);
    const projectId = form.project_id ? Number(form.project_id) : null;
    return {
      contract_no: `CONT#${suffix}`,
      subject: form.subject.trim(),
      client_id: clientId,
      project_id: projectId,
      project_name: selectedProject?.name,
      amount: Number(form.amount) || 0,
      currency: form.currency,
      contract_type: form.contract_type,
      start_date: form.start_date,
      end_date: form.without_due_date ? undefined : (form.end_date || undefined),
      without_due_date: form.without_due_date,
      content: editorRef.current?.innerHTML || form.content || undefined,
      client_mobile: form.client_mobile.trim() || undefined,
      client_office_phone: form.client_office_phone.trim() || undefined,
      client_city: form.client_city.trim() || undefined,
      client_state: form.client_state.trim() || undefined,
      client_country: form.client_country.trim() || undefined,
      client_postal_code: form.client_postal_code.trim() || undefined,
      client_alternate_address: form.client_alternate_address.trim() || undefined,
      notes: form.notes.trim() || undefined,
    };
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!validate()) return;

    const body = buildBody();

    try {
      if (isEdit && id) {
        const saved = await updateContract({ id, ...body }).unwrap();
        onSaved?.(saved.id);
        onClose?.();
      } else {
        const saved = await createContract(body).unwrap();
        onSaved?.(saved.id);
        onClose?.();
      }
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Failed to save contract.')
          : 'Failed to save contract.';
      setFormError(message);
    }
  };

  const addType = async () => {
    const name = newType.trim();
    if (!name) return;
    try {
      const created = await createType({ name }).unwrap();
      set('contract_type', created.name);
      setNewType('');
      setShowTypeInput(false);
    } catch {
      window.alert('Failed to add contract type.');
    }
  };

  const saving = creating || updating;

  return (
    <>
      <form
        className="form-card"
        onSubmit={(e) => void submit(e)}
        noValidate
      >
        <div className="form-section-title">Contract Details</div>
        <div className="form-body">
          {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

          <div className="form-grid form-grid-2">
            <div className="form-group">
              <label className="form-label">Contract Number<span className="req">*</span></label>
              <div className="input-prefix-group">
                <span className="input-prefix">CONT#</span>
                <input
                  className={`form-control ${errors.contract_suffix ? 'is-invalid' : ''}`}
                  value={form.contract_suffix}
                  onChange={(e) => set('contract_suffix', e.target.value.replace(/\D/g, ''))}
                  placeholder="009"
                  inputMode="numeric"
                />
              </div>
              <FieldError message={errors.contract_suffix} />
            </div>

            <div className="form-group">
              <label className="form-label">Subject<span className="req">*</span></label>
              <input
                className={`form-control ${errors.subject ? 'is-invalid' : ''}`}
                value={form.subject}
                onChange={(e) => set('subject', e.target.value)}
              />
              <FieldError message={errors.subject} />
            </div>
          </div>

          <div className="form-grid" style={{ marginTop: 4 }}>
            <div className="form-group">
              <label className="form-label">Client<span className="req">*</span></label>
              <div className="form-inline-add">
                <select
                  className={`form-control ${errors.client_id ? 'is-invalid' : ''}`}
                  value={form.client_id}
                  onChange={(e) => set('client_id', e.target.value)}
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
              <FieldError message={errors.client_id} />
            </div>

            <div className="form-group">
              <label className="form-label">Project</label>
              <select
                className="form-control"
                value={form.project_id}
                onChange={(e) => set('project_id', e.target.value)}
                disabled={!form.client_id}
              >
                <option value="">--</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              {!form.client_id && <span className="form-hint">Select a client to load projects.</span>}
            </div>
          </div>

          <div className="form-group full" style={{ marginTop: 8 }}>
            <label className="form-label">Description</label>
            <div className="rich-editor rich-editor-lg">
              <div className="rich-toolbar">
                <button type="button" title="Bold" onClick={() => runCmd('bold')}><b>B</b></button>
                <button type="button" title="Italic" onClick={() => runCmd('italic')}><i>I</i></button>
                <button type="button" title="Underline" onClick={() => runCmd('underline')}><u>U</u></button>
                <button type="button" title="Strikethrough" onClick={() => runCmd('strikeThrough')}><s>S</s></button>
                <span className="rich-toolbar-sep" />
                <button type="button" title="Bullet list" onClick={() => runCmd('insertUnorderedList')}>• List</button>
                <button type="button" title="Numbered list" onClick={() => runCmd('insertOrderedList')}>1. List</button>
                <span className="rich-toolbar-sep" />
                <button type="button" title="Align left" onClick={() => runCmd('justifyLeft')}>Left</button>
                <button type="button" title="Align center" onClick={() => runCmd('justifyCenter')}>Center</button>
                <button type="button" title="Align right" onClick={() => runCmd('justifyRight')}>Right</button>
                <span className="rich-toolbar-sep" />
                <button
                  type="button"
                  title="Insert link"
                  onClick={() => {
                    const url = window.prompt('Enter URL');
                    if (url) runCmd('createLink', url);
                  }}
                >
                  Link
                </button>
                <button
                  type="button"
                  title="Clear formatting"
                  onClick={() => {
                    if (!editorRef.current) return;
                    editorRef.current.innerText = stripHtml(editorRef.current.innerHTML);
                    set('content', editorRef.current.innerHTML);
                  }}
                >
                  Clear
                </button>
              </div>
              <div
                ref={editorRef}
                className="rich-editor-body"
                contentEditable
                role="textbox"
                aria-multiline="true"
                data-placeholder="Write contract description…"
                onInput={() => set('content', editorRef.current?.innerHTML || '')}
                suppressContentEditableWarning
              />
            </div>
          </div>

          <div className="form-grid form-grid-4" style={{ marginTop: 8 }}>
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
              <label className="form-label">End Date</label>
              <input
                type="date"
                className="form-control"
                value={form.end_date}
                onChange={(e) => set('end_date', e.target.value)}
                disabled={form.without_due_date}
              />
            </div>

            <div className="form-group" style={{ justifyContent: 'flex-end' }}>
              <label className="form-checkbox" style={{ marginTop: 28 }}>
                <input
                  type="checkbox"
                  checked={form.without_due_date}
                  onChange={(e) => {
                    set('without_due_date', e.target.checked);
                    if (e.target.checked) set('end_date', '');
                  }}
                />
                Without Due Date
              </label>
            </div>

            <div className="form-group">
              <label className="form-label">Contract Type<span className="req">*</span></label>
              <div className="form-inline-add">
                <select
                  className={`form-control ${errors.contract_type ? 'is-invalid' : ''}`}
                  value={form.contract_type}
                  onChange={(e) => set('contract_type', e.target.value)}
                >
                  <option value="">--</option>
                  {types.map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}
                </select>
                <button type="button" className="btn" onClick={() => setShowTypeInput((o) => !o)}>Add</button>
              </div>
              {showTypeInput && (
                <div className="form-inline-add" style={{ marginTop: 8 }}>
                  <input className="form-control" placeholder="New contract type" value={newType} onChange={(e) => setNewType(e.target.value)} />
                  <button type="button" className="btn btn-primary" onClick={() => void addType()}>Save</button>
                </div>
              )}
              <FieldError message={errors.contract_type} />
            </div>
          </div>

          <div className="form-grid form-grid-2" style={{ marginTop: 4 }}>
            <div className="form-group">
              <label className="form-label">
                Contract Value<span className="req">*</span>
                <span className="form-hint" title="Total contract amount"> ?</span>
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                className={`form-control ${errors.amount ? 'is-invalid' : ''}`}
                value={form.amount}
                onChange={(e) => set('amount', e.target.value)}
              />
              <FieldError message={errors.amount} />
            </div>

            <div className="form-group">
              <label className="form-label">Currency</label>
              <select className="form-control" value={form.currency} onChange={(e) => set('currency', e.target.value)}>
                {currencies.map((c) => (
                  <option key={c.id} value={c.code}>{c.code} ({c.symbol})</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="form-section-title">Client Details</div>
        <div className="form-body">
          <div className="form-grid form-grid-2">
            <div className="form-group">
              <label className="form-label">Cell</label>
              <input className="form-control" value={form.client_mobile} onChange={(e) => set('client_mobile', e.target.value)} />
            </div>

            <div className="form-group">
              <label className="form-label">Office Phone Number</label>
              <input
                className="form-control"
                placeholder="e.g. +19876543"
                value={form.client_office_phone}
                onChange={(e) => set('client_office_phone', e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid form-grid-4" style={{ marginTop: 4 }}>
            <div className="form-group">
              <label className="form-label">City</label>
              <input
                className="form-control"
                placeholder="e.g. New York, Jaipur, Dubai"
                value={form.client_city}
                onChange={(e) => set('client_city', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">State</label>
              <input
                className="form-control"
                placeholder="e.g. California, Rajasthan, Dubai"
                value={form.client_state}
                onChange={(e) => set('client_state', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Country</label>
              <select className="form-control" value={form.client_country} onChange={(e) => set('client_country', e.target.value)}>
                <option value="">--</option>
                {countries.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Postal code</label>
              <input
                className="form-control"
                placeholder="e.g. 90250"
                value={form.client_postal_code}
                onChange={(e) => set('client_postal_code', e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid form-grid-2" style={{ marginTop: 4 }}>
            <div className="form-group">
              <label className="form-label">Alternate Address</label>
              <textarea
                className="form-control"
                rows={4}
                placeholder="e.g. 132, My Street, Kingston, New York 12401"
                value={form.client_alternate_address}
                onChange={(e) => set('client_alternate_address', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Notes</label>
              <textarea
                className="form-control"
                rows={4}
                value={form.notes}
                onChange={(e) => set('notes', e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="form-footer">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <IconCheck size={16} /> {saving ? 'Saving…' : 'Save'}
          </button>
          <button type="button" className="btn btn-ghost link-cancel" onClick={onClose}>Cancel</button>
        </div>
      </form>

      <SlideOver open={clientDrawer} title="Add Client" onClose={() => setClientDrawer(false)}>
        <ClientForm
          onClose={async () => {
            const result = await refetchClients();
            const latest = [...(result.data || [])].sort((a, b) => b.id - a.id)[0];
            if (latest) {
              setForm((f) => ({ ...f, client_id: latest.id, ...clientSnapshot(latest) }));
            }
            setClientDrawer(false);
          }}
        />
      </SlideOver>
    </>
  );
}
