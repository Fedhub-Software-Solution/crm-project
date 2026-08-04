import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import {
  useGetBankAccountsQuery,
  useDeleteBankAccountMutation,
  useUpdateBankAccountStatusMutation,
} from '../../shared/api/api';
import { RowActions, money } from '../../shared/components/common';
import { IconPlus, IconExport, IconSearch, IconFile } from '../../shared/components/Icons';
import type { BankAccount } from '../../shared/types';

const STATUS_CLASS: Record<string, string> = {
  active: 'proposal-status-accepted',
  inactive: 'proposal-status-canceled',
};

function accountLabel(a: BankAccount) {
  return a.type === 'cash' ? a.bank_name || 'Cash' : a.bank_name;
}

export default function BankAccounts() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<BankAccount | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');

  const queryArgs = useMemo(
    () => ({
      search: search || undefined,
      type: typeFilter === 'all' ? undefined : typeFilter,
    }),
    [search, typeFilter]
  );

  const { data: accounts = [], isLoading, isFetching } = useGetBankAccountsQuery(queryArgs);
  const [deleteAccount] = useDeleteBankAccountMutation();
  const [updateStatus] = useUpdateBankAccountStatusMutation();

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
      await deleteAccount(pendingDelete.id).unwrap();
      setPendingDelete(null);
      setToast('Bank account deleted.');
    } catch {
      window.alert('Failed to delete bank account.');
    } finally {
      setDeleting(false);
    }
  };

  const handleStatusChange = async (account: BankAccount, status: string) => {
    try {
      await updateStatus({ id: account.id, status }).unwrap();
      setToast(`Status updated to ${status}.`);
    } catch {
      window.alert('Failed to update status.');
    }
  };

  const handleExport = () => {
    if (!accounts.length) {
      window.alert('No bank accounts to export.');
      return;
    }
    const header = ['Bank Account', 'Sort Code', 'Account Holder', 'Account Type', 'Type', 'Currency', 'Balance', 'Status'];
    const rows = accounts.map((a) => [
      accountLabel(a),
      a.sort_code || '',
      a.account_holder_name,
      a.account_type || '',
      a.type === 'cash' ? 'Cash' : 'Bank',
      a.currency,
      String(a.balance),
      a.status,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bank-accounts.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = useMemo<MRT_ColumnDef<BankAccount>[]>(
    () => [
      {
        accessorKey: 'bank_name',
        header: 'Bank Account',
        Cell: ({ row }) => (
          <button
            type="button"
            className="cell-link name-cell"
            onClick={() => navigate(`/finance/bank-accounts/${row.original.id}`)}
          >
            {row.original.logo_url ? (
              <img className="avatar avatar-sm" src={row.original.logo_url} alt="" />
            ) : (
              <span className="bank-account-icon"><IconFile size={14} /></span>
            )}
            <span className="cell-primary">{accountLabel(row.original)}</span>
          </button>
        ),
      },
      {
        accessorKey: 'sort_code',
        header: 'Sort Code',
        size: 110,
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'account_holder_name',
        header: 'Account Holder Name',
        Cell: ({ cell }) => <span className="cell-primary">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'account_type',
        header: 'Account Type',
        size: 120,
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'type',
        header: 'Type',
        size: 90,
        Cell: ({ row }) => (
          <span className="cell-muted">{row.original.type === 'cash' ? 'Cash' : 'Bank'}</span>
        ),
      },
      {
        accessorKey: 'currency',
        header: 'Currency',
        size: 100,
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>()} ($)</span>,
      },
      {
        accessorKey: 'balance',
        header: 'Bank Balance',
        size: 130,
        Cell: ({ row }) => (
          <span className="cell-primary">{money(row.original.balance, row.original.currency)}</span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        size: 130,
        Cell: ({ row }) => {
          const status = String(row.original.status || 'Active');
          const cls = STATUS_CLASS[status.toLowerCase()] || '';
          return (
            <select
              className={`toolbar-select expense-status-select ${cls}`}
              value={status}
              onChange={(e) => void handleStatusChange(row.original, e.target.value)}
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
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
            onView={() => navigate(`/finance/bank-accounts/${row.original.id}`)}
            onEdit={() => navigate(`/finance/bank-accounts/${row.original.id}/edit`)}
            onDelete={() => setPendingDelete(row.original)}
          />
        ),
      },
    ],
    [navigate]
  );

  return (
    <>
      <Header title="Bank Account" breadcrumb="Bank Account" />
      {toast && <div className="toast-success">{toast}</div>}
      <div className="page-body">
        <div className="toolbar toolbar-deals">
          <div className="toolbar-field">
            <span className="toolbar-label">Type</span>
            <select
              className="toolbar-select"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="all">All</option>
              <option value="bank">Bank</option>
              <option value="cash">Cash</option>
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
          <button type="button" className="btn btn-primary" onClick={() => navigate('/finance/bank-accounts/create')}>
            <IconPlus size={16} /> Add Bank Account
          </button>
          <button type="button" className="btn" onClick={handleExport}>
            <IconExport size={16} /> Export
          </button>
        </div>

        <DataTable
          columns={columns}
          data={accounts}
          isLoading={isLoading || isFetching}
          getRowId={(row) => String(row.id)}
          tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
        />
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        loading={deleting}
        onCancel={() => { if (!deleting) setPendingDelete(null); }}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
