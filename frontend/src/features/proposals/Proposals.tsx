import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import SlideOver from '../../shared/components/SlideOver';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import ProposalForm from './ProposalForm';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from '../leads/dateRanges';
import {
  useGetProposalsQuery,
  useDeleteProposalMutation,
  useSendProposalMutation,
  useMarkProposalSentMutation,
  useDuplicateProposalMutation,
  useCreateInvoiceFromProposalMutation,
  useGetLeadsQuery,
} from '../../shared/api/api';
import { RowActions, money, fmtDate } from '../../shared/components/common';
import { IconPlus, IconExport, IconSearch, IconFilter } from '../../shared/components/Icons';
import type { Proposal } from '../../shared/types';

const STATUS_CLASS: Record<string, string> = {
  waiting: 'proposal-status-waiting',
  accepted: 'proposal-status-accepted',
  declined: 'proposal-status-rejected',
  rejected: 'proposal-status-rejected',
  sent: 'proposal-status-sent',
  draft: '',
};

function downloadProposal(proposal: Proposal) {
  const lines = [
    `Proposal: ${proposal.proposal_no}`,
    `Title: ${proposal.title}`,
    `Lead / Contact: ${proposal.contact_name || '--'}`,
    `Deal: ${proposal.deal_name || '--'}`,
    `Total: ${money(proposal.amount, proposal.currency)}`,
    `Date: ${fmtDate(proposal.proposal_date)}`,
    `Valid Till: ${fmtDate(proposal.valid_till)}`,
    `Status: ${proposal.status}`,
    `Sent: ${proposal.is_sent ? 'Yes' : 'No'}`,
    '',
    proposal.description || '(No description)',
    '',
    proposal.terms || '',
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${proposal.proposal_no}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Proposals() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [duration, setDuration] = useState<DurationKey>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [leadId, setLeadId] = useState('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<Proposal | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');
  const [proposalDrawer, setProposalDrawer] = useState<{ mode: 'add' } | { mode: 'edit'; id: number } | null>(null);

  const { data: leads = [] } = useGetLeadsQuery({});
  const dateRange = useMemo(
    () => rangeForDuration(duration, customFrom, customTo),
    [duration, customFrom, customTo]
  );

  const queryArgs = useMemo(
    () => ({
      search: search || undefined,
      from: dateRange.from,
      to: dateRange.to,
      lead_id: leadId === 'all' ? undefined : leadId,
      status: statusFilter === 'all' ? undefined : statusFilter,
    }),
    [search, dateRange.from, dateRange.to, leadId, statusFilter]
  );

  const { data: proposals = [], isLoading, isFetching } = useGetProposalsQuery(queryArgs);
  const [deleteProposal] = useDeleteProposalMutation();
  const [sendProposal] = useSendProposalMutation();
  const [markProposalSent] = useMarkProposalSentMutation();
  const [duplicateProposal] = useDuplicateProposalMutation();
  const [createInvoiceFromProposal] = useCreateInvoiceFromProposalMutation();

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
      await deleteProposal(pendingDelete.id).unwrap();
      setPendingDelete(null);
      setToast('Proposal deleted.');
    } catch {
      window.alert('Failed to delete proposal.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSend = async (proposal: Proposal) => {
    try {
      const result = await sendProposal(proposal.id).unwrap();
      if (result.mailto) window.location.href = result.mailto;
      setToast(result.message || 'Proposal sent.');
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Failed to send proposal.')
          : 'Failed to send proposal.';
      window.alert(message);
    }
  };

  const handleMarkSent = async (proposal: Proposal) => {
    try {
      await markProposalSent(proposal.id).unwrap();
      setToast('Proposal marked as sent.');
    } catch {
      window.alert('Failed to mark proposal as sent.');
    }
  };

  const handleCreateInvoice = async (proposal: Proposal) => {
    try {
      const result = await createInvoiceFromProposal(proposal.id).unwrap();
      const invoiceNo = String((result.invoice as { invoice_no?: string })?.invoice_no || '');
      setToast(invoiceNo ? `Invoice ${invoiceNo} created.` : 'Invoice created.');
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Failed to create invoice.')
          : 'Failed to create invoice.';
      window.alert(message);
    }
  };

  const handleDuplicate = async (proposal: Proposal) => {
    try {
      const copy = await duplicateProposal(proposal.id).unwrap();
      setToast(`Duplicate created as ${copy.proposal_no}.`);
      setProposalDrawer({ mode: 'edit', id: copy.id });
    } catch {
      window.alert('Failed to duplicate proposal.');
    }
  };

  const handleExport = () => {
    if (!proposals.length) {
      window.alert('No proposals to export.');
      return;
    }
    const header = ['Proposal No', 'Title', 'Deal', 'Contact', 'Total', 'Date', 'Valid Till', 'Status', 'Sent'];
    const rows = proposals.map((p) => [
      p.proposal_no,
      p.title,
      p.deal_name || '',
      p.contact_name || '',
      String(p.amount),
      fmtDate(p.proposal_date),
      fmtDate(p.valid_till),
      p.status,
      p.is_sent ? 'Sent' : 'Not Sent',
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `proposals-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = useMemo<MRT_ColumnDef<Proposal>[]>(
    () => [
      {
        accessorKey: 'proposal_no',
        header: 'Proposal',
        size: 140,
        Cell: ({ row }) => (
          <button
            type="button"
            className="cell-link"
            onClick={() => navigate(`/finance/proposals/${row.original.id}`)}
          >
            <span className="cell-primary">{row.original.proposal_no}</span>
            <div className="cell-muted">{row.original.title}</div>
          </button>
        ),
      },
      {
        accessorKey: 'deal_name',
        header: 'Deals',
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'contact_name',
        header: 'Contact Name',
        Cell: ({ cell }) => <span className="cell-primary">{cell.getValue<string>() || '--'}</span>,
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
        accessorKey: 'proposal_date',
        header: 'Date',
        size: 120,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'valid_till',
        header: 'Valid Till',
        size: 120,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        size: 160,
        Cell: ({ row }) => {
          const status = String(row.original.status || '');
          const cls = STATUS_CLASS[status.toLowerCase()] || '';
          return (
            <div className="proposal-status-cell">
              <span className={`proposal-status ${cls}`}>{status || '--'}</span>
              <span className={`proposal-sent-badge ${row.original.is_sent ? 'is-sent' : 'not-sent'}`}>
                {row.original.is_sent ? 'Sent' : 'Not Sent'}
              </span>
            </div>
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
            onView={() => navigate(`/finance/proposals/${row.original.id}`)}
            onDownload={() => downloadProposal(row.original)}
            onEdit={() => setProposalDrawer({ mode: 'edit', id: row.original.id })}
            onSend={() => void handleSend(row.original)}
            onMarkAsSent={() => void handleMarkSent(row.original)}
            onCreateInvoice={() => void handleCreateInvoice(row.original)}
            onDelete={() => setPendingDelete(row.original)}
            onCreateDuplicate={() => void handleDuplicate(row.original)}
          />
        ),
      },
    ],
    [navigate]
  );

  return (
    <>
      <Header title="Proposal" breadcrumb="Proposal" />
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
            <span className="toolbar-label">Lead</span>
            <select className="toolbar-select" value={leadId} onChange={(e) => setLeadId(e.target.value)}>
              <option value="all">All</option>
              {leads.map((lead) => (
                <option key={lead.id} value={lead.id}>{lead.name}</option>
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
            className={`btn btn-filter ${filtersOpen ? 'is-active' : ''}`}
            onClick={() => setFiltersOpen((o) => !o)}
          >
            <IconFilter size={16} /> Filters
          </button>
        </div>

        {filtersOpen && (
          <div className="toolbar toolbar-advanced">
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
              </select>
            </div>
          </div>
        )}

        <div className="page-info-banner">
          Proposals are for Leads. If you want to create for existing clients, then create Estimate.
        </div>

        <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
          <button type="button" className="btn btn-primary" onClick={() => setProposalDrawer({ mode: 'add' })}>
            <IconPlus size={16} /> Create Proposal
          </button>
          <button type="button" className="btn" onClick={handleExport}>
            <IconExport size={16} /> Export
          </button>
        </div>

        <DataTable
          columns={columns}
          data={proposals}
          isLoading={isLoading || isFetching}
          enableRowSelection={false}
          getRowId={(row) => String(row.id)}
          tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
        />
      </div>

      <SlideOver
        open={Boolean(proposalDrawer)}
        title={proposalDrawer?.mode === 'edit' ? 'Update Proposal' : 'Create Proposal'}
        onClose={() => setProposalDrawer(null)}
      >
        {proposalDrawer && (
          <ProposalForm
            key={proposalDrawer.mode === 'edit' ? `edit-${proposalDrawer.id}` : 'add'}
            id={proposalDrawer.mode === 'edit' ? proposalDrawer.id : undefined}
            onClose={() => setProposalDrawer(null)}
            onSaved={() => setProposalDrawer(null)}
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
