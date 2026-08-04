import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import {
  useGetFinanceReportQuery,
  useGetClientsQuery,
  useGetProjectsQuery,
} from '../../shared/api/api';
import { money, fmtDate } from '../../shared/components/common';
import { IconExport, IconFilter, IconInvoice, IconSearch } from '../../shared/components/Icons';
import type {
  FinanceReportProjectSlice,
  FinanceReportSeriesPoint,
  FinanceReportTxn,
} from '../../shared/types';

type ViewKey = 'days' | 'weeks' | 'month' | 'year' | 'custom';

const VIEW_OPTIONS: { value: ViewKey; label: string }[] = [
  { value: 'days', label: 'Day(s)' },
  { value: 'weeks', label: 'Week(s)' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
  { value: 'custom', label: 'Custom' },
];

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function daysAgoStr(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

function fmtRangeDisplay(from: string, to: string) {
  const f = (s: string) => {
    const [y, m, d] = s.split('-');
    return `${d}-${m}-${y}`;
  };
  return `${f(from)} To ${f(to)}`;
}

function rangeForView(view: ViewKey, customFrom: string, customTo: string) {
  const to = todayStr();
  if (view === 'custom') {
    return { from: customFrom || daysAgoStr(28), to: customTo || to };
  }
  if (view === 'year') {
    const y = new Date().getFullYear();
    return { from: `${y}-01-01`, to };
  }
  if (view === 'month') {
    const d = new Date();
    return { from: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`, to };
  }
  if (view === 'weeks') return { from: daysAgoStr(83), to };
  return { from: daysAgoStr(28), to };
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

function LineChart({ points }: { points: FinanceReportSeriesPoint[] }) {
  const w = 640;
  const h = 260;
  const pad = { t: 20, r: 16, b: 48, l: 52 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;
  const maxY = Math.max(10, ...points.map((p) => p.earnings)) * 1.1;
  const n = Math.max(points.length - 1, 1);

  const coords = points.map((p, i) => {
    const x = pad.l + (i / n) * plotW;
    const y = pad.t + plotH - (p.earnings / maxY) * plotH;
    return { ...p, x, y };
  });

  const path = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const yTicks = 5;
  const labelStep = Math.max(1, Math.ceil(coords.length / 8));

  if (!points.length) {
    return <div className="fr-chart-empty">No earnings in this period.</div>;
  }

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="fr-svg" preserveAspectRatio="xMidYMid meet">
      {Array.from({ length: yTicks + 1 }, (_, i) => {
        const val = (maxY / yTicks) * i;
        const y = pad.t + plotH - (val / maxY) * plotH;
        return (
          <g key={i}>
            <line x1={pad.l} y1={y} x2={w - pad.r} y2={y} stroke="#eef0f3" />
            <text x={pad.l - 8} y={y + 4} textAnchor="end" className="fr-axis-text">
              {val >= 1000 ? `${Math.round(val / 1000)}k` : Math.round(val)}
            </text>
          </g>
        );
      })}
      <path d={path} fill="none" stroke="#3b82f6" strokeWidth="2.5" />
      {coords.map((c) => (
        <circle key={c.date} cx={c.x} cy={c.y} r="4" fill="#3b82f6" stroke="#fff" strokeWidth="2">
          <title>{`${c.label}: ${money(c.earnings)}`}</title>
        </circle>
      ))}
      {coords.map((c, i) =>
        i % labelStep === 0 || i === coords.length - 1 ? (
          <text
            key={`l-${c.date}`}
            x={c.x}
            y={h - 14}
            textAnchor="middle"
            className="fr-axis-text"
          >
            {c.label}
          </text>
        ) : null
      )}
    </svg>
  );
}

function BarChart({ points }: { points: FinanceReportSeriesPoint[] }) {
  const w = 640;
  const h = 260;
  const pad = { t: 20, r: 16, b: 48, l: 52 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;
  const maxY = Math.max(10, ...points.map((p) => p.earnings)) * 1.1;
  const barW = Math.max(4, (plotW / Math.max(points.length, 1)) * 0.6);

  if (!points.length) {
    return <div className="fr-chart-empty">No earnings in this period.</div>;
  }

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="fr-svg" preserveAspectRatio="xMidYMid meet">
      {points.map((p, i) => {
        const x = pad.l + ((i + 0.5) / points.length) * plotW - barW / 2;
        const bh = (p.earnings / maxY) * plotH;
        const y = pad.t + plotH - bh;
        return (
          <g key={p.date}>
            <rect x={x} y={y} width={barW} height={Math.max(bh, 0)} fill="#3b82f6" rx="2">
              <title>{`${p.label}: ${money(p.earnings)}`}</title>
            </rect>
          </g>
        );
      })}
    </svg>
  );
}

function DonutChart({ slices }: { slices: FinanceReportProjectSlice[] }) {
  const total = slices.reduce((s, x) => s + x.amount, 0);
  if (!total) {
    return <div className="fr-chart-empty">No project earnings.</div>;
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
          <path key={p.project} d={p.d} fill={p.color}>
            <title>{`${p.project}: ${money(p.amount)}`}</title>
          </path>
        ))}
      </svg>
      <div className="fr-donut-legend">
        {slices.map((s) => (
          <div key={s.project} className="fr-donut-legend-item">
            <span className="fr-legend-swatch" style={{ background: s.color }} />
            <span title={s.project}>{s.project}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function MonthlyComparisonChart({
  current,
  previous,
  currentLabel,
  previousLabel,
}: {
  current: { label: string; amount: number }[];
  previous: { label: string; amount: number }[];
  currentLabel: string;
  previousLabel: string;
}) {
  const w = 560;
  const h = 260;
  const pad = { t: 24, r: 12, b: 56, l: 48 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;
  const maxY = Math.max(10, ...current.map((c) => c.amount), ...previous.map((p) => p.amount)) * 1.15;
  const groupW = plotW / 12;
  const barW = groupW * 0.32;

  return (
    <div>
      <div className="fr-legend-row">
        <span><i style={{ background: '#22c55e' }} />{currentLabel}</span>
        <span><i style={{ background: '#cbd5e1' }} />{previousLabel}</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="fr-svg" preserveAspectRatio="xMidYMid meet">
        {Array.from({ length: 5 }, (_, i) => {
          const val = (maxY / 4) * i;
          const y = pad.t + plotH - (val / maxY) * plotH;
          return (
            <g key={i}>
              <line x1={pad.l} y1={y} x2={w - pad.r} y2={y} stroke="#eef0f3" />
              <text x={pad.l - 6} y={y + 4} textAnchor="end" className="fr-axis-text">
                {val >= 1000 ? `${Math.round(val / 1000)},000` : Math.round(val)}
              </text>
            </g>
          );
        })}
        {current.map((c, i) => {
          const x0 = pad.l + i * groupW + groupW * 0.18;
          const h1 = (c.amount / maxY) * plotH;
          const h2 = (previous[i].amount / maxY) * plotH;
          return (
            <g key={c.label}>
              <rect
                x={x0}
                y={pad.t + plotH - h1}
                width={barW}
                height={Math.max(h1, 0)}
                fill="#22c55e"
                rx="1"
              >
                <title>{`${currentLabel} ${c.label}: ${money(c.amount)}`}</title>
              </rect>
              <rect
                x={x0 + barW + 2}
                y={pad.t + plotH - h2}
                width={barW}
                height={Math.max(h2, 0)}
                fill="#cbd5e1"
                rx="1"
              >
                <title>{`${previousLabel} ${c.label}: ${money(previous[i].amount)}`}</title>
              </rect>
              <text
                x={x0 + barW}
                y={h - 10}
                textAnchor="middle"
                className="fr-axis-text fr-axis-rotate"
                transform={`rotate(-35 ${x0 + barW} ${h - 10})`}
              >
                {c.label.toLowerCase()}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function TopClientsChart({
  clients,
}: {
  clients: { client: string; amount: number }[];
}) {
  const max = Math.max(1, ...clients.map((c) => c.amount));
  if (!clients.length) return <div className="fr-chart-empty">No client earnings.</div>;
  return (
    <div className="fr-hbar-list">
      {clients.map((c) => (
        <div key={c.client} className="fr-hbar-row">
          <div className="fr-hbar-label" title={c.client}>{c.client}</div>
          <div className="fr-hbar-track">
            <div className="fr-hbar-fill" style={{ width: `${(c.amount / max) * 100}%` }} />
          </div>
        </div>
      ))}
      <div className="fr-hbar-scale">
        <span>0</span>
        <span>{Math.round(max / 2).toLocaleString()}</span>
        <span>{Math.round(max).toLocaleString()}</span>
      </div>
    </div>
  );
}

function KpiIcon({ kind }: { kind: 'earnings' | 'invoices' | 'pending' | 'avg' }) {
  if (kind === 'earnings') {
    return (
      <span className="fr-kpi-icon">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 9h10M7 13h6" />
        </svg>
      </span>
    );
  }
  if (kind === 'invoices') {
    return (
      <span className="fr-kpi-icon">
        <IconInvoice size={20} />
      </span>
    );
  }
  if (kind === 'pending') {
    return (
      <span className="fr-kpi-icon">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M5 20h14" /><path d="M8 20V9l4-5 4 5v11" /><path d="M10 13h4" />
        </svg>
      </span>
    );
  }
  return (
    <span className="fr-kpi-icon">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M3 17l6-6 4 4 8-8" /><path d="M14 7h7v7" />
      </svg>
    </span>
  );
}

export default function FinanceReport() {
  const navigate = useNavigate();
  const [view, setView] = useState<ViewKey>('days');
  const [customFrom, setCustomFrom] = useState(daysAgoStr(28));
  const [customTo, setCustomTo] = useState(todayStr());
  const [clientId, setClientId] = useState('all');
  const [projectId, setProjectId] = useState('all');
  const [status, setStatus] = useState('Complete');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [chartType, setChartType] = useState<'line' | 'bar'>('line');

  const range = useMemo(
    () => rangeForView(view, customFrom, customTo),
    [view, customFrom, customTo]
  );

  const queryArgs = useMemo(
    () => ({
      from: range.from,
      to: range.to,
      view,
      client_id: clientId === 'all' ? undefined : clientId,
      project_id: projectId === 'all' ? undefined : projectId,
      status: status === 'all' ? undefined : status,
      search: search || undefined,
    }),
    [range.from, range.to, view, clientId, projectId, status, search]
  );

  const { data, isLoading, isFetching } = useGetFinanceReportQuery(queryArgs);
  const { data: clients = [] } = useGetClientsQuery({});
  const { data: projects = [] } = useGetProjectsQuery({});

  const kpis = data?.kpis;
  const series = data?.timeSeries || [];
  const byProject = data?.byProject || [];
  const monthly = data?.monthlyComparison;
  const topClients = data?.topClients || [];
  const log = data?.transactionLog || [];

  const applySearch = () => setSearch(searchInput.trim());

  const handleExport = () => {
    if (!log.length) {
      window.alert('No transactions to export.');
      return;
    }
    const header = ['Project', 'Invoice', 'Amount', 'Amount (USD)', 'Paid On', 'Status', 'Client'];
    const rows = log.map((t) => [
      t.project_name || '',
      t.invoice_no || '',
      String(t.amount),
      String(t.amount_usd),
      t.paid_on || '',
      t.status,
      t.client_name || '',
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'finance-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = useMemo<MRT_ColumnDef<FinanceReportTxn>[]>(
    () => [
      {
        accessorKey: 'project_name',
        header: 'Project',
        size: 260,
        Cell: ({ cell }) => (
          <span className="cell-link">{cell.getValue<string>() || '--'}</span>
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
            row.original.invoice_no || '--'
          ),
      },
      {
        accessorKey: 'amount',
        header: 'Amount',
        size: 120,
        Cell: ({ row }) => money(row.original.amount, row.original.currency),
      },
      {
        accessorKey: 'amount_usd',
        header: 'Amount (USD)',
        size: 130,
        Cell: ({ cell }) => money(cell.getValue<number>(), 'USD'),
      },
      {
        accessorKey: 'paid_on',
        header: 'Paid On',
        size: 120,
        Cell: ({ cell }) => fmtDate(cell.getValue<string>()),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        size: 120,
        Cell: ({ cell }) => (
          <span className="stage-pill">
            <span className="badge-dot" style={{ background: '#22c55e' }} />
            {cell.getValue<string>() || 'Complete'}
          </span>
        ),
      },
    ],
    [navigate]
  );

  return (
    <>
      <Header title="Finance Report" breadcrumb="Finance Report" />
      <div className="page-body finance-report-page">
        <div className="toolbar toolbar-deals fr-toolbar">
          <div className="toolbar-field">
            <span className="toolbar-label">View</span>
            <div className="fr-view-tabs">
              {VIEW_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={view === opt.value ? 'active' : ''}
                  onClick={() => setView(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="toolbar-field">
            <span className="toolbar-label">Duration</span>
            {view === 'custom' ? (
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
            ) : (
              <span className="fr-duration-text">{fmtRangeDisplay(range.from, range.to)}</span>
            )}
          </div>

          <div className="toolbar-field">
            <span className="toolbar-label">Client</span>
            <select className="toolbar-select" value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="all">All</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.company_name || c.name}</option>
              ))}
            </select>
          </div>

          <div className="toolbar-field">
            <span className="toolbar-label">Project</span>
            <select className="toolbar-select" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="all">All</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <div className="toolbar-field">
            <span className="toolbar-label">Status</span>
            <select className="toolbar-select" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">All</option>
              <option value="Complete">Complete</option>
            </select>
          </div>
        </div>

        <div className="toolbar toolbar-advanced fr-search-bar">
          <div className="toolbar-field" style={{ flex: 1 }}>
            <span className="toolbar-label">Search</span>
            <div className="fr-search-input">
              <IconSearch size={15} />
              <input
                placeholder="Enter keyword to search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') applySearch(); }}
              />
            </div>
          </div>
          <button type="button" className="btn btn-primary" onClick={applySearch}>
            <IconFilter size={15} /> Apply
          </button>
        </div>

        {(isLoading || isFetching) && <div className="fr-loading">Loading finance report…</div>}

        <div className="fr-kpi-grid">
          <div className="fr-kpi-card">
            <div>
              <div className="fr-kpi-label">Total Earnings</div>
              <div className="fr-kpi-value">{money(kpis?.totalEarnings || 0)}</div>
            </div>
            <KpiIcon kind="earnings" />
          </div>
          <div className="fr-kpi-card">
            <div>
              <div className="fr-kpi-label">Total Invoices</div>
              <div className="fr-kpi-value">{kpis?.totalInvoices ?? 0}</div>
            </div>
            <KpiIcon kind="invoices" />
          </div>
          <div className="fr-kpi-card">
            <div>
              <div className="fr-kpi-label">Pending Amount</div>
              <div className="fr-kpi-value">{money(kpis?.pendingAmount || 0)}</div>
              <div className="fr-kpi-sub">{kpis?.openInvoices ?? 0} app. invoices</div>
            </div>
            <KpiIcon kind="pending" />
          </div>
          <div className="fr-kpi-card">
            <div>
              <div className="fr-kpi-label">Avg Daily Receipt</div>
              <div className="fr-kpi-value">{money(kpis?.avgDailyReceipt || 0)}</div>
              <div className="fr-kpi-sub">{kpis?.dayCount ?? 0} Day(s)</div>
            </div>
            <KpiIcon kind="avg" />
          </div>
        </div>

        <div className="fr-charts-row">
          <div className="fr-card fr-card-main">
            <div className="fr-card-head">
              <h3>Finance Report</h3>
              <div className="fr-card-actions">
                <div className="fr-chart-toggle">
                  <button
                    type="button"
                    className={chartType === 'line' ? 'active' : ''}
                    onClick={() => setChartType('line')}
                  >
                    Line
                  </button>
                  <button
                    type="button"
                    className={chartType === 'bar' ? 'active' : ''}
                    onClick={() => setChartType('bar')}
                  >
                    Bar
                  </button>
                </div>
                <button type="button" className="btn btn-sm" onClick={handleExport}>
                  <IconExport size={14} /> Export
                </button>
              </div>
            </div>
            {chartType === 'line' ? <LineChart points={series} /> : <BarChart points={series} />}
          </div>

          <div className="fr-card fr-card-side">
            <div className="fr-card-head">
              <h3>By Project</h3>
            </div>
            <DonutChart slices={byProject} />
          </div>
        </div>

        <div className="fr-charts-row">
          <div className="fr-card fr-card-half">
            <div className="fr-card-head">
              <h3>Monthly Comparison</h3>
            </div>
            {monthly && (
              <MonthlyComparisonChart
                current={monthly.currentYear}
                previous={monthly.previousYear}
                currentLabel={monthly.currentYearLabel}
                previousLabel={monthly.previousYearLabel}
              />
            )}
          </div>
          <div className="fr-card fr-card-half">
            <div className="fr-card-head">
              <h3>Top Clients</h3>
            </div>
            <TopClientsChart clients={topClients} />
          </div>
        </div>

        <div className="fr-card">
          <div className="fr-card-head">
            <h3>Transaction Log</h3>
          </div>
          <DataTable
            columns={columns}
            data={log}
            isLoading={isLoading || isFetching}
            getRowId={(row) => String(row.id)}
            tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
          />
        </div>
      </div>
    </>
  );
}
