import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import SlideOver from '../../shared/components/SlideOver';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import ProjectForm from './ProjectForm';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from '../leads/dateRanges';
import {
  useGetProjectsQuery,
  useDeleteProjectMutation,
  useDuplicateProjectMutation,
  usePinProjectMutation,
  useArchiveProjectMutation,
  useGetProjectStatusesQuery,
} from '../../shared/api/api';
import { RowActions, Avatar, fmtDate } from '../../shared/components/common';
import {
  IconPlus,
  IconExport,
  IconSearch,
  IconTemplate,
  IconFilter,
  IconBoard,
  IconCalendar,
} from '../../shared/components/Icons';
import type { Project, ProjectMemberUser } from '../../shared/types';

const PROGRESS_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: '0-20', label: '0% - 20%' },
  { value: '21-40', label: '21% - 40%' },
  { value: '41-60', label: '41% - 60%' },
  { value: '61-80', label: '61% - 80%' },
  { value: '81-100', label: '81% - 100%' },
];

function downloadProjectsCsv(projects: Project[]) {
  const header = [
    'Code',
    'Project Name',
    'Members',
    'Start Date',
    'Deadline',
    'Client',
    'Client Company',
    'Status',
    'Progress',
    'Department',
    'Category',
    'Budget',
    'Currency',
  ];
  const rows = projects.map((p) => [
    p.code || '',
    p.name || '',
    (p.member_users || []).map((m) => m.name).join('; ') || p.members || '',
    fmtDate(p.start_date),
    p.without_deadline ? '' : fmtDate(p.deadline),
    p.client_name || '',
    p.client_company || '',
    p.status || '',
    String(p.progress ?? 0),
    p.department || '',
    p.category_name || '',
    p.budget != null ? String(p.budget) : '',
    p.currency || '',
  ]);
  const csv = [header, ...rows]
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `projects-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function MemberAvatars({ members }: { members?: ProjectMemberUser[] }) {
  const list = members || [];
  if (!list.length) return <span className="cell-muted">--</span>;
  const visible = list.slice(0, 3);
  const extra = list.length - visible.length;
  return (
    <div className="member-avatars">
      {visible.map((m) => (
        <Avatar key={m.id} name={m.name} url={m.avatar_url} sm />
      ))}
      {extra > 0 && <span className="member-avatars-more">+{extra}</span>}
    </div>
  );
}

function ProgressStatus({ progress, status }: { progress: number; status: string }) {
  const pct = Math.max(0, Math.min(100, Number(progress) || 0));
  const color = pct >= 80 ? '#16a34a' : pct >= 40 ? '#f59e0b' : '#3b82f6';
  return (
    <div className="project-status-cell">
      <div className="project-progress-track">
        <div className="project-progress-fill" style={{ width: `${pct}%`, background: color }} />
      </div>
      <div className="project-status-label">
        <span className="badge-dot" style={{ background: '#3b82f6' }} />
        <span>{status || 'in progress'}</span>
      </div>
    </div>
  );
}

export default function Projects() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [duration, setDuration] = useState<DurationKey>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [status, setStatus] = useState('all');
  const [progress, setProgress] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');
  const [projectDrawer, setProjectDrawer] = useState<{ mode: 'add' } | { mode: 'edit'; id: number } | null>(null);

  const { data: projectStatuses = [] } = useGetProjectStatusesQuery();

  const dateRange = useMemo(
    () => rangeForDuration(duration, customFrom, customTo),
    [duration, customFrom, customTo]
  );

  const queryArgs = useMemo(
    () => ({
      search: search || undefined,
      from: dateRange.from,
      to: dateRange.to,
      status: status === 'all' ? undefined : status,
      progress: progress === 'all' ? undefined : progress,
    }),
    [search, dateRange.from, dateRange.to, status, progress]
  );

  const { data: projects = [], isLoading, isFetching } = useGetProjectsQuery(queryArgs);
  const [deleteProject] = useDeleteProjectMutation();
  const [duplicateProject] = useDuplicateProjectMutation();
  const [pinProject] = usePinProjectMutation();
  const [archiveProject] = useArchiveProjectMutation();

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const handleExport = () => {
    if (!projects.length) {
      window.alert('No projects to export for the current filters.');
      return;
    }
    downloadProjectsCsv(projects);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteProject(pendingDelete.id).unwrap();
      setPendingDelete(null);
    } catch {
      window.alert('Failed to delete project.');
    } finally {
      setDeleting(false);
    }
  };

  const columns = useMemo<MRT_ColumnDef<Project>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Code',
        size: 90,
        Cell: ({ cell }) => <span className="cell-primary">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Project Name',
        Cell: ({ row }) => (
          <button
            type="button"
            className="cell-link"
            onClick={() => navigate(`/work/projects/${row.original.id}`)}
          >
            {row.original.is_pinned ? '★ ' : ''}
            {row.original.name}
          </button>
        ),
      },
      {
        id: 'members',
        header: 'Members',
        size: 140,
        enableSorting: false,
        Cell: ({ row }) => <MemberAvatars members={row.original.member_users} />,
      },
      {
        accessorKey: 'start_date',
        header: 'Start Date',
        size: 120,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'deadline',
        header: 'Deadline',
        size: 120,
        Cell: ({ row }) => (
          <span className="cell-muted">
            {row.original.without_deadline ? '--' : fmtDate(row.original.deadline)}
          </span>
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
        id: 'status',
        header: 'Status',
        size: 150,
        accessorFn: (row) => row.progress,
        Cell: ({ row }) => (
          <ProgressStatus progress={row.original.progress} status={row.original.status} />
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
            onView={() => navigate(`/work/projects/${row.original.id}`)}
            onEdit={() => setProjectDrawer({ mode: 'edit', id: row.original.id })}
            onDuplicate={() =>
              void duplicateProject(row.original.id)
                .unwrap()
                .then(() => setToast('Project duplicated.'))
                .catch(() => window.alert('Failed to duplicate project.'))
            }
            onGanttChart={() => navigate(`/work/projects/${row.original.id}`)}
            onPublicGanttChart={() => {
              const url = `${window.location.origin}/projects/public-gantt/${row.original.public_token}`;
              void navigator.clipboard.writeText(url).then(() => setToast('Public Gantt link copied.'));
            }}
            onPublicTaskBoard={() => {
              const url = `${window.location.origin}/projects/public-board/${row.original.public_token}`;
              void navigator.clipboard.writeText(url).then(() => setToast('Public Task Board link copied.'));
            }}
            onPin={() =>
              void pinProject(row.original.id)
                .unwrap()
                .then((p) => setToast(p.is_pinned ? 'Project pinned.' : 'Project unpinned.'))
            }
            onArchive={() =>
              void archiveProject(row.original.id)
                .unwrap()
                .then(() => setToast('Project archived.'))
            }
            onDelete={() => setPendingDelete(row.original)}
          />
        ),
      },
    ],
    [navigate, duplicateProject, pinProject, archiveProject]
  );

  return (
    <>
      <Header title="Projects" breadcrumb="Projects" />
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
              <input type="date" className="toolbar-select" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} aria-label="Start date" />
              <span className="toolbar-label">to</span>
              <input type="date" className="toolbar-select" value={customTo} onChange={(e) => setCustomTo(e.target.value)} aria-label="End date" />
            </div>
          )}

          <div className="toolbar-field">
            <span className="toolbar-label">Status</span>
            <select className="toolbar-select" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">All</option>
              {projectStatuses.map((s) => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="toolbar-field">
            <span className="toolbar-label">Progress</span>
            <select className="toolbar-select" value={progress} onChange={(e) => setProgress(e.target.value)}>
              {PROGRESS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          <div className="search-box toolbar-search">
            <IconSearch size={16} />
            <input placeholder="Start typing to search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
          </div>

          <button type="button" className="btn">
            <IconFilter size={16} /> Filters
          </button>
        </div>

        <div className="projects-toolbar-row">
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={() => setProjectDrawer({ mode: 'add' })}>
              <IconPlus size={16} /> Add Project
            </button>
            <button type="button" className="btn" onClick={handleExport}>
              <IconExport size={16} /> Export
            </button>
          </div>
          <div className="projects-view-toggles">
            <button type="button" className="view-toggle is-active" title="List view" aria-label="List view">
              <IconBoard size={16} />
            </button>
            <button type="button" className="view-toggle" title="Board view" aria-label="Board view" disabled>
              <IconTemplate size={16} />
            </button>
            <button type="button" className="view-toggle" title="Calendar view" aria-label="Calendar view" disabled>
              <IconCalendar size={16} />
            </button>
            <button type="button" className="view-toggle" title="Timeline view" aria-label="Timeline view" disabled>
              <IconFilter size={16} />
            </button>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={projects}
          isLoading={isLoading || isFetching}
          enableRowSelection={false}
          getRowId={(row) => String(row.id)}
        />
      </div>

      <SlideOver
        open={Boolean(projectDrawer)}
        title={projectDrawer?.mode === 'edit' ? 'Update Project' : 'Add Project'}
        onClose={() => setProjectDrawer(null)}
      >
        {projectDrawer && (
          <ProjectForm
            key={projectDrawer.mode === 'edit' ? `edit-${projectDrawer.id}` : 'add'}
            id={projectDrawer.mode === 'edit' ? projectDrawer.id : undefined}
            onClose={() => setProjectDrawer(null)}
            onSaved={() => setProjectDrawer(null)}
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
