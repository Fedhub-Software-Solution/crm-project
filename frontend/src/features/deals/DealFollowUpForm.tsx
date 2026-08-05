import { useEffect, useState } from 'react';
import {
  useCreateDealFollowUpMutation,
  useGetDealFollowUpQuery,
  useGetDealQuery,
  useUpdateDealFollowUpMutation,
} from '../../shared/api/api';
import { IconCheck } from '../../shared/components/Icons';

interface DealFollowUpFormProps {
  dealId: number;
  followUpId?: number;
  onClose: () => void;
}

export default function DealFollowUpForm({ dealId, followUpId, onClose }: DealFollowUpFormProps) {
  const isEdit = Boolean(followUpId);
  const { data: deal } = useGetDealQuery(dealId);
  const { data: existing, isLoading } = useGetDealFollowUpQuery(
    { dealId, id: followUpId as number },
    { skip: !followUpId }
  );

  const [nextFollowUp, setNextFollowUp] = useState('');
  const [remark, setRemark] = useState('');
  const [status, setStatus] = useState<'pending' | 'completed'>('pending');
  const [error, setError] = useState('');

  const [createFollowUp, { isLoading: creating }] = useCreateDealFollowUpMutation();
  const [updateFollowUp, { isLoading: updating }] = useUpdateDealFollowUpMutation();
  const saving = creating || updating;

  useEffect(() => {
    if (existing) {
      setNextFollowUp(existing.next_follow_up ? existing.next_follow_up.slice(0, 10) : '');
      setRemark(existing.remark || '');
      setStatus(existing.status === 'completed' ? 'completed' : 'pending');
      return;
    }
    if (!isEdit && deal?.next_follow_up) {
      setNextFollowUp(deal.next_follow_up.slice(0, 10));
    }
  }, [existing, isEdit, deal?.next_follow_up]);

  if (isEdit && isLoading) {
    return <div className="page-loading">Loading…</div>;
  }

  const save = async () => {
    if (!nextFollowUp) {
      setError('Next follow up date is required.');
      return;
    }
    setError('');
    const body = { next_follow_up: nextFollowUp, remark: remark.trim() || undefined, status };

    try {
      if (isEdit && followUpId) {
        await updateFollowUp({ dealId, id: followUpId, ...body }).unwrap();
      } else {
        await createFollowUp({ dealId, ...body }).unwrap();
      }
      onClose();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save follow up.')
          : 'Could not save follow up.';
      setError(message);
    }
  };

  return (
    <form
      className="form-card"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="form-section-title">{isEdit ? 'Update Follow Up' : 'Add Follow Up'}</div>
      <div className="form-body">
        {error && <div className="form-error">{error}</div>}

        <div className="form-group">
          <label className="form-label">Deal Name</label>
          <input className="form-control" value={deal?.name || ''} readOnly />
        </div>

        <div className="form-group">
          <label className="form-label">Next Follow Up <span className="req">*</span></label>
          <input
            type="date"
            className="form-control"
            value={nextFollowUp}
            onChange={(e) => setNextFollowUp(e.target.value)}
            required
          />
        </div>

        <div className="form-group">
          <label className="form-label">Remark</label>
          <textarea
            className="form-control"
            rows={4}
            placeholder="Add follow up notes…"
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
          />
        </div>

        {isEdit && (
          <div className="form-group">
            <label className="form-label">Status</label>
            <select
              className="form-control"
              value={status}
              onChange={(e) => setStatus(e.target.value as 'pending' | 'completed')}
            >
              <option value="pending">Pending</option>
              <option value="completed">Completed</option>
            </select>
          </div>
        )}
      </div>

      <div className="form-footer">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          <IconCheck size={16} /> Save
        </button>
        <button type="button" className="btn btn-ghost link-cancel" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
