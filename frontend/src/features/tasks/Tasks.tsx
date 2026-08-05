import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import SlideOver from '../../shared/components/SlideOver';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import TaskForm from './TaskForm';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from '../leads/dateRanges';
import {
  useGetTasksQuery,
  useDeleteTaskMutation,
  useDuplicateTaskMutation,
  usePinTaskMutation,
  useUpdateGlobalTaskStatusMutation,
  useGetTaskStatusesQuery,
  useGetProjectsQuery,
  useGetUsersQuery,
  useGetTaskPrioritiesQuery,
} from '../../shared/api/api';
import { RowActions, Avatar, fmtDate } from '../../shared/components/common';
import {
  IconPlus,
  IconExport,
  IconSearch,
  IconFilter,
  IconBoard,
  IconCalendar,
  IconUsers,
} from '../../shared/components/Icons';
import type { ProjectTask } from '../../shared/types';

type TaskDrawer = { mode: 'add' | 'edit'; id?: number };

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

function csvEscape(value: string | number | null | undefined) {
  const text = value == null ? '' : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function exportTasksCsv(rows: ProjectTask[], filename: string) {
  const header = [
    'Code', 'Task', 'Priority', 'Project', 'Status', 'Assigned To',
    'Start Date', 'Due Date', 'Completed On', 'Estimated', 'Hours Logged', 'Recurring',
  ];
  const lines = [
    header.join(','),
    ...rows.map((t) =>
      [
        t.code || '',
        t.title || '',
        t.priority || '',
        t.project_name || '',
        t.status_name || '',
        t.assignee_name || '',
        t.start_date || '',
        t.without_due_date ? '' : (t.due_date || ''),
        t.completed_on || '',
        t.estimated_time_label || '',
        t.hours_logged_label || '',
        t.is_recurring ? 'Yes' : 'No',
      ].map(csvEscape).join(',')
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Tasks() {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<'all' | 'recurring'>('all');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [duration, setDuration] = useState<DurationKey>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [statusFilter, setStatusFilter] = useState('hide_completed');
  const [myTasksOnly, setMyTasksOnly] = useState(false);
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [projectFilter, setProjectFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<ProjectTask | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');
  const [drawer, setDrawer] = useState<TaskDrawer | null>(null);

  const isRecurringView = viewMode === 'recurring';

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
      my_tasks: !isRecurringView && myTasksOnly ? 'true' : undefined,
      pinned: !isRecurringView && pinnedOnly ? 'true' : undefined,
      recurring: isRecurringView ? 'true' : undefined,
      project_id: projectFilter !== 'all' ? projectFilter : undefined,
      assigned_to: assigneeFilter !== 'all' ? assigneeFilter : undefined,
      priority: priorityFilter !== 'all' ? priorityFilter : undefined,
    }),
    [
      search, dateRange.from, dateRange.to, statusFilter, myTasksOnly, pinnedOnly,
      isRecurringView, projectFilter, assigneeFilter, priorityFilter,
    ]
  );

  const { data: tasks = [], isLoading, isFetching } = useGetTasksQuery(queryArgs);
  const { data: statuses = [] } = useGetTaskStatusesQuery();
  const { data: projects = [] } = useGetProjectsQuery({});
  const { data: users = [] } = useGetUsersQuery();
  const { data: priorities = [] } = useGetTaskPrioritiesQuery();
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
            onEdit={() => setDrawer({ mode: 'edit', id: row.original.id })}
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

  const activeFilterCount = [
    projectFilter !== 'all',
    assigneeFilter !== 'all',
    priorityFilter !== 'all',
  ].filter(Boolean).length;

  return (
    <>
      <Header
        title={isRecurringView ? 'Recurring Task' : 'Tasks'}
        breadcrumb={isRecurringView ? 'Tasks • Recurring Task' : 'Tasks'}
      />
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
          <button
            type="button"
            className={`btn ${filtersOpen || activeFilterCount ? 'btn-primary' : ''}`}
            onClick={() => setFiltersOpen((v) => !v)}
          >
            <IconFilter size={16} /> Filters{activeFilterCount ? ` (${activeFilterCount})` : ''}
          </button>
        </div>

        {filtersOpen && (
          <div className="toolbar toolbar-deals" style={{ marginTop: -6 }}>
            <div className="toolbar-field">
              <span className="toolbar-label">Project</span>
              <select className="toolbar-select" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
                <option value="all">All</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="toolbar-field">
              <span className="toolbar-label">Assigned To</span>
              <select className="toolbar-select" value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)}>
                <option value="all">All</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </div>
            <div className="toolbar-field">
              <span className="toolbar-label">Priority</span>
              <select className="toolbar-select" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
                <option value="all">All</option>
                {priorities.map((p) => (
                  <option key={p.id} value={p.name}>{p.name}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setProjectFilter('all');
                setAssigneeFilter('all');
                setPriorityFilter('all');
              }}
            >
              Clear
            </button>
          </div>
        )}

        <div className="projects-toolbar-row">
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {isRecurringView ? (
              <>
                <button type="button" className="btn btn-primary" onClick={() => setDrawer({ mode: 'add' })}>
                  <IconPlus size={16} /> Add Recurring Task
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => exportTasksCsv(tasks, `recurring-tasks-${new Date().toISOString().slice(0, 10)}.csv`)}
                >
                  <IconExport size={16} /> Export
                </button>
                <button type="button" className="btn" onClick={() => setViewMode('all')}>
                  Back to Tasks
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn btn-primary" onClick={() => setDrawer({ mode: 'add' })}>
                  <IconPlus size={16} /> Add Task
                </button>
                <button
                  type="button"
                  className={`btn ${myTasksOnly ? 'btn-primary' : ''}`}
                  onClick={() => setMyTasksOnly((v) => !v)}
                >
                  <IconUsers size={16} /> My Tasks
                </button>
                <button type="button" className="btn" onClick={() => setViewMode('recurring')}>
                  Recurring Task
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => exportTasksCsv(tasks, `tasks-${new Date().toISOString().slice(0, 10)}.csv`)}
                >
                  <IconExport size={16} /> Export
                </button>
              </>
            )}
          </div>
          {!isRecurringView && (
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
          )}
        </div>

        <DataTable
          columns={columns}
          data={tasks}
          isLoading={isLoading || isFetching}
          enableRowSelection={false}
          getRowId={(row) => String(row.id)}
        />
      </div>

      <SlideOver
        open={Boolean(drawer)}
        title={
          drawer?.mode === 'edit'
            ? (isRecurringView ? 'Update Recurring Task' : 'Update Task')
            : (isRecurringView ? 'Add Recurring Task' : 'Add Task')
        }
        onClose={() => setDrawer(null)}
      >
        {drawer && (
          <TaskForm
            key={drawer.mode === 'edit' ? `edit-${drawer.id}` : `add-${isRecurringView ? 'recurring' : 'task'}`}
            id={drawer.mode === 'edit' ? drawer.id : undefined}
            recurringMode={isRecurringView || undefined}
            onClose={() => setDrawer(null)}
            onSaved={(opts) => {
              if (!opts?.addMore) setDrawer(null);
            }}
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
