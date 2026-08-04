import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Header from '../../shared/components/Header';
import SlideOver from '../../shared/components/SlideOver';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import PageTabs from '../../shared/components/PageTabs';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import LeadForm from './LeadForm';
import LeadNoteForm from './LeadNoteForm';
import DealForm from '../deals/DealForm';
import {
  useGetLeadQuery,
  useDeleteLeadMutation,
  useConvertLeadToClientMutation,
  useGetDealsQuery,
  useGetLeadNotesQuery,
  useDeleteLeadNoteMutation,
  useGetPipelinesQuery,
  useGetStagesQuery,
  useUpdateDealStageMutation,
  useDeleteDealMutation,
} from '../../shared/api/api';
import { Avatar, RowActions, money, fmtDate } from '../../shared/components/common';
import { IconDots, IconPlus, IconExport, IconSearch } from '../../shared/components/Icons';
import { selectCurrentUser } from '../auth/authSlice';
import type { Deal, Lead, LeadNote } from '../../shared/types';

type TabKey = 'profile' | 'deals' | 'notes';

const dash = (v?: string | null) => (v && String(v).trim() ? v : '--');

function displayName(lead: Lead) {
  return [lead.salutation, lead.name].filter(Boolean).join(' ').trim() || lead.name;
}

function ProfileRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="profile-row">
      <div className="profile-label">{label}</div>
      <div className="profile-value">{children}</div>
    </div>
  );
}

function UserCell({
  name,
  avatar,
  designation,
  currentUserId,
  userId,
}: {
  name?: string | null;
  avatar?: string | null;
  designation?: string | null;
  currentUserId?: number;
  userId?: number | null;
}) {
  if (!name) return <>--</>;
  return (
    <div className="profile-user">
      <Avatar name={name} url={avatar} sm />
      <div>
        <div className="profile-user-name">
          {name}
          {currentUserId && userId === currentUserId && (
            <span className="user-chip-badge">It's you</span>
          )}
        </div>
        {designation && <div className="profile-user-role">{designation}</div>}
      </div>
    </div>
  );
}

function tabFromSearch(value: string | null): TabKey {
  if (value === 'deals' || value === 'notes' || value === 'profile') return value;
  return 'profile';
}

function exportNotesCsv(notes: LeadNote[], leadName: string) {
  const header = ['Note Title', 'Note Type', 'Created', 'Details'];
  const rows = notes.map((n) => {
    const details = n.details.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return [n.title, n.note_type, fmtDate(n.created_at), details]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(',');
  });
  const csv = [header.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${leadName.replace(/\s+/g, '-').toLowerCase() || 'lead'}-notes.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function exportDealsCsv(deals: Deal[], leadName: string) {
  const header = [
    'Id', 'Deal Name', 'Lead Name', 'Contact Details', 'Value',
    'Close Date', 'Next Follow Up', 'Deal Agent', 'Deal Watcher', 'Stage',
  ];
  const rows = deals.map((d) =>
    [
      d.id,
      d.name,
      d.lead_name || '',
      d.contact_details || '',
      money(d.value, d.currency),
      fmtDate(d.close_date),
      fmtDate(d.next_follow_up),
      d.agent_name || '',
      d.watcher_name || '',
      d.stage_name || '',
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(',')
  );
  const csv = [header.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${leadName.replace(/\s+/g, '-').toLowerCase() || 'lead'}-deals.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function LeadDetail() {
  const { id } = useParams<{ id: string }>();
  const leadId = Number(id);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = useSelector(selectCurrentUser);

  const [tab, setTab] = useState<TabKey>(() => tabFromSearch(searchParams.get('tab')));
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(Boolean((location.state as { edit?: boolean } | null)?.edit));
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [noteDrawer, setNoteDrawer] = useState<{ mode: 'add' } | { mode: 'edit'; id: number } | null>(null);
  const [dealDrawer, setDealDrawer] = useState<{ mode: 'add' } | { mode: 'edit'; id: number } | null>(null);
  const [pendingNoteDeleteId, setPendingNoteDeleteId] = useState<number | null>(null);
  const [pendingDealDeleteId, setPendingDealDeleteId] = useState<number | null>(null);
  const [dealSearchInput, setDealSearchInput] = useState('');
  const [dealSearch, setDealSearch] = useState('');
  const [dealPipelineId, setDealPipelineId] = useState<string>('all');
  const menuRef = useRef<HTMLDivElement>(null);

  const { data: lead, isLoading, isError } = useGetLeadQuery(leadId, { skip: !leadId });
  const { data: pipelines = [] } = useGetPipelinesQuery(undefined, { skip: tab !== 'deals' });
  const dealQueryArgs = useMemo(
    () => ({
      lead_contact_id: leadId,
      search: dealSearch || undefined,
      pipeline_id: dealPipelineId === 'all' ? undefined : dealPipelineId,
    }),
    [leadId, dealSearch, dealPipelineId]
  );
  const { data: deals = [], isLoading: dealsLoading, isFetching: dealsFetching } = useGetDealsQuery(
    dealQueryArgs,
    { skip: !leadId || tab !== 'deals' }
  );
  const activePipelineId =
    dealPipelineId !== 'all'
      ? dealPipelineId
      : deals[0]?.pipeline_id || pipelines.find((p) => p.is_default)?.id || pipelines[0]?.id;
  const { data: stages = [] } = useGetStagesQuery(
    { pipeline_id: activePipelineId },
    { skip: !activePipelineId || tab !== 'deals' }
  );
  const { data: notes = [], isLoading: notesLoading } = useGetLeadNotesQuery(leadId, {
    skip: !leadId || tab !== 'notes',
  });

  const [deleteLead] = useDeleteLeadMutation();
  const [convertLeadToClient] = useConvertLeadToClientMutation();
  const [deleteNote] = useDeleteLeadNoteMutation();
  const [deleteDeal] = useDeleteDealMutation();
  const [updateDealStage] = useUpdateDealStageMutation();

  useEffect(() => {
    const t = window.setTimeout(() => setDealSearch(dealSearchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [dealSearchInput]);

  useEffect(() => {
    if (dealPipelineId !== 'all' || !pipelines.length) return;
    const def = pipelines.find((p) => p.is_default) || pipelines[0];
    if (def) setDealPipelineId(String(def.id));
  }, [pipelines, dealPipelineId]);

  useEffect(() => {
    if ((location.state as { edit?: boolean } | null)?.edit) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    const next = tabFromSearch(searchParams.get('tab'));
    setTab(next);
  }, [searchParams]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const switchTab = (next: TabKey) => {
    setTab(next);
    if (next === 'profile') setSearchParams({}, { replace: true });
    else setSearchParams({ tab: next }, { replace: true });
  };

  const dealColumns = useMemo<MRT_ColumnDef<Deal>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'Id',
        size: 70,
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<number>()}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Deal Name',
        Cell: ({ row }) => (
          <button
            type="button"
            className="cell-link"
            onClick={() => setDealDrawer({ mode: 'edit', id: row.original.id })}
          >
            {row.original.name}
          </button>
        ),
      },
      {
        accessorKey: 'lead_name',
        header: 'Lead Name',
        Cell: ({ cell }) => cell.getValue<string>() || '--',
      },
      {
        accessorKey: 'contact_details',
        header: 'Contact Details',
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        id: 'value',
        header: 'Value',
        accessorFn: (row) => row.value,
        Cell: ({ row }) => (
          <span className="cell-primary">{money(row.original.value, row.original.currency)}</span>
        ),
      },
      {
        accessorKey: 'close_date',
        header: 'Close Date',
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'next_follow_up',
        header: 'Next Follow Up',
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        id: 'agent',
        header: 'Deal Agent',
        accessorFn: (row) => row.agent_name,
        Cell: ({ row }) =>
          row.original.agent_name ? (
            <div className="name-cell">
              <Avatar name={row.original.agent_name} sm />
              <span>{row.original.agent_name}</span>
            </div>
          ) : (
            '--'
          ),
      },
      {
        id: 'watcher',
        header: 'Deal Watcher',
        accessorFn: (row) => row.watcher_name,
        Cell: ({ row }) =>
          row.original.watcher_name ? (
            <div className="name-cell">
              <Avatar name={row.original.watcher_name} sm />
              <span>{row.original.watcher_name}</span>
            </div>
          ) : (
            '--'
          ),
      },
      {
        id: 'stage',
        header: 'Stage',
        size: 170,
        accessorFn: (row) => row.stage_name,
        Cell: ({ row }) => {
          const deal = row.original;
          const pipelineStages = stages.filter(
            (s) => !deal.pipeline_id || String(s.pipeline_id) === String(deal.pipeline_id)
          );
          const list = pipelineStages.length ? pipelineStages : stages;
          const color = list.find((s) => String(s.id) === String(deal.stage_id))?.color || deal.stage_color;
          return (
            <div className="select-with-dot stage-inline">
              <span className="badge-dot" style={{ background: color || '#facc15' }} />
              <select
                className="form-control form-control-sm"
                value={deal.stage_id}
                onChange={(e) => {
                  void updateDealStage({ id: deal.id, stage_id: Number(e.target.value) });
                }}
              >
                {list.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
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
            onEdit={() => setDealDrawer({ mode: 'edit', id: row.original.id })}
            onDelete={() => setPendingDealDeleteId(row.original.id)}
          />
        ),
      },
    ],
    [stages, updateDealStage]
  );

  const noteColumns = useMemo<MRT_ColumnDef<LeadNote>[]>(
    () => [
      {
        accessorKey: 'title',
        header: 'Note Title',
        Cell: ({ row }) => (
          <button
            type="button"
            className="cell-link"
            onClick={() => setNoteDrawer({ mode: 'edit', id: row.original.id })}
          >
            {row.original.title}
          </button>
        ),
      },
      {
        accessorKey: 'note_type',
        header: 'Note Type',
        size: 120,
        Cell: ({ cell }) => {
          const type = String(cell.getValue<string>() || 'public');
          return (
            <span className={`note-type-pill note-type-${type}`}>
              {type.charAt(0).toUpperCase() + type.slice(1)}
            </span>
          );
        },
      },
      {
        accessorKey: 'created_at',
        header: 'Created',
        size: 130,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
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
            onEdit={() => setNoteDrawer({ mode: 'edit', id: row.original.id })}
            onDelete={() => setPendingNoteDeleteId(row.original.id)}
          />
        ),
      },
    ],
    []
  );

  const handleDelete = () => {
    setMenuOpen(false);
    setDeleteOpen(true);
  };

  const confirmDelete = async () => {
    if (!lead) return;
    setDeleting(true);
    try {
      await deleteLead(lead.id).unwrap();
      setDeleteOpen(false);
      navigate('/leads', { replace: true });
    } catch {
      setDeleting(false);
      window.alert('Failed to delete lead.');
    }
  };

  const confirmDeleteNote = async () => {
    if (pendingNoteDeleteId == null) return;
    await deleteNote({ leadId, id: pendingNoteDeleteId });
    setPendingNoteDeleteId(null);
  };

  const confirmDeleteDeal = async () => {
    if (pendingDealDeleteId == null) return;
    await deleteDeal(pendingDealDeleteId);
    setPendingDealDeleteId(null);
  };

  const handleConvert = async () => {
    if (!lead) return;
    if (!window.confirm(`Convert "${displayName(lead)}" to a client?`)) return;
    try {
      await convertLeadToClient(lead.id).unwrap();
      window.alert('Lead converted to client successfully.');
      setMenuOpen(false);
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Failed to convert.')
          : 'Failed to convert.';
      window.alert(message);
    }
  };

  if (!leadId || isError) {
    return (
      <>
        <Header title="Lead Contact" breadcrumb="Lead Contact" />
        <div className="page-body">
          <div className="empty-state">Lead not found. <Link to="/leads">Back to list</Link></div>
        </div>
      </>
    );
  }

  if (isLoading || !lead) {
    return (
      <>
        <Header title="Lead Contact" breadcrumb="Lead Contact" />
        <div className="page-body"><div className="page-loading">Loading…</div></div>
      </>
    );
  }

  const title = displayName(lead);

  return (
    <>
      <Header title={title} breadcrumb={`Lead Contact • ${title}`} />
      <div className="page-body">
        <PageTabs
          items={[
            { value: 'profile', label: 'Profile' },
            { value: 'deals', label: 'Deals' },
            { value: 'notes', label: 'Notes' },
          ]}
          value={tab}
          onChange={(value) => switchTab(value as TabKey)}
        />

        {tab === 'profile' && (
          <div className="detail-card">
            <div className="detail-card-head">
              <h2>Profile Info</h2>
              <div className="detail-actions" ref={menuRef}>
                <button
                  type="button"
                  className="actions-btn"
                  aria-label="Actions"
                  onClick={() => setMenuOpen((o) => !o)}
                >
                  <IconDots size={16} />
                </button>
                {menuOpen && (
                  <div className="actions-menu detail-actions-menu">
                    <button type="button" onClick={() => { setMenuOpen(false); setEditOpen(true); }}>
                      Edit
                    </button>
                    <button type="button" className="danger" onClick={handleDelete}>
                      Delete
                    </button>
                    <button type="button" onClick={() => void handleConvert()}>
                      Change To Client
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="profile-grid">
              <ProfileRow label="Name">{title}</ProfileRow>
              <ProfileRow label="Email">{dash(lead.email)}</ProfileRow>
              <ProfileRow label="Added By">
                <UserCell
                  name={lead.added_by_name}
                  avatar={lead.added_by_avatar}
                  designation={lead.added_by_designation}
                  userId={lead.added_by}
                  currentUserId={currentUser?.id}
                />
              </ProfileRow>
              <ProfileRow label="Lead Owner">
                <UserCell
                  name={lead.lead_owner_name}
                  avatar={lead.lead_owner_avatar}
                  designation={lead.lead_owner_designation}
                  userId={lead.lead_owner_id}
                  currentUserId={currentUser?.id}
                />
              </ProfileRow>
              <ProfileRow label="Source">{dash(lead.lead_source_name)}</ProfileRow>
              <ProfileRow label="Company Name">{dash(lead.company_name)}</ProfileRow>
              <ProfileRow label="Website">
                {lead.website ? (
                  <a href={lead.website.startsWith('http') ? lead.website : `https://${lead.website}`} target="_blank" rel="noreferrer">
                    {lead.website}
                  </a>
                ) : (
                  '--'
                )}
              </ProfileRow>
              <ProfileRow label="Mobile">{dash(lead.mobile)}</ProfileRow>
              <ProfileRow label="Office Phone Number">{dash(lead.office_phone)}</ProfileRow>
              <ProfileRow label="Country">{dash(lead.country)}</ProfileRow>
              <ProfileRow label="State">{dash(lead.state)}</ProfileRow>
              <ProfileRow label="City">{dash(lead.city)}</ProfileRow>
              <ProfileRow label="Postal code">{dash(lead.postal_code)}</ProfileRow>
              <ProfileRow label="Address">{dash(lead.address)}</ProfileRow>
              <ProfileRow label="Created">{fmtDate(lead.created_at)}</ProfileRow>
            </div>
          </div>
        )}

        {tab === 'deals' && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <button type="button" className="btn btn-primary" onClick={() => setDealDrawer({ mode: 'add' })}>
                <IconPlus size={16} /> Add Deal
              </button>
              <button
                type="button"
                className="btn"
                disabled={!deals.length}
                onClick={() => exportDealsCsv(deals, title)}
              >
                <IconExport size={16} /> Export
              </button>
            </div>

            <div className="toolbar">
              <div className="toolbar-field">
                <span className="toolbar-label">Pipeline</span>
                <select
                  className="toolbar-select"
                  value={dealPipelineId}
                  onChange={(e) => setDealPipelineId(e.target.value)}
                >
                  {pipelines.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="search-box" style={{ marginLeft: 'auto' }}>
                <IconSearch size={16} />
                <input
                  placeholder="Start typing to search"
                  value={dealSearchInput}
                  onChange={(e) => setDealSearchInput(e.target.value)}
                />
              </div>
            </div>

            <DataTable
              columns={dealColumns}
              data={deals}
              isLoading={dealsLoading || dealsFetching}
              getRowId={(row) => String(row.id)}
              tableOptions={{
                localization: {
                  noRecordsToDisplay: 'No data available in table',
                },
              }}
            />
          </>
        )}

        {tab === 'notes' && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <button type="button" className="btn btn-primary" onClick={() => setNoteDrawer({ mode: 'add' })}>
                <IconPlus size={16} /> Add Note
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => exportNotesCsv(notes, title)}
                disabled={!notes.length}
              >
                <IconExport size={16} /> Export
              </button>
            </div>

            <DataTable
              columns={noteColumns}
              data={notes}
              isLoading={notesLoading}
              getRowId={(row) => String(row.id)}
              tableOptions={{
                localization: {
                  noRecordsToDisplay: 'No data available in table',
                },
              }}
            />
          </>
        )}
      </div>

      <SlideOver open={editOpen} title="Update Lead Contact Info" onClose={() => setEditOpen(false)}>
        <LeadForm key={`edit-${lead.id}`} id={lead.id} onClose={() => setEditOpen(false)} />
      </SlideOver>

      <SlideOver
        open={Boolean(noteDrawer)}
        title={noteDrawer?.mode === 'edit' ? 'Update Lead Note' : 'Add Lead Note'}
        onClose={() => setNoteDrawer(null)}
      >
        {noteDrawer && (
          <LeadNoteForm
            key={noteDrawer.mode === 'edit' ? `note-${noteDrawer.id}` : 'note-add'}
            leadId={leadId}
            noteId={noteDrawer.mode === 'edit' ? noteDrawer.id : undefined}
            onClose={() => setNoteDrawer(null)}
          />
        )}
      </SlideOver>

      <SlideOver
        open={Boolean(dealDrawer)}
        title={dealDrawer?.mode === 'edit' ? 'Update Deal info' : 'Add Deal info'}
        onClose={() => setDealDrawer(null)}
      >
        {dealDrawer && (
          <DealForm
            key={dealDrawer.mode === 'edit' ? `deal-${dealDrawer.id}` : 'deal-add'}
            id={dealDrawer.mode === 'edit' ? dealDrawer.id : undefined}
            defaultLeadId={dealDrawer.mode === 'add' ? leadId : undefined}
            defaultLeadName={dealDrawer.mode === 'add' ? title : undefined}
            defaultContactDetails={dealDrawer.mode === 'add' ? (lead.email || lead.mobile || '') : undefined}
            onClose={() => setDealDrawer(null)}
          />
        )}
      </SlideOver>

      <ConfirmDialog
        open={deleteOpen}
        loading={deleting}
        onCancel={() => { if (!deleting) setDeleteOpen(false); }}
        onConfirm={() => void confirmDelete()}
      />

      <ConfirmDialog
        open={pendingNoteDeleteId != null}
        message="You will not be able to recover the deleted note!"
        onCancel={() => setPendingNoteDeleteId(null)}
        onConfirm={() => void confirmDeleteNote()}
      />

      <ConfirmDialog
        open={pendingDealDeleteId != null}
        message="You will not be able to recover the deleted record!"
        onCancel={() => setPendingDealDeleteId(null)}
        onConfirm={() => void confirmDeleteDeal()}
      />
    </>
  );
}
