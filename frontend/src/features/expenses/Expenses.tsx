import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import SlideOver from '../../shared/components/SlideOver';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import ExpenseForm from './ExpenseForm';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from '../leads/dateRanges';
import {
  useGetExpensesQuery,
  useDeleteExpenseMutation,
  useUpdateExpenseStatusMutation,
} from '../../shared/api/api';
import { RowActions, Avatar, money, fmtDate } from '../../shared/components/common';
import { IconPlus, IconExport, IconSearch } from '../../shared/components/Icons';
import type { FinanceExpense } from '../../shared/types';

const STATUS_CLASS: Record<string, string> = {
  approved: 'proposal-status-accepted',
  rejected: 'proposal-status-rejected',
  pending: 'proposal-status-waiting',
};

export default function Expenses() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [duration, setDuration] = useState<DurationKey>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<FinanceExpense | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');
  const [expenseDrawer, setExpenseDrawer] = useState<{ mode: 'add' } | { mode: 'edit'; id: number } | null>(null);

  const dateRange = useMemo(
    () => rangeForDuration(duration, customFrom, customTo),
    [duration, customFrom, customTo]
  );

  const queryArgs = useMemo(
    () => ({
      search: search || undefined,
      from: dateRange.from,
      to: dateRange.to,
      status: statusFilter === 'all' ? undefined : statusFilter,
    }),
    [search, dateRange.from, dateRange.to, statusFilter]
  );

  const { data: expenses = [], isLoading, isFetching } = useGetExpensesQuery(queryArgs);
  const [deleteExpense] = useDeleteExpenseMutation();
  const [updateStatus] = useUpdateExpenseStatusMutation();

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteExpense(pendingDelete.id).unwrap();
      setPendingDelete(null);
      setToast('Expense deleted.');
    } catch {
      window.alert('Failed to delete expense.');
    } finally {
      setDeleting(false);
    }
  };

  const handleStatusChange = async (expense: FinanceExpense, status: string) => {
    try {
      await updateStatus({ id: expense.id, status }).unwrap();
      setToast(`Status updated to ${status}.`);
    } catch {
      window.alert('Failed to update status.');
    }
  };

  const handleExport = () => {
    if (!expenses.length) {
      window.alert('No expenses to export for the current filters.');
      return;
    }
    const header = [
      'Id',
      'Item Name',
      'Price',
      'Employee',
      'Purchased From',
      'Purchase Date',
      'Status',
      'Category',
      'Project',
      'Currency',
    ];
    const rows = expenses.map((e) => [
      String(e.id),
      e.item_name,
      String(e.price ?? ''),
      e.employee_name || '',
      e.purchased_from || '',
      fmtDate(e.purchase_date),
      e.status || '',
      e.category_name || '',
      e.project_name || '',
      e.currency || '',
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `expenses-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setToast(`Exported ${expenses.length} expense(s).`);
  };

  const columns = useMemo<MRT_ColumnDef<FinanceExpense>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'Id',
        size: 70,
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<number>()}</span>,
      },
      {
        accessorKey: 'item_name',
        header: 'Item Name',
        Cell: ({ row }) => (
          <button
            type="button"
            className="cell-link"
            onClick={() => navigate(`/finance/expenses/${row.original.id}`)}
          >
            <span className="cell-primary">{row.original.item_name}</span>
          </button>
        ),
      },
      {
        accessorKey: 'price',
        header: 'Price',
        size: 110,
        Cell: ({ row }) => (
          <span className="cell-primary">{money(row.original.price, row.original.currency)}</span>
        ),
      },
      {
        id: 'employee',
        header: 'Employees',
        accessorFn: (row) => row.employee_name,
        Cell: ({ row }) =>
          row.original.employee_name ? (
            <div className="name-cell">
              <Avatar name={row.original.employee_name} url={row.original.employee_avatar} sm />
              <div>
                <div className="cell-primary">{row.original.employee_name}</div>
                {row.original.employee_designation && (
                  <div className="cell-muted">{row.original.employee_designation}</div>
                )}
              </div>
            </div>
          ) : (
            '--'
          ),
      },
      {
        accessorKey: 'purchased_from',
        header: 'Purchased From',
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'purchase_date',
        header: 'Purchase Date',
        size: 120,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        size: 140,
        Cell: ({ row }) => {
          const status = String(row.original.status || 'Pending');
          const cls = STATUS_CLASS[status.toLowerCase()] || '';
          return (
            <select
              className={`toolbar-select expense-status-select ${cls}`}
              value={status}
              onChange={(e) => void handleStatusChange(row.original, e.target.value)}
            >
              <option value="Approved">Approved</option>
              <option value="Pending">Pending</option>
              <option value="Rejected">Rejected</option>
            </select>
          );
        },
      },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        enableSorting: false,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right', sx: { overflow: 'visible' } },
        Cell: ({ row }) => (
          <RowActions
            variant="payment"
            onView={() => navigate(`/finance/expenses/${row.original.id}`)}
            onEdit={() => setExpenseDrawer({ mode: 'edit', id: row.original.id })}
            onDelete={() => setPendingDelete(row.original)}
          />
        ),
      },
    ],
    [navigate]
  );

  return (
    <>
      <Header title="Expenses" breadcrumb="Expenses" />
      {toast && <div className="toast-success">{toast}</div>}
      <div className="page-body">
        <div className="toolbar toolbar-deals">
          <div className="toolbar-field">
            <span className="toolbar-label">Duration</span>
            <select
              className="toolbar-select"
              value={duration}
              onChange={(e) => setDuration(e.target.value as DurationKey)}
            >
              {DURATION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {duration === 'custom' && (
            <div className="toolbar-field toolbar-dates">
              <input
                type="date"
                className="toolbar-select"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="Start date"
              />
              <span className="toolbar-label">to</span>
              <input
                type="date"
                className="toolbar-select"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label="End date"
              />
            </div>
          )}

          <div className="toolbar-field">
            <span className="toolbar-label">Status</span>
            <select
              className="toolbar-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All</option>
              <option value="Approved">Approved</option>
              <option value="Pending">Pending</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>

          <div className="search-box toolbar-search">
            <IconSearch size={16} />
            <input
              placeholder="Start typing to search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={() => setExpenseDrawer({ mode: 'add' })}>
            <IconPlus size={16} /> Add Expense
          </button>
          <button type="button" className="btn" onClick={handleExport}>
            <IconExport size={16} /> Export
          </button>
        </div>

        <DataTable
          columns={columns}
          data={expenses}
          isLoading={isLoading || isFetching}
          enableRowSelection={false}
          getRowId={(row) => String(row.id)}
          tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
        />
      </div>

      <SlideOver
        open={Boolean(expenseDrawer)}
        title={expenseDrawer?.mode === 'edit' ? 'Update Expense' : 'Add Expense'}
        onClose={() => setExpenseDrawer(null)}
      >
        {expenseDrawer && (
          <ExpenseForm
            key={expenseDrawer.mode === 'edit' ? `edit-${expenseDrawer.id}` : 'add'}
            id={expenseDrawer.mode === 'edit' ? expenseDrawer.id : undefined}
            onClose={() => setExpenseDrawer(null)}
            onSaved={() => setExpenseDrawer(null)}
          />
        )}
      </SlideOver>

      <ConfirmDialog
        open={pendingDelete !== null}
        loading={deleting}
        onCancel={() => { if (!deleting) setPendingDelete(null); }}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
