import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import SlideOver from '../../shared/components/SlideOver';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import PaymentForm from './PaymentForm';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from '../leads/dateRanges';
import {
  useGetPaymentsQuery,
  useGetClientsQuery,
  useDeletePaymentMutation,
} from '../../shared/api/api';
import { RowActions, Avatar, money, fmtDate } from '../../shared/components/common';
import { IconPlus, IconExport, IconSearch } from '../../shared/components/Icons';
import type { FinancePayment } from '../../shared/types';

export default function Payments() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [duration, setDuration] = useState<DurationKey>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [clientFilter, setClientFilter] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<FinancePayment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');
  const [paymentDrawer, setPaymentDrawer] = useState<{ mode: 'add' } | { mode: 'edit'; id: number } | null>(null);

  const { data: clients = [] } = useGetClientsQuery({});
  const dateRange = useMemo(
    () => rangeForDuration(duration, customFrom, customTo),
    [duration, customFrom, customTo]
  );

  const queryArgs = useMemo(
    () => ({
      search: search || undefined,
      from: dateRange.from,
      to: dateRange.to,
      client_id: clientFilter === 'all' ? undefined : clientFilter,
    }),
    [search, dateRange.from, dateRange.to, clientFilter]
  );

  const { data: payments = [], isLoading, isFetching } = useGetPaymentsQuery(queryArgs);
  const [deletePayment] = useDeletePaymentMutation();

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
      await deletePayment(pendingDelete.id).unwrap();
      setPendingDelete(null);
      setToast('Payment deleted.');
    } catch {
      window.alert('Failed to delete payment.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = () => {
    if (!payments.length) {
      window.alert('No payments to export.');
      return;
    }
    const header = ['Id', 'Code', 'Project', 'Invoice', 'Client', 'Order', 'Amount', 'Paid On', 'Gateway', 'Status'];
    const rows = payments.map((p) => [
      String(p.id),
      p.code || p.project_code || '',
      p.project_name || '',
      p.invoice_no || '',
      p.client_name || '',
      p.order_no || '',
      String(p.amount),
      fmtDate(p.paid_on),
      p.payment_gateway || '',
      p.status,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = useMemo<MRT_ColumnDef<FinancePayment>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'Id',
        size: 70,
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<number>()}</span>,
      },
      {
        accessorKey: 'code',
        header: 'Code',
        size: 90,
        Cell: ({ row }) => (
          <span className="cell-muted">{row.original.code || row.original.project_code || '--'}</span>
        ),
      },
      {
        accessorKey: 'project_name',
        header: 'Project',
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'invoice_no',
        header: 'Invoice#',
        size: 120,
        Cell: ({ row }) =>
          row.original.invoice_id ? (
            <button
              type="button"
              className="cell-link"
              onClick={() => navigate(`/finance/invoices/${row.original.invoice_id}`)}
            >
              {row.original.invoice_no || '--'}
            </button>
          ) : (
            <span className="cell-muted">--</span>
          ),
      },
      {
        id: 'client',
        header: 'Client',
        accessorFn: (row) => row.client_name,
        Cell: ({ row }) =>
          row.original.client_name ? (
            <div className="name-cell">
              <Avatar name={row.original.client_name} url={row.original.client_avatar} sm />
              <div>
                <div className="cell-primary">{row.original.client_name}</div>
                {row.original.client_company && (
                  <div className="cell-muted">{row.original.client_company}</div>
                )}
              </div>
            </div>
          ) : (
            '--'
          ),
      },
      {
        accessorKey: 'order_no',
        header: 'Order#',
        size: 100,
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'amount',
        header: 'Amount',
        size: 120,
        Cell: ({ row }) => (
          <span className="cell-primary">{money(row.original.amount, row.original.currency)}</span>
        ),
      },
      {
        accessorKey: 'paid_on',
        header: 'Paid On',
        size: 120,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'payment_gateway',
        header: 'Payment Gateway',
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        size: 110,
        Cell: ({ row }) => (
          <span className="proposal-status proposal-status-accepted">
            <span className="badge-dot" style={{ background: 'currentColor', marginRight: 6 }} />
            {row.original.status || 'Complete'}
          </span>
        ),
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
            onView={() => navigate(`/finance/payments/${row.original.id}`)}
            onEdit={() => setPaymentDrawer({ mode: 'edit', id: row.original.id })}
            onDelete={() => setPendingDelete(row.original)}
          />
        ),
      },
    ],
    [navigate]
  );

  return (
    <>
      <Header title="Payments" breadcrumb="Payments" />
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
            <span className="toolbar-label">Client</span>
            <select
              className="toolbar-select"
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
            >
              <option value="all">All</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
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
          <button type="button" className="btn btn-primary" onClick={() => setPaymentDrawer({ mode: 'add' })}>
            <IconPlus size={16} /> Add Payment
          </button>
          <button type="button" className="btn" onClick={handleExport}>
            <IconExport size={16} /> Export
          </button>
        </div>

        <DataTable
          columns={columns}
          data={payments}
          isLoading={isLoading || isFetching}
          enableRowSelection={false}
          getRowId={(row) => String(row.id)}
          tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
        />
      </div>

      <SlideOver
        open={Boolean(paymentDrawer)}
        title={paymentDrawer?.mode === 'edit' ? 'Update Payment' : 'Add Payment'}
        onClose={() => setPaymentDrawer(null)}
      >
        {paymentDrawer && (
          <PaymentForm
            key={paymentDrawer.mode === 'edit' ? `edit-${paymentDrawer.id}` : 'add'}
            id={paymentDrawer.mode === 'edit' ? paymentDrawer.id : undefined}
            onClose={() => setPaymentDrawer(null)}
            onSaved={() => setPaymentDrawer(null)}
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
