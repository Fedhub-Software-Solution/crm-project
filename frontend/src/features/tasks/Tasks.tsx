import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from '../leads/dateRanges';
import {
  useGetTasksQuery,
  useDeleteTaskMutation,
  useDuplicateTaskMutation,
  usePinTaskMutation,
  useUpdateGlobalTaskStatusMutation,
  useGetTaskStatusesQuery,
} from '../../shared/api/api';
import { RowActions, Avatar, fmtDate } from '../../shared/components/common';
import {
  IconPlus,
  IconExport,
  IconImport,
  IconSearch,
  IconFilter,
  IconBoard,
  IconCalendar,
  IconUsers,
} from '../../shared/components/Icons';
import type { ProjectTask } from '../../shared/types';

function PriorityBadge({ priority }: { priority?: string }) {
  const p = (priority || 'Medium').toLowerCase();
  const cls = p === 'high' ? 'priority-high' : p === 'low' ? 'priority-low' : 'priority-medium';
  return <span className={`priority-badge ${cls}`}>{priority || 'Medium'}</span>;
}

function isOverdue(due?: string | null, withoutDue?: boolean, status?: string | null) {
  if (withoutDue || !due) return false;
  if (String(status || '').toLowerCase() === 'completed') return false;
  const d = new Date(due);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return d < today;
}

export default function Tasks() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [duration, setDuration] = useState<DurationKey>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [statusFilter, setStatusFilter] = useState('hide_completed');
  const [myTasksOnly, setMyTasksOnly] = useState(false);
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ProjectTask | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');

  const dateRange = useMemo(
    () => rangeForDuration(duration, customFrom, customTo),
    [duration, customFrom, customTo]
  );

  const queryArgs = useMemo(
    () => ({
      search: search || undefined,
      from: dateRange.from ? dateRange.from.slice(0, 10) : undefined,
      to: dateRange.to ? dateRange.to.slice(0, 10) : undefined,
      hide_completed: statusFilter === 'hide_completed' ? 'true' : undefined,
      status: statusFilter !== 'all' && statusFilter !== 'hide_completed' ? statusFilter : undefined,
      my_tasks: myTasksOnly ? 'true' : undefined,
      pinned: pinnedOnly ? 'true' : undefined,
    }),
    [search, dateRange.from, dateRange.to, statusFilter, myTasksOnly, pinnedOnly]
  );

  const { data: tasks = [], isLoading, isFetching } = useGetTasksQuery(queryArgs);
  const { data: statuses = [] } = useGetTaskStatusesQuery();
  const [deleteTask] = useDeleteTaskMutation();
  const [duplicateTask] = useDuplicateTaskMutation();
  const [pinTask] = usePinTaskMutation();
  const [updateStatus] = useUpdateGlobalTaskStatusMutation();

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
      await deleteTask(pendingDelete.id).unwrap();
      setPendingDelete(null);
    } catch {
      window.alert('Failed to delete task.');
    } finally {
      setDeleting(false);
    }
  };

  const columns = useMemo<MRT_ColumnDef<ProjectTask>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Code',
        size: 100,
        Cell: ({ cell, row }) => (
          <span className="cell-primary">
            {row.original.is_pinned ? '★ ' : ''}
            {cell.getValue<string>() || '--'}
          </span>
        ),
      },
      {
        accessorKey: 'title',
        header: 'Task',
        Cell: ({ row }) => (
          <button type="button" className="cell-link task-title-btn" onClick={() => navigate(`/work/tasks/${row.original.id}`)}>
            <span className="cell-primary">{row.original.title}</span>
            <span className="task-meta-row">
              <PriorityBadge priority={row.original.priority} />
              <span className="cell-muted">{row.original.project_name || '--'}</span>
            </span>
          </button>
        ),
      },
      {
        accessorKey: 'completed_on',
        header: 'Completed On',
        size: 120,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'start_date',
        header: 'Start Date',
        size: 120,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'due_date',
        header: 'Due Date',
        size: 120,
        Cell: ({ row }) => {
          const overdue = isOverdue(row.original.due_date, row.original.without_due_date, row.original.status_name);
          return (
            <span className={overdue ? 'text-danger' : 'cell-muted'}>
              {row.original.without_due_date ? '--' : fmtDate(row.original.due_date)}
            </span>
          );
        },
      },
      {
        id: 'estimated',
        header: 'Estimated Time',
        size: 120,
        Cell: ({ row }) => row.original.estimated_time_label || '0s',
      },
      {
        id: 'logged',
        header: 'Hours Logged',
        size: 120,
        Cell: ({ row }) => (
          <span className={Number(row.original.logged_minutes) > 0 ? 'text-danger' : 'cell-muted'}>
            {row.original.hours_logged_label || '0s'}
          </span>
        ),
      },
      {
        id: 'assignee',
        header: 'Assigned To',
        size: 100,
        Cell: ({ row }) =>
          row.original.assignee_name ? (
            <Avatar name={row.original.assignee_name} url={row.original.assignee_avatar} sm />
          ) : (
            '--'
          ),
      },
      {
        id: 'status',
        header: 'Status',
        size: 150,
        Cell: ({ row }) => {
          const statusOptions = statuses.length
            ? statuses
            : row.original.status_id
              ? [{ id: row.original.status_id, name: row.original.status_name || 'Status', color: row.original.status_color || '#64748b', sort_order: 0 }]
              : [];
          return (
            <div className="task-status-cell">
              <span className="badge-dot" style={{ background: row.original.status_color || '#64748b' }} />
              <select
                className="toolbar-select"
                value={row.original.status_name || ''}
                onChange={(e) =>
                  void updateStatus({ id: row.original.id, status_name: e.target.value })
                    .unwrap()
                    .catch(() => window.alert('Failed to update status.'))
                }
              >
                {statusOptions.map((s) => (
                  <option key={s.name} value={s.name}>{s.name}</option>
                ))}
                {row.original.status_name &&
                  !statusOptions.some((s) => s.name === row.original.status_name) && (
                    <option value={row.original.status_name}>{row.original.status_name}</option>
                  )}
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
            onView={() => navigate(`/work/tasks/${row.original.id}`)}
            onEdit={() => navigate(`/work/tasks/${row.original.id}/edit`)}
            onDuplicate={() =>
              void duplicateTask(row.original.id)
                .unwrap()
                .then(() => setToast('Task duplicated.'))
                .catch(() => window.alert('Failed to duplicate task.'))
            }
            onPin={() =>
              void pinTask(row.original.id)
                .unwrap()
                .then((t) => setToast(t.is_pinned ? 'Task pinned.' : 'Task unpinned.'))
            }
            pinLabel="Pin Task"
            onDelete={() => setPendingDelete(row.original)}
          />
        ),
      },
    ],
    [navigate, statuses, updateStatus, duplicateTask, pinTask]
  );

  return (
    <>
      <Header title="Tasks" breadcrumb="Tasks" />
      {toast && <div className="toast-success">{toast}</div>}
      <div className="page-body">
        <div className="toolbar toolbar-deals">
          <div className="toolbar-field">
            <span className="toolbar-label">Duration</span>
            <select className="toolbar-select" value={duration} onChange={(e) => setDuration(e.target.value as DurationKey)}>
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
            <select className="toolbar-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="hide_completed">Hide Completed Task</option>
              <option value="all">All</option>
              {statuses.map((s) => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="search-box toolbar-search">
            <IconSearch size={16} />
            <input placeholder="Start typing to search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
          </div>
          <button type="button" className="btn"><IconFilter size={16} /> Filters</button>
        </div>

        <div className="projects-toolbar-row">
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={() => navigate('/work/tasks/create')}>
              <IconPlus size={16} /> Add Task
            </button>
            <button type="button" className="btn"><IconImport size={16} /> Import</button>
            <button
              type="button"
              className={`btn ${myTasksOnly ? 'btn-primary' : ''}`}
              onClick={() => setMyTasksOnly((v) => !v)}
            >
              <IconUsers size={16} /> My Tasks
            </button>
            <button type="button" className="btn">Recurring Task</button>
            <button type="button" className="btn"><IconExport size={16} /> Export</button>
          </div>
          <div className="projects-view-toggles">
            <button type="button" className="view-toggle is-active" title="List view" aria-label="List view">
              <IconBoard size={16} />
            </button>
            <button type="button" className="view-toggle" title="Board view" disabled aria-label="Board view">
              <IconBoard size={16} />
            </button>
            <button type="button" className="view-toggle" title="Calendar view" disabled aria-label="Calendar view">
              <IconCalendar size={16} />
            </button>
            <button
              type="button"
              className={`view-toggle ${pinnedOnly ? 'is-active' : ''}`}
              title="Pinned tasks"
              aria-label="Pinned tasks"
              onClick={() => setPinnedOnly((v) => !v)}
            >
              ★
            </button>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={tasks}
          isLoading={isLoading || isFetching}
          getRowId={(row) => String(row.id)}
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
