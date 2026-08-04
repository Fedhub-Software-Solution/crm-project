import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import { money, fmtDate } from '../../shared/components/common';
import { IconEdit, IconTrash } from '../../shared/components/Icons';
import {
  useGetPaymentQuery,
  useDeletePaymentMutation,
} from '../../shared/api/api';

export default function PaymentDetail() {
  const { id } = useParams<{ id: string }>();
  const paymentId = Number(id);
  const navigate = useNavigate();
  const { data: payment, isLoading, isError } = useGetPaymentQuery(paymentId, { skip: !paymentId });
  const [deletePayment] = useDeletePaymentMutation();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!paymentId) navigate('/finance/payments', { replace: true });
  }, [paymentId, navigate]);

  if (!paymentId) return null;
  if (isLoading) return <div className="page-loading">Loading payment…</div>;
  if (isError || !payment) return <div className="page-loading">Payment not found.</div>;

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deletePayment(paymentId).unwrap();
      navigate('/finance/payments');
    } catch {
      window.alert('Failed to delete payment.');
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  const rows = [
    { label: 'Amount', value: money(payment.amount, payment.currency) },
    { label: 'Payment On', value: fmtDate(payment.paid_on) },
    {
      label: 'Invoice',
      value: payment.invoice_id ? (
        <button
          type="button"
          className="cell-link"
          onClick={() => navigate(`/finance/invoices/${payment.invoice_id}`)}
        >
          {payment.invoice_no || '--'}
        </button>
      ) : (
        '--'
      ),
    },
    { label: 'Project', value: payment.project_name || '--' },
    { label: 'Bank Account', value: payment.bank_account || '--' },
    { label: 'Transaction Id', value: payment.transaction_id || '--' },
    { label: 'Gateway', value: payment.payment_gateway || '--' },
    {
      label: 'Status',
      value: (
        <span className="proposal-status proposal-status-accepted">
          <span className="badge-dot" style={{ background: 'currentColor', marginRight: 6 }} />
          {payment.status || 'Complete'}
        </span>
      ),
    },
    {
      label: 'Receipt',
      value: payment.receipt_url ? (
        <a href={payment.receipt_url} target="_blank" rel="noreferrer" className="cell-link">
          {payment.receipt_name || 'View receipt'}
        </a>
      ) : (
        '--'
      ),
    },
    { label: 'Remark', value: payment.remark || '--' },
  ];

  return (
    <>
      <Header title="Payment details" breadcrumb={`Payments • #${payment.id}`} />
      <div className="page-body">
        <div className="form-card proposal-form">
          <div className="form-section-title">Payment details</div>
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
              onClick={() => navigate(`/finance/payments/${payment.id}/edit`)}
            >
              <IconEdit size={16} /> Edit
            </button>
            <button type="button" className="btn" onClick={() => setDeleteOpen(true)}>
              <IconTrash size={16} /> Delete
            </button>
            <button type="button" className="link-cancel" onClick={() => navigate('/finance/payments')}>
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
