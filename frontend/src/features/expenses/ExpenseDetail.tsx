import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import { Avatar, money, fmtDate } from '../../shared/components/common';
import { IconEdit, IconTrash } from '../../shared/components/Icons';
import {
  useGetExpenseQuery,
  useDeleteExpenseMutation,
} from '../../shared/api/api';

const STATUS_CLASS: Record<string, string> = {
  approved: 'proposal-status-accepted',
  rejected: 'proposal-status-rejected',
  pending: 'proposal-status-waiting',
};

function stripHtml(html?: string | null) {
  if (!html) return '';
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export default function ExpenseDetail() {
  const { id } = useParams<{ id: string }>();
  const expenseId = Number(id);
  const navigate = useNavigate();
  const { data: expense, isLoading, isError } = useGetExpenseQuery(expenseId, { skip: !expenseId });
  const [deleteExpense] = useDeleteExpenseMutation();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!expenseId) navigate('/finance/expenses', { replace: true });
  }, [expenseId, navigate]);

  if (!expenseId) return null;
  if (isLoading) return <div className="page-loading">Loading expense…</div>;
  if (isError || !expense) return <div className="page-loading">Expense not found.</div>;

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteExpense(expenseId).unwrap();
      navigate('/finance/expenses');
    } catch {
      window.alert('Failed to delete expense.');
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  const status = String(expense.status || 'Pending');
  const statusCls = STATUS_CLASS[status.toLowerCase()] || '';
  const descriptionText = stripHtml(expense.description);

  const rows = [
    { label: 'Item Name', value: expense.item_name },
    { label: 'Category', value: expense.category_name || '--' },
    { label: 'Price', value: money(expense.price, expense.currency) },
    { label: 'Purchase Date', value: fmtDate(expense.purchase_date) },
    { label: 'Purchased From', value: expense.purchased_from || '--' },
    { label: 'Project', value: expense.project_name || '--' },
    { label: 'Bank Account', value: expense.bank_account || '--' },
    {
      label: 'Bill',
      value: expense.bill_url ? (
        <a href={expense.bill_url} target="_blank" rel="noreferrer" className="cell-link">
          {expense.bill_name || 'View bill'}
        </a>
      ) : (
        '--'
      ),
    },
    {
      label: 'Employee',
      value: expense.employee_name ? (
        <div className="name-cell">
          <Avatar name={expense.employee_name} url={expense.employee_avatar} sm />
          <div>
            <div className="cell-primary">{expense.employee_name}</div>
            {expense.employee_designation && (
              <div className="cell-muted">{expense.employee_designation}</div>
            )}
          </div>
        </div>
      ) : (
        '--'
      ),
    },
    { label: 'Description', value: descriptionText || '--' },
    {
      label: 'Status',
      value: (
        <span className={`proposal-status ${statusCls}`}>
          <span className="badge-dot" style={{ background: 'currentColor', marginRight: 6 }} />
          {status}
        </span>
      ),
    },
    { label: 'Approved By', value: expense.approved_by_name || '--' },
  ];

  return (
    <>
      <Header title="Expenses Details" breadcrumb={`Expenses • #${expense.id}`} />
      <div className="page-body">
        <div className="form-card proposal-form">
          <div className="form-section-title">Expenses Details</div>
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
              onClick={() => navigate(`/finance/expenses/${expense.id}/edit`)}
            >
              <IconEdit size={16} /> Edit
            </button>
            <button type="button" className="btn" onClick={() => setDeleteOpen(true)}>
              <IconTrash size={16} /> Delete
            </button>
            <button type="button" className="link-cancel" onClick={() => navigate('/finance/expenses')}>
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
