import { useEffect, useState } from 'react';
import {
  useCreateDealProposalMutation,
  useGetDealProposalQuery,
  useUpdateDealProposalMutation,
} from '../../shared/api/api';
import { IconCheck } from '../../shared/components/Icons';

interface DealProposalFormProps {
  dealId: number;
  proposalId?: number;
  onClose?: () => void;
}

const STATUSES = ['draft', 'sent', 'accepted', 'rejected'] as const;

export default function DealProposalForm({ dealId, proposalId, onClose }: DealProposalFormProps) {
  const isEdit = Boolean(proposalId);
  const { data: existing } = useGetDealProposalQuery(
    { dealId, id: proposalId as number },
    { skip: !proposalId }
  );

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('0');
  const [validTill, setValidTill] = useState('');
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('draft');
  const [details, setDetails] = useState('');
  const [titleError, setTitleError] = useState('');
  const [formError, setFormError] = useState('');

  const [createProposal, { isLoading: creating }] = useCreateDealProposalMutation();
  const [updateProposal, { isLoading: updating }] = useUpdateDealProposalMutation();
  const saving = creating || updating;

  useEffect(() => {
    if (!existing) return;
    setTitle(existing.title || '');
    setAmount(String(existing.amount ?? 0));
    setValidTill(existing.valid_till ? existing.valid_till.slice(0, 10) : '');
    setStatus(
      STATUSES.includes(existing.status as (typeof STATUSES)[number])
        ? (existing.status as (typeof STATUSES)[number])
        : 'draft'
    );
    setDetails(existing.details || '');
  }, [existing]);

  const save = async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setTitleError('Proposal title is required');
      return;
    }
    setTitleError('');
    setFormError('');

    const body = {
      title: trimmed,
      amount: Number(amount) || 0,
      valid_till: validTill || null,
      status,
      details,
    };

    try {
      if (isEdit && proposalId) {
        await updateProposal({ dealId, id: proposalId, ...body }).unwrap();
      } else {
        await createProposal({ dealId, ...body }).unwrap();
      }
      onClose?.();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save proposal.')
          : 'Could not save proposal.';
      setFormError(message);
    }
  };

  return (
    <form
      className="form-card"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      noValidate
    >
      <div className="form-section-title">Proposal Details</div>
      <div className="form-body">
        {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

        <div className="form-grid form-grid-2">
          <div className="form-group">
            <label className="form-label">Proposal Title<span className="req">*</span></label>
            <input
              className={`form-control ${titleError ? 'is-invalid' : ''}`}
              placeholder="Enter proposal title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            {titleError && <span className="field-error">{titleError}</span>}
          </div>

          <div className="form-group">
            <label className="form-label">Amount</label>
            <input
              type="number"
              min="0"
              step="0.01"
              className="form-control"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Valid Till</label>
            <input
              type="date"
              className="form-control"
              value={validTill}
              onChange={(e) => setValidTill(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Status</label>
            <select className="form-control" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-group" style={{ marginTop: 8 }}>
          <label className="form-label">Details</label>
          <textarea
            className="form-control"
            rows={5}
            placeholder="Proposal details…"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
          />
        </div>
      </div>

      <div className="form-footer">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          <IconCheck size={16} /> Save
        </button>
        <button type="button" className="btn btn-ghost link-cancel" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}
