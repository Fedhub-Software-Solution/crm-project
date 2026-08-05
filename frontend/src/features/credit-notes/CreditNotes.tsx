import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import SlideOver from '../../shared/components/SlideOver';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import CreditNoteForm from './CreditNoteForm';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from '../leads/dateRanges';
import {
  useGetCreditNotesQuery,
  useGetClientsQuery,
  useDeleteCreditNoteMutation,
} from '../../shared/api/api';
import { RowActions, money, fmtDate } from '../../shared/components/common';
import { IconPlus, IconExport, IconSearch } from '../../shared/components/Icons';
import type { FinanceCreditNote } from '../../shared/types';

const STATUS_CLASS: Record<string, string> = {
  open: 'proposal-status-waiting',
  closed: 'proposal-status-canceled',
  paid: 'proposal-status-accepted',
};

export default function CreditNotes() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [duration, setDuration] = useState<DurationKey>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [clientFilter, setClientFilter] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<FinanceCreditNote | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [noteDrawer, setNoteDrawer] = useState<{ mode: 'add' } | { mode: 'edit'; id: number } | null>(null);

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

  const { data: notes = [], isLoading, isFetching } = useGetCreditNotesQuery(queryArgs);
  const [deleteNote] = useDeleteCreditNoteMutation();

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
      await deleteNote(pendingDelete.id).unwrap();
      setPendingDelete(null);
      setToast('Credit note deleted.');
    } catch {
      window.alert('Failed to delete credit note.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = () => {
    if (!notes.length) {
      window.alert('No credit notes to export.');
      return;
    }
    const header = ['Credit Note', 'Invoice', 'Name', 'Client', 'Total', 'Currency', 'Credit Note Date', 'Status'];
    const rows = notes.map((n) => [
      n.credit_note_no,
      n.invoice_no || '',
      n.name || '',
      n.client_name || '',
      String(n.total ?? ''),
      n.currency || '',
      fmtDate(n.credit_note_date),
      n.status || '',
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `credit-notes-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setToast('Credit notes exported.');
  };

  const columns = useMemo<MRT_ColumnDef<FinanceCreditNote>[]>(
    () => [
      {
        accessorKey: 'credit_note_no',
        header: 'Credit Note',
        size: 140,
        Cell: ({ row }) => (
          <button
            type="button"
            className="cell-link"
            onClick={() => navigate(`/finance/credit-notes/${row.original.id}`)}
          >
            <span className="cell-primary">{row.original.credit_note_no}</span>
          </button>
        ),
      },
      {
        accessorKey: 'invoice_no',
        header: 'Invoice',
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
        accessorKey: 'name',
        header: 'Name',
        Cell: ({ row }) => (
          <span className="cell-primary">{row.original.name || row.original.client_name || '--'}</span>
        ),
      },
      {
        accessorKey: 'total',
        header: 'Total',
        size: 120,
        Cell: ({ row }) => (
          <span className="cell-primary">{money(row.original.total, row.original.currency)}</span>
        ),
      },
      {
        accessorKey: 'credit_note_date',
        header: 'Credit Note Date',
        size: 140,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        size: 110,
        Cell: ({ row }) => {
          const status = String(row.original.status || 'Open');
          const cls = STATUS_CLASS[status.toLowerCase()] || '';
          return <span className={`proposal-status ${cls}`}>{status}</span>;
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
            onView={() => navigate(`/finance/credit-notes/${row.original.id}`)}
            onEdit={() => setNoteDrawer({ mode: 'edit', id: row.original.id })}
            onDelete={() => setPendingDelete(row.original)}
          />
        ),
      },
    ],
    [navigate]
  );

  return (
    <>
      <Header title="Credit Note" breadcrumb="Credit Note" />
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

          <button
            type="button"
            className="btn btn-icon how-it-works-btn"
            title="How It Works"
            onClick={() => setHowItWorksOpen(true)}
          >
            ?
          </button>
        </div>

        <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={() => setNoteDrawer({ mode: 'add' })}>
            <IconPlus size={16} /> Add Credit Note
          </button>
          <button type="button" className="btn" onClick={handleExport}>
            <IconExport size={16} /> Export
          </button>
        </div>

        <DataTable
          columns={columns}
          data={notes}
          isLoading={isLoading || isFetching}
          enableRowSelection={false}
          getRowId={(row) => String(row.id)}
          tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
        />
      </div>

      <SlideOver
        open={Boolean(noteDrawer)}
        title={noteDrawer?.mode === 'edit' ? 'Update Credit Note' : 'Create Credit Note'}
        onClose={() => setNoteDrawer(null)}
      >
        {noteDrawer && (
          <CreditNoteForm
            key={noteDrawer.mode === 'edit' ? `edit-${noteDrawer.id}` : 'add'}
            id={noteDrawer.mode === 'edit' ? noteDrawer.id : undefined}
            onClose={() => setNoteDrawer(null)}
            onSaved={() => setNoteDrawer(null)}
          />
        )}
      </SlideOver>

      {howItWorksOpen && (
        <div className="modal-backdrop" onClick={() => setHowItWorksOpen(false)}>
          <div className="modal-card credit-lifecycle-modal" onClick={(e) => e.stopPropagation()}>
            <h3 className="modal-title">Credit Note Lifecycle</h3>
            <div className="credit-lifecycle">
              <div className="credit-lifecycle-sources">
                <div className="credit-lifecycle-node">Product Returned</div>
                <div className="credit-lifecycle-node">Order Cancelled</div>
              </div>
              <div className="credit-lifecycle-arrow">→</div>
              <div className="credit-lifecycle-node primary">Credit Notes</div>
              <div className="credit-lifecycle-arrow">→</div>
              <div className="credit-lifecycle-node">Credits</div>
              <div className="credit-lifecycle-arrow">→</div>
              <div className="credit-lifecycle-node">Apply To Future Invoices</div>
            </div>
            <div className="modal-footer">
              <button type="button" className="link-cancel" onClick={() => setHowItWorksOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        loading={deleting}
        onCancel={() => { if (!deleting) setPendingDelete(null); }}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
