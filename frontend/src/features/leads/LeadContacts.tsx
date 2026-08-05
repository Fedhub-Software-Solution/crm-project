import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import SlideOver from '../../shared/components/SlideOver';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import LeadForm from './LeadForm';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from './dateRanges';
import {
  useGetLeadsQuery,
  useDeleteLeadMutation,
  useConvertLeadToClientMutation,
  useGetLeadSourcesQuery,
} from '../../shared/api/api';
import { RowActions, fmtDate } from '../../shared/components/common';
import { IconPlus, IconExport, IconSearch } from '../../shared/components/Icons';
import type { Lead } from '../../shared/types';

type DrawerState = { mode: 'add' } | null;

function downloadLeadsCsv(leads: Lead[]) {
  const header = [
    'Id',
    'Contact Name',
    'Company',
    'Email',
    'Mobile',
    'Lead Source',
    'Lead Owner',
    'Added By',
    'Created',
  ];
  const rows = leads.map((lead) => [
    String(lead.id),
    lead.name || '',
    lead.company_name || '',
    lead.email || '',
    lead.mobile || '',
    lead.lead_source_name || '',
    lead.lead_owner_name || '',
    lead.added_by_name || '',
    fmtDate(lead.created_at),
  ]);
  const csv = [header, ...rows]
    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lead-contacts-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function LeadContacts() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [duration, setDuration] = useState<DurationKey>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [leadSourceId, setLeadSourceId] = useState('all');
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [deleteTarget, setDeleteTarget] = useState<Lead | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { data: sources = [] } = useGetLeadSourcesQuery();
  const dateRange = useMemo(
    () => rangeForDuration(duration, customFrom, customTo),
    [duration, customFrom, customTo]
  );

  const queryArgs = useMemo(() => {
    const args: {
      search?: string;
      from?: string;
      to?: string;
      lead_source_id?: string | number;
    } = {};
    if (search) args.search = search;
    if (dateRange.from) args.from = dateRange.from;
    if (dateRange.to) args.to = dateRange.to;
    if (leadSourceId !== 'all') args.lead_source_id = leadSourceId;
    return args;
  }, [search, dateRange.from, dateRange.to, leadSourceId]);

  const { data: leads = [], isLoading, isFetching } = useGetLeadsQuery(queryArgs, {
    refetchOnMountOrArgChange: true,
  });
  const [deleteLead] = useDeleteLeadMutation();
  const [convertLeadToClient] = useConvertLeadToClientMutation();

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const closeDrawer = () => setDrawer(null);

  const handleExport = () => {
    if (!leads.length) {
      window.alert('No lead contacts to export for the current filters.');
      return;
    }
    downloadLeadsCsv(leads);
  };

  const columns = useMemo<MRT_ColumnDef<Lead>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'Id',
        size: 70,
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<number>()}</span>,
      },
      {
        id: 'contact',
        header: 'Contact Name',
        accessorFn: (row) => row.name,
        Cell: ({ row }) => (
          <div>
            <button
              type="button"
              className="cell-primary cell-link"
              onClick={() => navigate(`/leads/${row.original.id}`)}
            >
              {row.original.name}
            </button>
            <div className="cell-sub">{row.original.company_name || '--'}</div>
          </div>
        ),
      },
      {
        accessorKey: 'email',
        header: 'Email',
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'lead_owner_name',
        header: 'Lead Owner',
        Cell: ({ cell }) => cell.getValue<string>() || '--',
      },
      {
        accessorKey: 'added_by_name',
        header: 'Added By',
        Cell: ({ cell }) => cell.getValue<string>() || '--',
      },
      {
        accessorKey: 'created_at',
        header: 'Created',
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        minSize: 70,
        maxSize: 90,
        enableSorting: false,
        enableResizing: false,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right', sx: { overflow: 'visible' } },
        Cell: ({ row }) => (
          <RowActions
            onView={() => navigate(`/leads/${row.original.id}`)}
            onEdit={() => navigate(`/leads/${row.original.id}`, { state: { edit: true } })}
            onChangeToClient={() => {
              if (!window.confirm(`Convert "${row.original.name}" to a client?`)) return;
              void convertLeadToClient(row.original.id)
                .unwrap()
                .then(() => window.alert('Lead converted to client successfully.'))
                .catch((err: { data?: { message?: string } }) => {
                  window.alert(err?.data?.message || 'Failed to convert lead to client.');
                });
            }}
            onDelete={() => setDeleteTarget(row.original)}
          />
        ),
      },
    ],
    [convertLeadToClient, navigate]
  );

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteLead(deleteTarget.id).unwrap();
      setDeleteTarget(null);
    } catch {
      window.alert('Failed to delete lead.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Header title="Lead Contacts" breadcrumb="Lead Contacts" />
      <div className="page-body">
        <div className="toolbar">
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
            <span className="toolbar-label">Type</span>
            <select
              className="toolbar-select"
              value={leadSourceId}
              onChange={(e) => setLeadSourceId(e.target.value)}
            >
              <option value="all">All</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="search-box" style={{ marginLeft: 'auto' }}>
            <IconSearch size={16} />
            <input
              placeholder="Start typing to search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
          <button type="button" className="btn btn-primary" onClick={() => setDrawer({ mode: 'add' })}>
            <IconPlus size={16} /> Add Lead Contact
          </button>
          <button type="button" className="btn" onClick={handleExport}>
            <IconExport size={16} /> Export
          </button>
        </div>

        <DataTable
          columns={columns}
          data={leads}
          isLoading={isLoading || isFetching}
          enableRowSelection={false}
          getRowId={(row) => String(row.id)}
        />
      </div>

      <SlideOver
        open={Boolean(drawer)}
        title="Add Lead Contact Info"
        onClose={closeDrawer}
      >
        {drawer && (
          <LeadForm key="add" onClose={closeDrawer} />
        )}
      </SlideOver>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        loading={deleting}
        onCancel={() => { if (!deleting) setDeleteTarget(null); }}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
