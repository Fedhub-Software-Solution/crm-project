import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from '../leads/dateRanges';
import {
  useGetExpenseReportQuery,
  useGetExpenseCategoriesQuery,
  useGetUsersQuery,
  useGetProjectsQuery,
} from '../../shared/api/api';
import { Avatar, money, fmtDate } from '../../shared/components/common';
import { IconExport, IconCalendar, IconBoard } from '../../shared/components/Icons';
import type {
  ExpenseReportCategorySlice,
  ExpenseReportRow,
  ExpenseReportSeriesPoint,
} from '../../shared/types';

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function fmtRangeDisplay(from: string, to: string) {
  const f = (s: string) => {
    const [y, m, d] = s.split('-');
    return `${d}-${m}-${y}`;
  };
  return `${f(from)} To ${f(to)}`;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeDonut(cx: number, cy: number, r: number, inner: number, start: number, end: number) {
  const large = end - start > 180 ? 1 : 0;
  const s1 = polarToCartesian(cx, cy, r, end);
  const e1 = polarToCartesian(cx, cy, r, start);
  const s2 = polarToCartesian(cx, cy, inner, end);
  const e2 = polarToCartesian(cx, cy, inner, start);
  return [
    `M ${s1.x} ${s1.y}`,
    `A ${r} ${r} 0 ${large} 0 ${e1.x} ${e1.y}`,
    `L ${e2.x} ${e2.y}`,
    `A ${inner} ${inner} 0 ${large} 1 ${s2.x} ${s2.y}`,
    'Z',
  ].join(' ');
}

function ExpenseLineChart({ points }: { points: ExpenseReportSeriesPoint[] }) {
  const w = 560;
  const h = 260;
  const pad = { t: 24, r: 20, b: 40, l: 48 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;

  if (!points.length) {
    return <div className="fr-chart-empty">No expense data for this period.</div>;
  }

  const amounts = points.map((p) => p.amount);
  const maxY = Math.max(...amounts) * 1.15 || 10;
  const minY = Math.min(0, Math.min(...amounts));
  const span = Math.max(maxY - minY, 1);
  const n = Math.max(points.length - 1, 1);

  const coords = points.map((p, i) => {
    const x = pad.l + (i / n) * plotW;
    const y = pad.t + plotH - ((p.amount - minY) / span) * plotH;
    return { ...p, x, y };
  });
  const path = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const yTicks = 5;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="fr-svg" preserveAspectRatio="xMidYMid meet">
      {Array.from({ length: yTicks + 1 }, (_, i) => {
        const val = minY + (span / yTicks) * i;
        const y = pad.t + plotH - ((val - minY) / span) * plotH;
        return (
          <g key={i}>
            <line x1={pad.l} y1={y} x2={w - pad.r} y2={y} stroke="#eef0f3" />
            <text x={pad.l - 8} y={y + 4} textAnchor="end" className="fr-axis-text">
              {Math.round(val)}
            </text>
          </g>
        );
      })}
      <path d={path} fill="none" stroke="#3b82f6" strokeWidth="2.5" />
      {coords.map((c) => (
        <circle key={c.date} cx={c.x} cy={c.y} r="5" fill="#3b82f6" stroke="#fff" strokeWidth="2">
          <title>{`${c.label}: ${money(c.amount)}`}</title>
        </circle>
      ))}
      {coords.map((c) => (
        <text key={`l-${c.date}`} x={c.x} y={h - 12} textAnchor="middle" className="fr-axis-text">
          {c.label}
        </text>
      ))}
    </svg>
  );
}

function CategoryDonut({ slices }: { slices: ExpenseReportCategorySlice[] }) {
  if (slices.length < 2) {
    return (
      <div className="er-not-enough">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M3 3v18h18" /><path d="M7 16v-5" /><path d="M12 16V8" /><path d="M17 16v-8" />
        </svg>
        <div>- Not enough data -</div>
      </div>
    );
  }

  const total = slices.reduce((s, x) => s + x.amount, 0);
  if (!total) {
    return (
      <div className="er-not-enough">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M3 3v18h18" /><path d="M7 16v-5" /><path d="M12 16V8" /><path d="M17 16v-8" />
        </svg>
        <div>- Not enough data -</div>
      </div>
    );
  }

  let angle = 0;
  const paths = slices.map((s) => {
    const sweep = (s.amount / total) * 360;
    const start = angle;
    const end = angle + Math.max(sweep, 0.01);
    angle = end;
    return { ...s, d: describeDonut(90, 90, 78, 48, start, end) };
  });

  return (
    <div className="fr-donut-wrap">
      <svg viewBox="0 0 180 180" className="fr-donut">
        {paths.map((p) => (
          <path key={p.category} d={p.d} fill={p.color}>
            <title>{`${p.category}: ${money(p.amount)}`}</title>
          </path>
        ))}
      </svg>
      <div className="fr-donut-legend">
        {slices.map((s) => (
          <div key={s.category} className="fr-donut-legend-item">
            <span className="fr-legend-swatch" style={{ background: s.color }} />
            <span title={s.category}>{s.category}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const STATUS_COLOR: Record<string, string> = {
  approved: '#22c55e',
  pending: '#f59e0b',
  rejected: '#ef4444',
};

export default function ExpenseReport() {
  const navigate = useNavigate();
  const [duration, setDuration] = useState<DurationKey>('this_month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [employeeId, setEmployeeId] = useState('all');
  const [projectId, setProjectId] = useState('all');
  const [layout, setLayout] = useState<'chart' | 'table'>('chart');

  const dateRange = useMemo(
    () => rangeForDuration(duration, customFrom, customTo),
    [duration, customFrom, customTo]
  );

  const from = useMemo(() => {
    if (dateRange.from) return dateRange.from.slice(0, 10);
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  }, [dateRange.from]);

  const to = useMemo(() => {
    if (duration === 'custom') return customTo || todayStr();
    if (!dateRange.to) return todayStr();
    // rangeForDuration returns exclusive end — convert to inclusive YYYY-MM-DD
    const d = new Date(dateRange.to);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }, [duration, customTo, dateRange.to]);

  const queryArgs = useMemo(
    () => ({
      from,
      to,
      category_id: categoryId === 'all' ? undefined : categoryId,
      employee_id: employeeId === 'all' ? undefined : employeeId,
      project_id: projectId === 'all' ? undefined : projectId,
    }),
    [from, to, categoryId, employeeId, projectId]
  );

  const { data, isLoading, isFetching } = useGetExpenseReportQuery(queryArgs);
  const { data: categories = [] } = useGetExpenseCategoriesQuery();
  const { data: users = [] } = useGetUsersQuery();
  const { data: projects = [] } = useGetProjectsQuery({});

  const expenses = data?.expenses || [];
  const series = data?.timeSeries || [];
  const byCategory = data?.byCategory || [];
  const totalExpenses = data?.kpis.totalExpenses || 0;
  const displayFrom = data?.range.from || from;
  const displayTo = data?.range.to || to;

  const handleExport = () => {
    if (!expenses.length) {
      window.alert('No expenses to export.');
      return;
    }
    const header = [
      'Item Name', 'Price', 'Price (USD)', 'Employee', 'Purchased From',
      'Bank Account', 'Purchase Date', 'Category', 'Status',
    ];
    const rows = expenses.map((e) => [
      e.item_name,
      String(e.price),
      String(e.price_usd),
      e.employee_name || '',
      e.purchased_from || '',
      e.bank_account || '',
      e.purchase_date || '',
      e.category_name || '',
      e.status,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'expense-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = useMemo<MRT_ColumnDef<ExpenseReportRow>[]>(
    () => [
      {
        accessorKey: 'item_name',
        header: 'Item Name',
        size: 200,
        Cell: ({ row }) => (
          <button
            type="button"
            className="cell-link"
            onClick={() => navigate(`/finance/expenses/${row.original.id}`)}
          >
            {row.original.item_name}
          </button>
        ),
      },
      {
        accessorKey: 'price',
        header: 'Price',
        size: 110,
        Cell: ({ row }) => money(row.original.price, row.original.currency),
      },
      {
        accessorKey: 'price_usd',
        header: 'Price (USD)',
        size: 120,
        Cell: ({ cell }) => money(cell.getValue<number>(), 'USD'),
      },
      {
        id: 'employee',
        header: 'Employees',
        size: 160,
        Cell: ({ row }) =>
          row.original.employee_name ? (
            <div className="cell-user er-employee-cell">
              <Avatar
                name={row.original.employee_name}
                url={row.original.employee_avatar}
                sm
              />
              <div>
                <div className="cell-primary">{row.original.employee_name}</div>
                {row.original.employee_designation && (
                  <div className="cell-muted">{row.original.employee_designation}</div>
                )}
              </div>
            </div>
          ) : (
            '--'
          ),
      },
      {
        accessorKey: 'purchased_from',
        header: 'Purchased From',
        size: 140,
        Cell: ({ cell }) => cell.getValue<string>() || '--',
      },
      {
        accessorKey: 'bank_account',
        header: 'Bank Account',
        size: 140,
        Cell: ({ cell }) => cell.getValue<string>() || '--',
      },
      {
        accessorKey: 'purchase_date',
        header: 'Purchase Date',
        size: 120,
        Cell: ({ cell }) => fmtDate(cell.getValue<string>()),
      },
      {
        id: 'bill',
        header: 'Bill',
        size: 80,
        Cell: ({ row }) =>
          row.original.bill_url ? (
            <a href={row.original.bill_url} target="_blank" rel="noreferrer" className="cell-link">
              {row.original.bill_name || 'View'}
            </a>
          ) : (
            '--'
          ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        size: 120,
        Cell: ({ cell }) => {
          const status = cell.getValue<string>() || 'Pending';
          return (
            <span className="stage-pill">
              <span
                className="badge-dot"
                style={{ background: STATUS_COLOR[status.toLowerCase()] || '#94a3b8' }}
              />
              {status}
            </span>
          );
        },
      },
    ],
    [navigate]
  );

  return (
    <>
      <Header title="Expense Report" breadcrumb="Expense Report" />
      <div className="page-body expense-report-page">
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
            {duration !== 'custom' && (
              <span className="fr-duration-text">{fmtRangeDisplay(displayFrom, displayTo)}</span>
            )}
          </div>

          {duration === 'custom' && (
            <div className="toolbar-field toolbar-dates">
              <input
                type="date"
                className="toolbar-select"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
              />
              <span className="toolbar-label">to</span>
              <input
                type="date"
                className="toolbar-select"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
              />
            </div>
          )}

          <div className="toolbar-field">
            <span className="toolbar-label">Category</span>
            <select
              className="toolbar-select"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="all">All</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="toolbar-field">
            <span className="toolbar-label">Employee</span>
            <select
              className="toolbar-select"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
            >
              <option value="all">All</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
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

          <div className="ws-layout-toggle" style={{ marginLeft: 'auto' }}>
            <button
              type="button"
              className={layout === 'chart' ? 'active' : ''}
              title="Charts"
              onClick={() => setLayout('chart')}
            >
              <IconCalendar size={14} />
            </button>
            <button
              type="button"
              className={layout === 'table' ? 'active' : ''}
              title="Table"
              onClick={() => setLayout('table')}
            >
              <IconBoard size={14} />
            </button>
          </div>
        </div>

        {(isLoading || isFetching) && <div className="fr-loading">Loading expense report…</div>}

        {layout === 'chart' && (
          <>
            <div className="er-kpi-row">
              <div className="fr-kpi-card er-kpi-card">
                <div>
                  <div className="fr-kpi-label">Total Expenses</div>
                  <div className="fr-kpi-value">{money(totalExpenses)}</div>
                </div>
                <span className="fr-kpi-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <rect x="3" y="4" width="18" height="16" rx="2" />
                    <path d="M7 9h10M7 13h6" />
                  </svg>
                </span>
              </div>
            </div>

            <div className="fr-charts-row">
              <div className="fr-card fr-card-main">
                <div className="fr-card-head">
                  <h3>Expense Report</h3>
                </div>
                <ExpenseLineChart points={series} />
              </div>
              <div className="fr-card fr-card-side">
                <div className="fr-card-head">
                  <h3>Expense Category Report</h3>
                </div>
                <CategoryDonut slices={byCategory} />
              </div>
            </div>
          </>
        )}

        <div className="task-report-table-toolbar">
          <button type="button" className="btn" onClick={handleExport}>
            <IconExport size={16} /> Export
          </button>
        </div>

        <DataTable
          columns={columns}
          data={expenses}
          isLoading={isLoading || isFetching}
          getRowId={(row) => String(row.id)}
          tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
        />
      </div>
    </>
  );
}
