import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import { money, fmtDate } from '../../shared/components/common';
import { IconEdit, IconTrash } from '../../shared/components/Icons';
import {
  useGetCreditNoteQuery,
  useDeleteCreditNoteMutation,
} from '../../shared/api/api';

const STATUS_CLASS: Record<string, string> = {
  open: 'proposal-status-waiting',
  closed: 'proposal-status-canceled',
  paid: 'proposal-status-accepted',
};

export default function CreditNoteDetail() {
  const { id } = useParams<{ id: string }>();
  const noteId = Number(id);
  const navigate = useNavigate();
  const { data: note, isLoading, isError } = useGetCreditNoteQuery(noteId, { skip: !noteId });
  const [deleteNote] = useDeleteCreditNoteMutation();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!noteId) navigate('/finance/credit-notes', { replace: true });
  }, [noteId, navigate]);

  if (!noteId) return null;
  if (isLoading) return <div className="page-loading">Loading credit note…</div>;
  if (isError || !note) return <div className="page-loading">Credit note not found.</div>;

  const status = String(note.status || 'Open');
  const statusCls = STATUS_CLASS[status.toLowerCase()] || '';

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteNote(noteId).unwrap();
      navigate('/finance/credit-notes');
    } catch {
      window.alert('Failed to delete credit note.');
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  const rows = [
    { label: 'Credit Note', value: note.credit_note_no },
    {
      label: 'Invoice',
      value: note.invoice_id ? (
        <button
          type="button"
          className="cell-link"
          onClick={() => navigate(`/finance/invoices/${note.invoice_id}`)}
        >
          {note.invoice_no || '--'}
        </button>
      ) : (
        '--'
      ),
    },
    { label: 'Name', value: note.name || note.client_name || '--' },
    { label: 'Client', value: note.client_name || '--' },
    { label: 'Total', value: money(note.total, note.currency) },
    { label: 'Credit Note Date', value: fmtDate(note.credit_note_date) },
    { label: 'Reason', value: note.reason || '--' },
    {
      label: 'Status',
      value: <span className={`proposal-status ${statusCls}`}>{status}</span>,
    },
    { label: 'Note', value: note.note || '--' },
  ];

  return (
    <>
      <Header title={note.credit_note_no} breadcrumb={`Credit Note • ${note.credit_note_no}`} />
      <div className="page-body">
        <div className="form-card proposal-form">
          <div className="form-section-title">Credit Note Details</div>
          <div className="form-body">
            <div className="payment-detail-grid">
              {rows.map((row) => (
                <div key={row.label} className="payment-detail-row">
                  <div className="payment-detail-label">{row.label}</div>
                  <div className="payment-detail-value">{row.value}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="form-footer">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate(`/finance/credit-notes/${note.id}/edit`)}
            >
              <IconEdit size={16} /> Edit
            </button>
            <button type="button" className="btn" onClick={() => setDeleteOpen(true)}>
              <IconTrash size={16} /> Delete
            </button>
            <button type="button" className="link-cancel" onClick={() => navigate('/finance/credit-notes')}>
              Cancel
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        loading={deleting}
        onCancel={() => { if (!deleting) setDeleteOpen(false); }}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
