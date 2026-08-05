import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import SlideOver from '../../shared/components/SlideOver';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import InvoiceForm from './InvoiceForm';
import RecurringInvoiceForm from './RecurringInvoiceForm';
import TimelogInvoiceForm from './TimelogInvoiceForm';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from '../leads/dateRanges';
import {
  useGetInvoicesQuery,
  useGetRecurringInvoicesQuery,
  useGetClientsQuery,
  useDeleteInvoiceMutation,
  useDeleteRecurringInvoiceMutation,
  useStopRecurringInvoiceMutation,
  useSendInvoiceMutation,
  useDuplicateInvoiceMutation,
  useUpdateInvoiceShippingAddressMutation,
  useUploadInvoiceFileMutation,
} from '../../shared/api/api';
import { RowActions, Avatar, money, fmtDate } from '../../shared/components/common';
import { IconPlus, IconExport, IconSearch, IconFilter } from '../../shared/components/Icons';
import type { FinanceInvoice, RecurringInvoice } from '../../shared/types';

const STATUS_CLASS: Record<string, string> = {
  unpaid: 'proposal-status-rejected',
  paid: 'proposal-status-accepted',
  partial: 'proposal-status-waiting',
  draft: '',
  active: 'proposal-status-accepted',
  stopped: 'proposal-status-rejected',
  completed: 'proposal-status-waiting',
};

function paymentUrl(invoice: FinanceInvoice) {
  const token = invoice.public_token || invoice.id;
  return `${window.location.origin}/invoices/pay/${token}`;
}

function downloadInvoice(invoice: FinanceInvoice) {
  const lines = [
    `Invoice: ${invoice.invoice_no}`,
    `Code: ${invoice.code || invoice.project_code || '--'}`,
    `Client: ${invoice.client_name || '--'}`,
    `Company: ${invoice.client_company || '--'}`,
    `Project: ${invoice.project_name || '--'}`,
    `Total: ${money(invoice.amount, invoice.currency)}`,
    `Paid: ${money(invoice.paid || 0, invoice.currency)}`,
    `Unpaid: ${money(invoice.unpaid ?? Number(invoice.amount) - Number(invoice.paid || 0), invoice.currency)}`,
    `Invoice Date: ${fmtDate(invoice.invoice_date)}`,
    `Due Date: ${fmtDate(invoice.due_date)}`,
    `Status: ${invoice.status}`,
    '',
    invoice.terms || '',
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${invoice.invoice_no}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

function frequencyLabel(value?: string | null) {
  const map: Record<string, string> = {
    daily: 'Daily',
    weekly: 'Weekly',
    'bi-weekly': 'Bi-Weekly',
    monthly: 'Monthly',
    quarterly: 'Quarterly',
    'half-yearly': 'Half-Yearly',
    annually: 'Annually',
  };
  return map[String(value || '').toLowerCase()] || value || '--';
}

export default function Invoices() {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<'all' | 'recurring'>('all');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [duration, setDuration] = useState<DurationKey>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [clientFilter, setClientFilter] = useState('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<FinanceInvoice | null>(null);
  const [pendingRecurringDelete, setPendingRecurringDelete] = useState<RecurringInvoice | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');
  const [invoiceDrawer, setInvoiceDrawer] = useState<{ mode: 'add' } | { mode: 'edit'; id: number } | null>(null);
  const [recurringDrawer, setRecurringDrawer] = useState<{ mode: 'add' } | { mode: 'edit'; id: number } | null>(null);
  const [timelogOpen, setTimelogOpen] = useState(false);

  const isRecurringView = viewMode === 'recurring';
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
      status: isRecurringView && statusFilter !== 'all' ? statusFilter : undefined,
    }),
    [search, dateRange.from, dateRange.to, clientFilter, isRecurringView, statusFilter]
  );

  const { data: invoices = [], isLoading, isFetching } = useGetInvoicesQuery(queryArgs, {
    skip: isRecurringView,
  });
  const {
    data: recurringInvoices = [],
    isLoading: recurringLoading,
    isFetching: recurringFetching,
  } = useGetRecurringInvoicesQuery(queryArgs, { skip: !isRecurringView });

  const [deleteInvoice] = useDeleteInvoiceMutation();
  const [deleteRecurring] = useDeleteRecurringInvoiceMutation();
  const [stopRecurring] = useStopRecurringInvoiceMutation();
  const [sendInvoice] = useSendInvoiceMutation();
  const [duplicateInvoice] = useDuplicateInvoiceMutation();
  const [updateShipping] = useUpdateInvoiceShippingAddressMutation();
  const [uploadFile] = useUploadInvoiceFileMutation();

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
      await deleteInvoice(pendingDelete.id).unwrap();
      setPendingDelete(null);
      setToast('Invoice deleted.');
    } catch {
      window.alert('Failed to delete invoice.');
    } finally {
      setDeleting(false);
    }
  };

  const confirmRecurringDelete = async () => {
    if (!pendingRecurringDelete) return;
    setDeleting(true);
    try {
      await deleteRecurring(pendingRecurringDelete.id).unwrap();
      setPendingRecurringDelete(null);
      setToast('Recurring invoice deleted.');
    } catch {
      window.alert('Failed to delete recurring invoice.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSend = async (invoice: FinanceInvoice) => {
    try {
      const result = await sendInvoice(invoice.id).unwrap();
      if (result.mailto) window.location.href = result.mailto;
      setToast(result.message || 'Invoice sent.');
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Failed to send invoice.')
          : 'Failed to send invoice.';
      window.alert(message);
    }
  };

  const handleDuplicate = async (invoice: FinanceInvoice) => {
    try {
      const copy = await duplicateInvoice(invoice.id).unwrap();
      setToast(`Duplicate created as ${copy.invoice_no}.`);
      setInvoiceDrawer({ mode: 'edit', id: copy.id });
    } catch {
      window.alert('Failed to duplicate invoice.');
    }
  };

  const handleShipping = async (invoice: FinanceInvoice) => {
    const next = window.prompt('Shipping address', invoice.shipping_address || '');
    if (next === null) return;
    try {
      await updateShipping({ id: invoice.id, shipping_address: next }).unwrap();
      setToast('Shipping address updated.');
    } catch {
      window.alert('Failed to update shipping address.');
    }
  };

  const handleUpload = async (invoice: FinanceInvoice) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '*/*';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) {
        window.alert('File must be under 5MB');
        return;
      }
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          await uploadFile({
            id: invoice.id,
            attachment_name: file.name,
            attachment_url: String(reader.result),
          }).unwrap();
          setToast('File uploaded.');
        } catch {
          window.alert('Failed to upload file.');
        }
      };
      reader.readAsDataURL(file);
    };
    input.click();
  };

  const copyPaymentLink = (invoice: FinanceInvoice) => {
    const url = paymentUrl(invoice);
    void navigator.clipboard.writeText(url).then(() => {
      setToast('Payment link copied to clipboard.');
    }).catch(() => {
      window.prompt('Copy this payment link:', url);
    });
  };

  const handleExport = () => {
    if (isRecurringView) {
      if (!recurringInvoices.length) {
        window.alert('No recurring invoices to export.');
        return;
      }
      const header = ['Id', 'Client', 'Company', 'Start Date', 'Next Invoice', 'Total', 'Frequency', 'Status'];
      const rows = recurringInvoices.map((r) => [
        r.code,
        r.client_name || '',
        r.client_company || '',
        fmtDate(r.start_date),
        fmtDate(r.next_invoice_date),
        String(r.amount),
        frequencyLabel(r.billing_frequency),
        r.status,
      ]);
      const csv = [header, ...rows]
        .map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
        .join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `recurring-invoices-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    if (!invoices.length) {
      window.alert('No invoices to export.');
      return;
    }
    const header = ['Code', 'Invoice', 'Project', 'Client', 'Total', 'Paid', 'Unpaid', 'Invoice Date', 'Status'];
    const rows = invoices.map((inv) => [
      inv.code || inv.project_code || '',
      inv.invoice_no,
      inv.project_name || '',
      inv.client_name || '',
      String(inv.amount),
      String(inv.paid || 0),
      String(inv.unpaid ?? Number(inv.amount) - Number(inv.paid || 0)),
      fmtDate(inv.invoice_date),
      inv.status,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoices-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = useMemo<MRT_ColumnDef<FinanceInvoice>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Code',
        size: 90,
        Cell: ({ row }) => (
          <span className="cell-muted">{row.original.code || row.original.project_code || '--'}</span>
        ),
      },
      {
        accessorKey: 'invoice_no',
        header: 'Invoice',
        size: 130,
        Cell: ({ row }) => (
          <button
            type="button"
            className="cell-link"
            onClick={() => navigate(`/finance/invoices/${row.original.id}`)}
          >
            <span className="cell-primary">{row.original.invoice_no}</span>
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
        id: 'totals',
        header: 'Total',
        size: 150,
        Cell: ({ row }) => {
          const paid = Number(row.original.paid || 0);
          const unpaid = Number(
            row.original.unpaid ?? Number(row.original.amount) - paid
          );
          return (
            <div className="invoice-total-cell">
              <div>Total: {money(row.original.amount, row.original.currency)}</div>
              <div className="text-success">Paid: {money(paid, row.original.currency)}</div>
              <div className="text-danger">Unpaid: {money(unpaid, row.original.currency)}</div>
            </div>
          );
        },
      },
      {
        accessorKey: 'invoice_date',
        header: 'Invoice Date',
        size: 120,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        size: 110,
        Cell: ({ row }) => {
          const status = String(row.original.status || '');
          const cls = STATUS_CLASS[status.toLowerCase()] || '';
          return (
            <span className={`proposal-status ${cls}`}>
              <span className="badge-dot" style={{ background: 'currentColor', marginRight: 6 }} />
              {status || '--'}
            </span>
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
            variant="invoice"
            onView={() => navigate(`/finance/invoices/${row.original.id}`)}
            onDownload={() => downloadInvoice(row.original)}
            onViewPdf={() => navigate(`/finance/invoices/${row.original.id}`)}
            onSend={() => void handleSend(row.original)}
            onUpload={() => void handleUpload(row.original)}
            onAddShippingAddress={() => void handleShipping(row.original)}
            onCopyPaymentLink={() => copyPaymentLink(row.original)}
            onViewPaymentPage={() => window.open(paymentUrl(row.original), '_blank')}
            onCreateDuplicate={() => void handleDuplicate(row.original)}
            onEdit={() => setInvoiceDrawer({ mode: 'edit', id: row.original.id })}
            onDelete={() => setPendingDelete(row.original)}
          />
        ),
      },
    ],
    [navigate]
  );

  const recurringColumns = useMemo<MRT_ColumnDef<RecurringInvoice>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Id',
        size: 110,
        Cell: ({ cell }) => <span className="cell-primary">{cell.getValue<string>()}</span>,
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
        accessorKey: 'start_date',
        header: 'Start Date',
        size: 120,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'next_invoice_date',
        header: 'Next Invoice',
        size: 120,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'amount',
        header: 'Total',
        size: 120,
        Cell: ({ row }) => (
          <span className="cell-primary">{money(row.original.amount, row.original.currency)}</span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        size: 110,
        Cell: ({ row }) => {
          const status = String(row.original.status || '');
          const cls = STATUS_CLASS[status.toLowerCase()] || '';
          return (
            <span className={`proposal-status ${cls}`}>
              <span className="badge-dot" style={{ background: 'currentColor', marginRight: 6 }} />
              {status ? status.charAt(0).toUpperCase() + status.slice(1) : '--'}
            </span>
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
            onEdit={() => setRecurringDrawer({ mode: 'edit', id: row.original.id })}
            onDelete={() => setPendingRecurringDelete(row.original)}
            {...(String(row.original.status).toLowerCase() === 'active'
              ? {
                  onArchive: () =>
                    void stopRecurring(row.original.id)
                      .unwrap()
                      .then(() => setToast('Recurring invoice stopped.'))
                      .catch(() => window.alert('Failed to stop recurring invoice.')),
                }
              : {})}
          />
        ),
      },
    ],
    [stopRecurring]
  );

  return (
    <>
      <Header
        title={isRecurringView ? 'Recurring Invoices' : 'Invoices'}
        breadcrumb={isRecurringView ? 'Invoices • Recurring Invoices' : 'Invoices'}
      />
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

          {isRecurringView && (
            <button
              type="button"
              className={`btn ${filtersOpen || statusFilter !== 'all' ? 'btn-primary' : ''}`}
              onClick={() => setFiltersOpen((v) => !v)}
            >
              <IconFilter size={16} /> Filters
            </button>
          )}
        </div>

        {isRecurringView && filtersOpen && (
          <div className="toolbar toolbar-deals" style={{ marginTop: -6 }}>
            <div className="toolbar-field">
              <span className="toolbar-label">Status</span>
              <select
                className="toolbar-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All</option>
                <option value="active">Active</option>
                <option value="stopped">Stopped</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          {isRecurringView ? (
            <>
              <button type="button" className="btn btn-primary" onClick={() => setRecurringDrawer({ mode: 'add' })}>
                <IconPlus size={16} /> Add Recurring Invoice
              </button>
              <button type="button" className="btn" onClick={handleExport}>
                <IconExport size={16} /> Export
              </button>
              <button type="button" className="btn" onClick={() => setViewMode('all')}>
                Back to Invoices
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-primary" onClick={() => setInvoiceDrawer({ mode: 'add' })}>
                <IconPlus size={16} /> Create Invoice
              </button>
              <button type="button" className="btn" onClick={() => setViewMode('recurring')}>
                Recurring Invoice
              </button>
              <button type="button" className="btn" onClick={() => setTimelogOpen(true)}>
                <IconPlus size={16} /> Create Timelog Invoice
              </button>
              <button type="button" className="btn" onClick={handleExport}>
                <IconExport size={16} /> Export
              </button>
            </>
          )}
        </div>

        {isRecurringView ? (
          <DataTable
            columns={recurringColumns}
            data={recurringInvoices}
            isLoading={recurringLoading || recurringFetching}
            enableRowSelection={false}
            getRowId={(row) => String(row.id)}
            tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
          />
        ) : (
          <DataTable
            columns={columns}
            data={invoices}
            isLoading={isLoading || isFetching}
            enableRowSelection={false}
            getRowId={(row) => String(row.id)}
            tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
          />
        )}
      </div>

      <SlideOver
        open={Boolean(invoiceDrawer)}
        title={invoiceDrawer?.mode === 'edit' ? 'Update Invoice' : 'Create Invoice'}
        onClose={() => setInvoiceDrawer(null)}
      >
        {invoiceDrawer && (
          <InvoiceForm
            key={invoiceDrawer.mode === 'edit' ? `edit-${invoiceDrawer.id}` : 'add'}
            id={invoiceDrawer.mode === 'edit' ? invoiceDrawer.id : undefined}
            onClose={() => setInvoiceDrawer(null)}
            onSaved={() => setInvoiceDrawer(null)}
          />
        )}
      </SlideOver>

      <SlideOver
        open={Boolean(recurringDrawer)}
        title={recurringDrawer?.mode === 'edit' ? 'Update Recurring Invoice' : 'Add Recurring Invoice'}
        onClose={() => setRecurringDrawer(null)}
      >
        {recurringDrawer && (
          <RecurringInvoiceForm
            key={recurringDrawer.mode === 'edit' ? `rec-edit-${recurringDrawer.id}` : 'rec-add'}
            id={recurringDrawer.mode === 'edit' ? recurringDrawer.id : undefined}
            onClose={() => setRecurringDrawer(null)}
            onSaved={() => setRecurringDrawer(null)}
          />
        )}
      </SlideOver>

      <SlideOver
        open={timelogOpen}
        title="Create TimeLog Invoice"
        onClose={() => setTimelogOpen(false)}
      >
        {timelogOpen && (
          <TimelogInvoiceForm
            key="timelog-add"
            onClose={() => setTimelogOpen(false)}
            onSaved={() => setTimelogOpen(false)}
          />
        )}
      </SlideOver>

      <ConfirmDialog
        open={pendingDelete !== null}
        loading={deleting}
        onCancel={() => { if (!deleting) setPendingDelete(null); }}
        onConfirm={() => void confirmDelete()}
      />

      <ConfirmDialog
        open={pendingRecurringDelete !== null}
        loading={deleting}
        onCancel={() => { if (!deleting) setPendingRecurringDelete(null); }}
        onConfirm={() => void confirmRecurringDelete()}
      />
    </>
  );
}
