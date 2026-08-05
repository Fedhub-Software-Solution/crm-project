import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import SlideOver from '../../shared/components/SlideOver';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import EstimateForm from './EstimateForm';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from '../leads/dateRanges';
import {
  useGetEstimatesQuery,
  useDeleteEstimateMutation,
  useSendEstimateMutation,
  useDuplicateEstimateMutation,
  useCreateInvoiceFromEstimateMutation,
  useCancelEstimateMutation,
} from '../../shared/api/api';
import { RowActions, Avatar, money, fmtDate } from '../../shared/components/common';
import { IconPlus, IconExport, IconSearch } from '../../shared/components/Icons';
import type { FinanceEstimate } from '../../shared/types';

const STATUS_CLASS: Record<string, string> = {
  waiting: 'proposal-status-waiting',
  accepted: 'proposal-status-accepted',
  declined: 'proposal-status-rejected',
  rejected: 'proposal-status-rejected',
  draft: '',
  canceled: 'proposal-status-canceled',
  cancelled: 'proposal-status-cancelled',
};

function publicEstimateUrl(estimate: FinanceEstimate) {
  const token = estimate.public_token || estimate.id;
  return `${window.location.origin}/estimates/public/${token}`;
}

function downloadEstimate(estimate: FinanceEstimate) {
  const lines = [
    `Estimate: ${estimate.estimate_no}`,
    `Client: ${estimate.client_name || '--'}`,
    `Company: ${estimate.client_company || '--'}`,
    `Project: ${estimate.project_name || '--'}`,
    `Total: ${money(estimate.amount, estimate.currency)}`,
    `Valid Till: ${fmtDate(estimate.valid_till)}`,
    `Created: ${fmtDate(estimate.created_at)}`,
    `Status: ${estimate.status}`,
    `Sent: ${estimate.is_sent ? 'Yes' : 'No'}`,
    '',
    estimate.description || '(No description)',
    '',
    estimate.terms || '',
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${estimate.estimate_no}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Estimates() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [duration, setDuration] = useState<DurationKey>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<FinanceEstimate | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');
  const [estimateDrawer, setEstimateDrawer] = useState<{ mode: 'add' } | { mode: 'edit'; id: number } | null>(null);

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

  const { data: estimates = [], isLoading, isFetching } = useGetEstimatesQuery(queryArgs);
  const [deleteEstimate] = useDeleteEstimateMutation();
  const [sendEstimate] = useSendEstimateMutation();
  const [duplicateEstimate] = useDuplicateEstimateMutation();
  const [createInvoiceFromEstimate] = useCreateInvoiceFromEstimateMutation();
  const [cancelEstimate] = useCancelEstimateMutation();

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
      await deleteEstimate(pendingDelete.id).unwrap();
      setPendingDelete(null);
      setToast('Estimate deleted.');
    } catch {
      window.alert('Failed to delete estimate.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSend = async (estimate: FinanceEstimate) => {
    try {
      const result = await sendEstimate(estimate.id).unwrap();
      if (result.mailto) window.location.href = result.mailto;
      setToast(result.message || 'Estimate sent.');
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Failed to send estimate.')
          : 'Failed to send estimate.';
      window.alert(message);
    }
  };

  const handleCreateInvoice = async (estimate: FinanceEstimate) => {
    try {
      const result = await createInvoiceFromEstimate(estimate.id).unwrap();
      const invoice = result.invoice as { id?: number; invoice_no?: string };
      const invoiceNo = String(invoice?.invoice_no || '');
      setToast(invoiceNo ? `Invoice ${invoiceNo} created.` : 'Invoice created.');
      if (invoice?.id) navigate(`/finance/invoices/${invoice.id}/edit`);
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Failed to create invoice.')
          : 'Failed to create invoice.';
      window.alert(message);
    }
  };

  const handleDuplicate = async (estimate: FinanceEstimate) => {
    try {
      const copy = await duplicateEstimate(estimate.id).unwrap();
      setToast(`Duplicate created as ${copy.estimate_no}.`);
      setEstimateDrawer({ mode: 'edit', id: copy.id });
    } catch {
      window.alert('Failed to duplicate estimate.');
    }
  };

  const handleCancel = async (estimate: FinanceEstimate) => {
    try {
      await cancelEstimate(estimate.id).unwrap();
      setToast('Estimate canceled.');
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Failed to cancel estimate.')
          : 'Failed to cancel estimate.';
      window.alert(message);
    }
  };

  const copyPublicLink = (estimate: FinanceEstimate) => {
    const url = publicEstimateUrl(estimate);
    void navigator.clipboard.writeText(url).then(() => {
      setToast('Public link copied to clipboard.');
    }).catch(() => {
      window.prompt('Copy this public link:', url);
    });
  };

  const handleExport = () => {
    if (!estimates.length) {
      window.alert('No estimates to export.');
      return;
    }
    const header = ['Estimate No', 'Project', 'Client', 'Company', 'Total', 'Valid Till', 'Created', 'Status', 'Sent'];
    const rows = estimates.map((e) => [
      e.estimate_no,
      e.project_name || '',
      e.client_name || '',
      e.client_company || '',
      String(e.amount),
      fmtDate(e.valid_till),
      fmtDate(e.created_at),
      e.status,
      e.is_sent ? 'Sent' : 'Not Sent',
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `estimates-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = useMemo<MRT_ColumnDef<FinanceEstimate>[]>(
    () => [
      {
        accessorKey: 'estimate_no',
        header: 'Estimate',
        size: 140,
        Cell: ({ row }) => (
          <button
            type="button"
            className="cell-link"
            onClick={() => navigate(`/finance/estimates/${row.original.id}`)}
          >
            <span className="cell-primary">{row.original.estimate_no}</span>
          </button>
        ),
      },
      {
        accessorKey: 'project_name',
        header: 'Project',
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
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
        accessorKey: 'amount',
        header: 'Total',
        size: 110,
        Cell: ({ row }) => (
          <span className="cell-primary">{money(row.original.amount, row.original.currency)}</span>
        ),
      },
      {
        accessorKey: 'valid_till',
        header: 'Valid Till',
        size: 120,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'created_at',
        header: 'Created',
        size: 120,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        size: 120,
        Cell: ({ row }) => {
          const status = String(row.original.status || '');
          const cls = STATUS_CLASS[status.toLowerCase()] || '';
          return <span className={`proposal-status ${cls}`}>{status || '--'}</span>;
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
            variant="estimate"
            onView={() => navigate(`/finance/estimates/${row.original.id}`)}
            onCopyPublicLink={() => copyPublicLink(row.original)}
            onViewPublicLink={() => window.open(publicEstimateUrl(row.original), '_blank')}
            onDownload={() => downloadEstimate(row.original)}
            onEdit={() => setEstimateDrawer({ mode: 'edit', id: row.original.id })}
            onSend={() => void handleSend(row.original)}
            onDelete={() => setPendingDelete(row.original)}
            onCreateInvoice={() => void handleCreateInvoice(row.original)}
            onCancelEstimate={() => void handleCancel(row.original)}
            onCreateDuplicate={() => void handleDuplicate(row.original)}
          />
        ),
      },
    ],
    [navigate]
  );

  return (
    <>
      <Header title="Estimates" breadcrumb="Estimates" />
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
              <option value="Waiting">Waiting</option>
              <option value="Accepted">Accepted</option>
              <option value="Declined">Declined</option>
              <option value="Draft">Draft</option>
              <option value="Canceled">Canceled</option>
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

        <div className="page-info-banner">
          Estimates are for existing clients. Use Proposal for leads.
        </div>

        <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
          <button type="button" className="btn btn-primary" onClick={() => setEstimateDrawer({ mode: 'add' })}>
            <IconPlus size={16} /> Create Estimate
          </button>
          <button type="button" className="btn" onClick={handleExport}>
            <IconExport size={16} /> Export
          </button>
        </div>

        <DataTable
          columns={columns}
          data={estimates}
          isLoading={isLoading || isFetching}
          enableRowSelection={false}
          getRowId={(row) => String(row.id)}
          tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
        />
      </div>

      <SlideOver
        open={Boolean(estimateDrawer)}
        title={estimateDrawer?.mode === 'edit' ? 'Update Estimate' : 'Create Estimate'}
        onClose={() => setEstimateDrawer(null)}
      >
        {estimateDrawer && (
          <EstimateForm
            key={estimateDrawer.mode === 'edit' ? `edit-${estimateDrawer.id}` : 'add'}
            id={estimateDrawer.mode === 'edit' ? estimateDrawer.id : undefined}
            onClose={() => setEstimateDrawer(null)}
            onSaved={() => setEstimateDrawer(null)}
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
