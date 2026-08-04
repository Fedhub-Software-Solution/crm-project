import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from '../leads/dateRanges';
import {
  useGetTasksQuery,
  useGetTaskStatusesQuery,
  useGetProjectsQuery,
} from '../../shared/api/api';
import { Avatar, fmtDate } from '../../shared/components/common';
import { IconExport, IconFilter, IconBoard, IconCalendar } from '../../shared/components/Icons';
import type { ProjectTask } from '../../shared/types';

interface PieSlice {
  name: string;
  color: string;
  count: number;
  value: number;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

function StatusPieChart({ slices }: { slices: PieSlice[] }) {
  const total = slices.reduce((sum, s) => sum + s.count, 0);
  if (!total) {
    return (
      <div className="task-report-pie-empty">
        <div className="task-report-pie-empty-circle" />
        <p>No data available for the selected filters.</p>
      </div>
    );
  }

  if (slices.length === 1) {
    return (
      <div className="task-report-pie-wrap">
        <svg viewBox="0 0 220 220" className="task-report-pie">
          <circle cx="110" cy="110" r="90" fill={slices[0].color} />
        </svg>
        <div className="task-report-legend">
          {slices.map((s) => (
            <div key={s.name} className="task-report-legend-item">
              <span className="task-report-legend-dot" style={{ background: s.color }} />
              <span>{s.name}</span>
              <strong>{s.count}</strong>
            </div>
          ))}
        </div>
      </div>
    );
  }

  let angle = 0;
  const paths = slices.map((s) => {
    const sweep = (s.count / total) * 360;
    const start = angle;
    const end = angle + sweep;
    angle = end;
    return { ...s, d: describeArc(110, 110, 90, start, end) };
  });

  return (
    <div className="task-report-pie-wrap">
      <svg viewBox="0 0 220 220" className="task-report-pie">
        {paths.map((p) => (
          <path key={p.name} d={p.d} fill={p.color}>
            <title>{`${p.name}: ${p.count}`}</title>
          </path>
        ))}
      </svg>
      <div className="task-report-legend">
        {slices.map((s) => (
          <div key={s.name} className="task-report-legend-item">
            <span className="task-report-legend-dot" style={{ background: s.color }} />
            <span>{s.name}</span>
            <strong>{s.count}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function isOverdue(due?: string | null, withoutDue?: boolean, status?: string | null) {
  if (withoutDue || !due) return false;
  if (String(status || '').toLowerCase() === 'completed') return false;
  const d = new Date(due);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return d < today;
}

export default function TaskReport() {
  const navigate = useNavigate();
  const [duration, setDuration] = useState<DurationKey>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [projectId, setProjectId] = useState('all');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  const dateRange = useMemo(
    () => rangeForDuration(duration, customFrom, customTo),
    [duration, customFrom, customTo]
  );

  const queryArgs = useMemo(
    () => ({
      search: search || undefined,
      from: dateRange.from ? dateRange.from.slice(0, 10) : undefined,
      to: dateRange.to ? dateRange.to.slice(0, 10) : undefined,
      status: statusFilter !== 'all' ? statusFilter : undefined,
      project_id: projectId !== 'all' ? projectId : undefined,
      date_field: 'due' as const,
    }),
    [search, dateRange.from, dateRange.to, statusFilter, projectId]
  );

  const { data: tasks = [], isLoading, isFetching } = useGetTasksQuery(queryArgs);
  const { data: statuses = [] } = useGetTaskStatusesQuery();
  const { data: projects = [] } = useGetProjectsQuery({});

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const slices = useMemo(() => {
    const map = new Map<string, PieSlice>();
    for (const task of tasks) {
      const name = task.status_name || 'Unknown';
      const color = task.status_color || '#94a3b8';
      const existing = map.get(name);
      if (existing) existing.count += 1;
      else map.set(name, { name, color, count: 1, value: 0 });
    }
    // Prefer known status order from statuses lookup
    const ordered: PieSlice[] = [];
    for (const s of statuses) {
      const hit = map.get(s.name);
      if (hit) {
        ordered.push(hit);
        map.delete(s.name);
      }
    }
    for (const rest of map.values()) ordered.push(rest);
    return ordered;
  }, [tasks, statuses]);

  const handleExport = () => {
    if (!tasks.length) {
      window.alert('No tasks to export.');
      return;
    }
    const header = ['Code', 'Task', 'Project', 'Client', 'Due Date', 'Assigned To', 'Status'];
    const rows = tasks.map((t) => [
      t.code || '',
      t.title,
      t.project_name || '',
      t.client_company || t.client_name || '',
      t.without_due_date ? '' : fmtDate(t.due_date),
      t.assignee_name || '',
      t.status_name || '',
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'task-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = useMemo<MRT_ColumnDef<ProjectTask>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Code',
        size: 100,
        Cell: ({ cell }) => <span className="cell-primary">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'title',
        header: 'Task',
        size: 260,
        Cell: ({ row }) => (
          <button
            type="button"
            className="cell-link"
            onClick={() => navigate(`/work/tasks/${row.original.id}`)}
          >
            {row.original.title}
          </button>
        ),
      },
      {
        accessorKey: 'project_name',
        header: 'Project',
        size: 220,
        Cell: ({ cell }) => cell.getValue<string>() || '--',
      },
      {
        id: 'client',
        header: 'Client',
        size: 180,
        Cell: ({ row }) => (
          <span className="cell-muted">
            {row.original.client_company || row.original.client_name || '--'}
          </span>
        ),
      },
      {
        accessorKey: 'due_date',
        header: 'Due Date',
        size: 120,
        Cell: ({ row }) => {
          if (row.original.without_due_date || !row.original.due_date) return <span className="cell-muted">--</span>;
          const overdue = isOverdue(row.original.due_date, row.original.without_due_date, row.original.status_name);
          return (
            <span className={overdue ? 'text-danger' : 'cell-muted'}>
              {fmtDate(row.original.due_date)}
            </span>
          );
        },
      },
      {
        accessorKey: 'assignee_name',
        header: 'Assigned to',
        size: 140,
        Cell: ({ row }) =>
          row.original.assignee_name ? (
            <div className="cell-user">
              <Avatar name={row.original.assignee_name} url={row.original.assignee_avatar} sm />
            </div>
          ) : (
            '--'
          ),
      },
      {
        accessorKey: 'status_name',
        header: 'Status',
        size: 160,
        Cell: ({ row }) => (
          <span className="stage-pill">
            <span
              className="badge-dot"
              style={{ background: row.original.status_color || '#94a3b8' }}
            />
            {row.original.status_name || '--'}
          </span>
        ),
      },
    ],
    [navigate]
  );

  return (
    <>
      <Header title="Task Report" breadcrumb="Task Report" />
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
                <option key={opt.value} value={opt.value}>
                  {opt.value === 'custom' ? 'Start Date To End Date' : opt.label}
                </option>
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
              {statuses.map((s) => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="toolbar-field">
            <span className="toolbar-label">Project</span>
            <select
              className="toolbar-select"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              <option value="all">All</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className={`btn btn-filter${showAdvanced ? ' is-active' : ''}`}
            style={{ marginLeft: 'auto' }}
            onClick={() => setShowAdvanced((v) => !v)}
          >
            <IconFilter size={15} /> Filters
          </button>
        </div>

        {showAdvanced && (
          <div className="toolbar toolbar-advanced">
            <div className="toolbar-field" style={{ flex: 1 }}>
              <span className="toolbar-label">Search</span>
              <input
                className="toolbar-select"
                style={{ minWidth: 240, flex: 1 }}
                placeholder="Search task, code, project, client…"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>
          </div>
        )}

        <div className="task-report-chart-card">
          <button type="button" className="task-report-expand" title="Chart" aria-label="Chart">
            ⤢
          </button>
          <StatusPieChart slices={slices} />
        </div>

        <div className="task-report-table-toolbar">
          <button type="button" className="btn" onClick={handleExport}>
            <IconExport size={16} /> Export
          </button>
          <div className="ws-layout-toggle">
            <button type="button" className="active" title="List" aria-label="List">
              <IconBoard size={14} />
            </button>
            <button type="button" title="Calendar" aria-label="Calendar" disabled>
              <IconCalendar size={14} />
            </button>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={tasks}
          isLoading={isLoading || isFetching}
          getRowId={(row) => String(row.id)}
          tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
        />
      </div>
    </>
  );
}
