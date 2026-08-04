import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import SlideOver from '../../shared/components/SlideOver';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import PageTabs from '../../shared/components/PageTabs';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import DealForm from './DealForm';
import DealFollowUpForm from './DealFollowUpForm';
import DealProposalForm from './DealProposalForm';
import DealNoteForm from './DealNoteForm';
import { Avatar, RowActions, money, fmtDate } from '../../shared/components/common';
import { IconDots, IconPlus, IconMail, IconPhone, IconFile } from '../../shared/components/Icons';
import {
  useCreateDealFileMutation,
  useDeleteDealFileMutation,
  useDeleteDealFollowUpMutation,
  useDeleteDealMutation,
  useDeleteDealNoteMutation,
  useDeleteDealProposalMutation,
  useGetDealFilesQuery,
  useGetDealFollowUpsQuery,
  useGetDealHistoryQuery,
  useGetDealNotesQuery,
  useGetDealProposalsQuery,
  useGetDealQuery,
} from '../../shared/api/api';
import type { DealFile, DealFollowUp, DealHistoryItem, DealNote, DealProposal } from '../../shared/types';

const TABS = ['Files', 'Follow Up', 'Proposal', 'Notes', 'History'] as const;
type TabName = (typeof TABS)[number];

const tabSlug = (tab: TabName) => tab.toLowerCase().replace(/\s+/g, '-');
const dash = (value?: string | null) => (value && String(value).trim() ? value : '--');

function tabFromSlug(value: string | null): TabName {
  const found = TABS.find((tab) => tabSlug(tab) === value);
  return found || 'Files';
}

function formatFileSize(size?: number | null) {
  if (!size) return '--';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

async function readFileAsDataUrl(file: File): Promise<{ url: string; size: number; mime: string }> {
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('File must be under 5MB');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ url: String(reader.result), size: file.size, mime: file.type });
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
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
}: {
  name?: string | null;
  avatar?: string | null;
  designation?: string | null;
}) {
  if (!name) return <>--</>;
  return (
    <div className="profile-user">
      <Avatar name={name} url={avatar} sm />
      <div>
        <div className="profile-user-name">{name}</div>
        {designation && <div className="profile-user-role">{designation}</div>}
      </div>
    </div>
  );
}

export default function DealDetail() {
  const { id } = useParams<{ id: string }>();
  const dealId = Number(id);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const initialTab = tabFromSlug(requestedTab);

  const [activeTab, setActiveTab] = useState<TabName>(initialTab);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(
    Boolean((location.state as { edit?: boolean } | null)?.edit)
  );
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [followUpDrawer, setFollowUpDrawer] = useState<{ mode: 'add' } | { mode: 'edit'; id: number } | null>(null);
  const [proposalDrawer, setProposalDrawer] = useState<{ mode: 'add' } | { mode: 'edit'; id: number } | null>(null);
  const [noteDrawer, setNoteDrawer] = useState<{ mode: 'add' } | { mode: 'edit'; id: number } | null>(null);
  const [pendingFileDeleteId, setPendingFileDeleteId] = useState<number | null>(null);
  const [pendingFollowUpDeleteId, setPendingFollowUpDeleteId] = useState<number | null>(null);
  const [pendingProposalDeleteId, setPendingProposalDeleteId] = useState<number | null>(null);
  const [pendingNoteDeleteId, setPendingNoteDeleteId] = useState<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: deal, isLoading, isError } = useGetDealQuery(dealId, { skip: !dealId });
  const { data: files = [], isLoading: filesLoading } = useGetDealFilesQuery(dealId, {
    skip: !dealId || activeTab !== 'Files',
  });
  const { data: followUps = [], isLoading: followUpsLoading } = useGetDealFollowUpsQuery(dealId, {
    skip: !dealId || activeTab !== 'Follow Up',
  });
  const { data: proposals = [], isLoading: proposalsLoading } = useGetDealProposalsQuery(dealId, {
    skip: !dealId || activeTab !== 'Proposal',
  });
  const { data: notes = [], isLoading: notesLoading } = useGetDealNotesQuery(dealId, {
    skip: !dealId || activeTab !== 'Notes',
  });
  const { data: history = [], isLoading: historyLoading } = useGetDealHistoryQuery(dealId, {
    skip: !dealId || activeTab !== 'History',
  });

  const [deleteDeal] = useDeleteDealMutation();
  const [createFile] = useCreateDealFileMutation();
  const [deleteFile] = useDeleteDealFileMutation();
  const [deleteFollowUp] = useDeleteDealFollowUpMutation();
  const [deleteProposal] = useDeleteDealProposalMutation();
  const [deleteNote] = useDeleteDealNoteMutation();

  useEffect(() => {
    if ((location.state as { edit?: boolean } | null)?.edit) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [menuOpen]);

  const switchTab = (tab: TabName) => {
    setActiveTab(tab);
    if (tab === 'Files') setSearchParams({}, { replace: true });
    else setSearchParams({ tab: tabSlug(tab) }, { replace: true });
  };

  const confirmDelete = async () => {
    if (!dealId) return;
    setDeleting(true);
    try {
      await deleteDeal(dealId).unwrap();
      navigate('/deals');
    } catch {
      setDeleting(false);
    }
  };

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !dealId) return;
    setUploadError('');
    setUploading(true);
    try {
      const payload = await readFileAsDataUrl(file);
      await createFile({
        dealId,
        file_name: file.name,
        file_url: payload.url,
        file_size: payload.size,
        mime_type: payload.mime,
      }).unwrap();
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Could not upload file.');
    } finally {
      setUploading(false);
    }
  };

  const fileColumns = useMemo<MRT_ColumnDef<DealFile>[]>(
    () => [
      {
        accessorKey: 'file_name',
        header: 'File Name',
        Cell: ({ row }) => (
          <a href={row.original.file_url} download={row.original.file_name} className="cell-link">
            {row.original.file_name}
          </a>
        ),
      },
      {
        id: 'size',
        header: 'Size',
        size: 100,
        accessorFn: (row) => row.file_size,
        Cell: ({ row }) => <span className="cell-muted">{formatFileSize(row.original.file_size)}</span>,
      },
      {
        accessorKey: 'created_at',
        header: 'Uploaded',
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
          <RowActions onDelete={() => setPendingFileDeleteId(row.original.id)} />
        ),
      },
    ],
    []
  );

  const followUpColumns = useMemo<MRT_ColumnDef<DealFollowUp>[]>(
    () => [
      {
        accessorKey: 'next_follow_up',
        header: 'Next Follow Up',
        Cell: ({ cell }) => <span className="cell-primary">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'remark',
        header: 'Remark',
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        size: 120,
        Cell: ({ cell }) => {
          const status = String(cell.getValue<string>() || 'pending');
          return (
            <span className={`note-type-pill note-type-${status === 'completed' ? 'public' : 'private'}`}>
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </span>
          );
        },
      },
      {
        id: 'user',
        header: 'Added By',
        accessorFn: (row) => row.user_name,
        Cell: ({ row }) =>
          row.original.user_name ? (
            <div className="name-cell">
              <Avatar name={row.original.user_name} url={row.original.user_avatar} sm />
              <span>{row.original.user_name}</span>
            </div>
          ) : (
            '--'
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
            onEdit={() => setFollowUpDrawer({ mode: 'edit', id: row.original.id })}
            onDelete={() => setPendingFollowUpDeleteId(row.original.id)}
          />
        ),
      },
    ],
    []
  );

  const proposalColumns = useMemo<MRT_ColumnDef<DealProposal>[]>(
    () => [
      {
        accessorKey: 'title',
        header: 'Title',
        Cell: ({ row }) => (
          <button
            type="button"
            className="cell-link"
            onClick={() => setProposalDrawer({ mode: 'edit', id: row.original.id })}
          >
            {row.original.title}
          </button>
        ),
      },
      {
        id: 'amount',
        header: 'Amount',
        accessorFn: (row) => row.amount,
        Cell: ({ row }) => <span className="cell-primary">{money(row.original.amount, deal?.currency)}</span>,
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
        size: 120,
        Cell: ({ cell }) => {
          const status = String(cell.getValue<string>() || 'draft');
          return <span className={`proposal-status proposal-status-${status}`}>{status}</span>;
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
            onEdit={() => setProposalDrawer({ mode: 'edit', id: row.original.id })}
            onDelete={() => setPendingProposalDeleteId(row.original.id)}
          />
        ),
      },
    ],
    [deal?.currency]
  );

  const noteColumns = useMemo<MRT_ColumnDef<DealNote>[]>(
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
          return <span className={`note-type-pill note-type-${type}`}>{type.charAt(0).toUpperCase() + type.slice(1)}</span>;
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

  if (!dealId) return <div className="page-loading">Invalid deal.</div>;
  if (isLoading) return <div className="page-loading">Loading deal…</div>;
  if (isError || !deal) return <div className="page-loading">Deal not found.</div>;

  const leadEmail = deal.lead_email || deal.contact_details || '';
  const leadMobile = deal.lead_mobile || '';

  return (
    <>
      <Header title={deal.name} breadcrumb={`Deals • ${deal.name}`} />

      <div className="page-body">
        <div className="deal-profile-layout">
          <div className="detail-card">
            <div className="detail-card-head">
              <h2>Deal Info</h2>
              <div className="detail-actions" ref={menuRef}>
                <button type="button" className="actions-btn" aria-label="Actions" onClick={() => setMenuOpen((o) => !o)}>
                  <IconDots size={16} />
                </button>
                {menuOpen && (
                  <div className="actions-menu detail-actions-menu">
                    <button type="button" onClick={() => { setMenuOpen(false); setEditOpen(true); }}>Edit</button>
                    <button type="button" className="danger" onClick={() => { setMenuOpen(false); setDeleteOpen(true); }}>Delete</button>
                    <button type="button" onClick={() => { setMenuOpen(false); setFollowUpDrawer({ mode: 'add' }); }}>Add Follow Up</button>
                  </div>
                )}
              </div>
            </div>

            <div className="deal-pipeline-trail">
              <span className="deal-pipeline-step">
                <span className="badge-dot" style={{ background: 'var(--primary)' }} />
                {dash(deal.pipeline_name)}
              </span>
              <span className="deal-pipeline-arrow">→</span>
              <span className="deal-pipeline-step">
                <span className="badge-dot" style={{ background: deal.stage_color || '#22c55e' }} />
                {dash(deal.stage_name)}
              </span>
            </div>

            <div className="profile-grid client-profile-grid">
              <ProfileRow label="Deal Name">{deal.name}</ProfileRow>
              <ProfileRow label="Lead Contact">
                {deal.lead_contact_id && deal.lead_name ? (
                  <Link to={`/leads/${deal.lead_contact_id}`} className="cell-link">{deal.lead_name}</Link>
                ) : dash(deal.lead_name)}
              </ProfileRow>
              <ProfileRow label="Email">{dash(leadEmail)}</ProfileRow>
              <ProfileRow label="Company Name">{dash(deal.lead_company_name)}</ProfileRow>
              <ProfileRow label="Deal Category">{dash(deal.category)}</ProfileRow>
              <ProfileRow label="Deal Agent">
                <UserCell name={deal.agent_name} avatar={deal.agent_avatar} designation={deal.agent_designation} />
              </ProfileRow>
              <ProfileRow label="Deal Watcher">
                <UserCell name={deal.watcher_name} avatar={deal.watcher_avatar} designation={deal.watcher_designation} />
              </ProfileRow>
              <ProfileRow label="Close Date">{fmtDate(deal.close_date)}</ProfileRow>
              <ProfileRow label="Deal Value">{money(deal.value, deal.currency)}</ProfileRow>
              <ProfileRow label="Products">{dash(deal.products)}</ProfileRow>
            </div>
          </div>

          <div className="detail-card deal-contact-card">
            <div className="detail-card-head"><h2>Lead Contact Detail</h2></div>
            <div className="profile-grid client-profile-grid">
              <ProfileRow label="Lead Contact">
                {deal.lead_contact_id && deal.lead_name ? (
                  <Link to={`/leads/${deal.lead_contact_id}`} className="cell-link">{deal.lead_name}</Link>
                ) : dash(deal.lead_name)}
              </ProfileRow>
              <ProfileRow label="Email">{dash(leadEmail)}</ProfileRow>
              <ProfileRow label="Mobile">{dash(leadMobile)}</ProfileRow>
              <ProfileRow label="Company Name">{dash(deal.lead_company_name)}</ProfileRow>
            </div>
            <div className="deal-contact-actions">
              {leadEmail ? (
                <a href={`mailto:${leadEmail}`} className="deal-contact-btn"><IconMail size={16} /> Email</a>
              ) : (
                <button type="button" className="deal-contact-btn" disabled><IconMail size={16} /> Email</button>
              )}
              {leadMobile ? (
                <a href={`tel:${leadMobile}`} className="deal-contact-btn"><IconPhone size={16} /> Mobile</a>
              ) : (
                <button type="button" className="deal-contact-btn" disabled><IconPhone size={16} /> Mobile</button>
              )}
            </div>
          </div>
        </div>

        <PageTabs
          items={TABS.map((tab) => ({ value: tab, label: tab }))}
          value={activeTab}
          onChange={(value) => switchTab(value as TabName)}
        />

        {activeTab === 'Files' && (
          <div className="detail-card">
            <div className="detail-card-head">
              <input ref={fileInputRef} type="file" hidden onChange={(e) => void handleFilePick(e)} />
              <button
                type="button"
                className="deal-upload-link"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <IconPlus size={14} /> {uploading ? 'Uploading…' : 'Upload File'}
              </button>
            </div>
            {uploadError && <div className="form-error" style={{ padding: '0 22px 12px' }}>{uploadError}</div>}
            {files.length === 0 && !filesLoading ? (
              <div className="deal-files-empty">
                <IconFile size={28} />
                <span>- No file uploaded. -</span>
              </div>
            ) : (
              <DataTable
                columns={fileColumns}
                data={files}
                isLoading={filesLoading}
                getRowId={(row) => String(row.id)}
                tableOptions={{ localization: { noRecordsToDisplay: '- No file uploaded. -' } }}
              />
            )}
          </div>
        )}

        {activeTab === 'Follow Up' && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <button type="button" className="btn btn-primary" onClick={() => setFollowUpDrawer({ mode: 'add' })}>
                <IconPlus size={16} /> Add Follow Up
              </button>
            </div>
            <DataTable
              columns={followUpColumns}
              data={followUps}
              isLoading={followUpsLoading}
              getRowId={(row) => String(row.id)}
              tableOptions={{ localization: { noRecordsToDisplay: 'No follow up scheduled.' } }}
            />
          </>
        )}

        {activeTab === 'Proposal' && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <button type="button" className="btn btn-primary" onClick={() => setProposalDrawer({ mode: 'add' })}>
                <IconPlus size={16} /> Add Proposal
              </button>
            </div>
            <DataTable
              columns={proposalColumns}
              data={proposals}
              isLoading={proposalsLoading}
              getRowId={(row) => String(row.id)}
              tableOptions={{ localization: { noRecordsToDisplay: 'No proposal available.' } }}
            />
          </>
        )}

        {activeTab === 'Notes' && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <button type="button" className="btn btn-primary" onClick={() => setNoteDrawer({ mode: 'add' })}>
                <IconPlus size={16} /> Add Note
              </button>
            </div>
            <DataTable
              columns={noteColumns}
              data={notes}
              isLoading={notesLoading}
              getRowId={(row) => String(row.id)}
              tableOptions={{ localization: { noRecordsToDisplay: 'No notes available.' } }}
            />
          </>
        )}

        {activeTab === 'History' && (
          <div className="detail-card deal-history-card">
            {historyLoading ? (
              <div className="page-loading">Loading history…</div>
            ) : history.length === 0 ? (
              <div className="empty-state">No history available.</div>
            ) : (
              <ul className="deal-history-list">
                {history.map((item: DealHistoryItem) => (
                  <li key={item.id} className="deal-history-item">
                    <div className="deal-history-meta">
                      {item.user_name ? (
                        <Avatar name={item.user_name} url={item.user_avatar} sm />
                      ) : (
                        <div className="avatar avatar-sm">?</div>
                      )}
                      <div>
                        <div className="deal-history-action">{item.action}</div>
                        {item.details && <div className="deal-history-details">{item.details}</div>}
                        <div className="deal-history-date">{fmtDate(item.created_at)}</div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <SlideOver open={editOpen} title="Update Deal Info" onClose={() => setEditOpen(false)}>
        <DealForm key={`edit-${deal.id}`} id={deal.id} onClose={() => setEditOpen(false)} />
      </SlideOver>

      <SlideOver open={Boolean(followUpDrawer)} title={followUpDrawer?.mode === 'edit' ? 'Update Follow Up' : 'Add Follow Up'} onClose={() => setFollowUpDrawer(null)}>
        {followUpDrawer && (
          <DealFollowUpForm
            key={followUpDrawer.mode === 'edit' ? `fu-${followUpDrawer.id}` : 'fu-add'}
            dealId={dealId}
            followUpId={followUpDrawer.mode === 'edit' ? followUpDrawer.id : undefined}
            onClose={() => setFollowUpDrawer(null)}
          />
        )}
      </SlideOver>

      <SlideOver open={Boolean(proposalDrawer)} title={proposalDrawer?.mode === 'edit' ? 'Update Proposal' : 'Add Proposal'} onClose={() => setProposalDrawer(null)}>
        {proposalDrawer && (
          <DealProposalForm
            key={proposalDrawer.mode === 'edit' ? `prop-${proposalDrawer.id}` : 'prop-add'}
            dealId={dealId}
            proposalId={proposalDrawer.mode === 'edit' ? proposalDrawer.id : undefined}
            onClose={() => setProposalDrawer(null)}
          />
        )}
      </SlideOver>

      <SlideOver open={Boolean(noteDrawer)} title={noteDrawer?.mode === 'edit' ? 'Update Deal Note' : 'Add Deal Note'} onClose={() => setNoteDrawer(null)}>
        {noteDrawer && (
          <DealNoteForm
            key={noteDrawer.mode === 'edit' ? `note-${noteDrawer.id}` : 'note-add'}
            dealId={dealId}
            noteId={noteDrawer.mode === 'edit' ? noteDrawer.id : undefined}
            onClose={() => setNoteDrawer(null)}
          />
        )}
      </SlideOver>

      <ConfirmDialog open={deleteOpen} loading={deleting} onCancel={() => { if (!deleting) setDeleteOpen(false); }} onConfirm={() => void confirmDelete()} />

      <ConfirmDialog
        open={pendingFileDeleteId !== null}
        onCancel={() => setPendingFileDeleteId(null)}
        onConfirm={() => {
          if (pendingFileDeleteId != null) void deleteFile({ dealId, id: pendingFileDeleteId });
          setPendingFileDeleteId(null);
        }}
      />

      <ConfirmDialog
        open={pendingFollowUpDeleteId !== null}
        onCancel={() => setPendingFollowUpDeleteId(null)}
        onConfirm={() => {
          if (pendingFollowUpDeleteId != null) void deleteFollowUp({ dealId, id: pendingFollowUpDeleteId });
          setPendingFollowUpDeleteId(null);
        }}
      />

      <ConfirmDialog
        open={pendingProposalDeleteId !== null}
        onCancel={() => setPendingProposalDeleteId(null)}
        onConfirm={() => {
          if (pendingProposalDeleteId != null) void deleteProposal({ dealId, id: pendingProposalDeleteId });
          setPendingProposalDeleteId(null);
        }}
      />

      <ConfirmDialog
        open={pendingNoteDeleteId !== null}
        onCancel={() => setPendingNoteDeleteId(null)}
        onConfirm={() => {
          if (pendingNoteDeleteId != null) void deleteNote({ dealId, id: pendingNoteDeleteId });
          setPendingNoteDeleteId(null);
        }}
      />
    </>
  );
}
