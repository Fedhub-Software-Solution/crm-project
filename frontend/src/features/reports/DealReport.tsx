import { useMemo, useState } from 'react';
import Header from '../../shared/components/Header';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from '../leads/dateRanges';
import {
  useGetDealReportQuery,
  useGetUsersQuery,
  useGetPipelinesQuery,
  useGetDealCategoriesQuery,
} from '../../shared/api/api';
import { Avatar, money } from '../../shared/components/common';
import { IconExport } from '../../shared/components/Icons';
import type {
  DealReportAgentRow,
  DealReportMonthRow,
  DealReportStageSeries,
} from '../../shared/types';

type TabKey = 'agent' | 'deal';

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

function StageLineChart({ series }: { series: DealReportStageSeries[] }) {
  const w = 920;
  const h = 280;
  const pad = { t: 24, r: 20, b: 48, l: 40 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;
  const months = Array.from({ length: 12 }, (_, i) => i);
  const allValues = series.flatMap((s) => s.points.map((p) => p.value));
  const maxY = Math.max(5, ...allValues) * 1.15 || 5;

  if (!series.length) {
    return <div className="fr-chart-empty">No stage data for this year.</div>;
  }

  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="fr-svg" preserveAspectRatio="xMidYMid meet">
        {Array.from({ length: 6 }, (_, i) => {
          const val = (maxY / 5) * i;
          const y = pad.t + plotH - (val / maxY) * plotH;
          return (
            <g key={i}>
              <line x1={pad.l} y1={y} x2={w - pad.r} y2={y} stroke="#eef0f3" />
              <text x={pad.l - 8} y={y + 4} textAnchor="end" className="fr-axis-text">
                {Math.round(val)}
              </text>
            </g>
          );
        })}
        {series.map((s) => {
          const coords = s.points.map((p, i) => {
            const x = pad.l + (i / 11) * plotW;
            const y = pad.t + plotH - (p.value / maxY) * plotH;
            return { ...p, x, y };
          });
          const path = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
          return (
            <g key={s.stage_name}>
              <path d={path} fill="none" stroke={s.color} strokeWidth="2" />
              {coords.map((c) => (
                <circle
                  key={`${s.stage_name}-${c.month}`}
                  cx={c.x}
                  cy={c.y}
                  r="3.5"
                  fill={s.color}
                  stroke="#fff"
                  strokeWidth="1.5"
                >
                  <title>{`${s.stage_name} ${c.label}: ${money(c.value)}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
        {months.map((i) => {
          const x = pad.l + (i / 11) * plotW;
          const label = series[0]?.points[i]?.label || '';
          return (
            <text key={i} x={x} y={h - 16} textAnchor="middle" className="fr-axis-text">
              {label}
            </text>
          );
        })}
      </svg>
      <div className="dr-stage-legend">
        {series.map((s) => (
          <span key={s.stage_name}>
            <i style={{ background: s.color }} />
            {s.stage_name}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function DealReport() {
  const [tab, setTab] = useState<TabKey>('deal');
  const [duration, setDuration] = useState<DurationKey>('this_month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [agentId, setAgentId] = useState('all');
  const [pipelineId, setPipelineId] = useState('all');
  const [category, setCategory] = useState('all');
  const [year, setYear] = useState(String(new Date().getFullYear()));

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
    const d = new Date(dateRange.to);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }, [duration, customTo, dateRange.to]);

  const queryArgs = useMemo(
    () => ({
      tab,
      from,
      to,
      agent_id: agentId === 'all' ? undefined : agentId,
      pipeline_id: pipelineId === 'all' ? undefined : pipelineId,
      category: category === 'all' ? undefined : category,
      year,
    }),
    [tab, from, to, agentId, pipelineId, category, year]
  );

  const { data, isLoading, isFetching } = useGetDealReportQuery(queryArgs);
  const { data: users = [] } = useGetUsersQuery();
  const { data: pipelines = [] } = useGetPipelinesQuery();
  const { data: categories = [] } = useGetDealCategoriesQuery();

  const agents = data?.agents || [];
  const monthly = data?.monthly || [];
  const stageSeries = data?.stageSeries || [];
  const displayFrom = data?.range.from || from;
  const displayTo = data?.range.to || to;

  const years = useMemo(() => {
    const y = new Date().getFullYear();
    return [y, y - 1, y - 2, y - 3];
  }, []);

  const exportAgents = () => {
    if (!agents.length) {
      window.alert('No agent data to export.');
      return;
    }
    const header = [
      'Deal Agent', 'Total Deals', 'Won Deals', 'Lost Deals',
      'Total Amount', 'Converted Amount', 'Total Follow Up', 'Total Pending Follow Up',
    ];
    const rows = agents.map((a) => [
      a.agent_name,
      String(a.total_deals),
      String(a.won_deals),
      String(a.lost_deals),
      String(a.total_amount),
      String(a.converted_amount),
      String(a.total_follow_ups),
      String(a.pending_follow_ups),
    ]);
    downloadCsv('deal-agent-report.csv', header, rows);
  };

  const exportMonthly = () => {
    const header = [
      'Month', 'Deals To Be Closed', 'Total Deal Value', 'Average Deal Value',
      'Won Deals', 'Deals Won Value', 'Lost Deals', 'Deals Lost Value',
      'Other Deal Stages', 'Other Deal Stages Value',
    ];
    const rows = monthly.map((m) => [
      m.label,
      String(m.deals_to_close),
      String(m.total_value),
      String(m.avg_value),
      String(m.won_deals),
      String(m.won_value),
      String(m.lost_deals),
      String(m.lost_value),
      String(m.other_deals),
      String(m.other_value),
    ]);
    downloadCsv('deal-monthly-report.csv', header, rows);
  };

  const agentColumns = useMemo<MRT_ColumnDef<DealReportAgentRow>[]>(
    () => [
      {
        accessorKey: 'agent_name',
        header: 'Deal Agent',
        size: 200,
        Cell: ({ row }) => (
          <div className="cell-user er-employee-cell">
            <Avatar name={row.original.agent_name} url={row.original.agent_avatar} sm />
            <div>
              <div className="cell-primary">{row.original.agent_name}</div>
              {row.original.agent_designation && (
                <div className="cell-muted">{row.original.agent_designation}</div>
              )}
            </div>
          </div>
        ),
      },
      { accessorKey: 'total_deals', header: 'Total Deals', size: 110 },
      { accessorKey: 'won_deals', header: 'Won Deals', size: 110 },
      { accessorKey: 'lost_deals', header: 'Lost Deals', size: 110 },
      {
        accessorKey: 'total_amount',
        header: 'Total Amount',
        size: 130,
        Cell: ({ cell }) => money(cell.getValue<number>()),
      },
      {
        accessorKey: 'converted_amount',
        header: 'Converted Amount',
        size: 140,
        Cell: ({ cell }) => money(cell.getValue<number>()),
      },
      { accessorKey: 'total_follow_ups', header: 'Total Follow Up', size: 130 },
      { accessorKey: 'pending_follow_ups', header: 'Total Pending Follow Up', size: 170 },
    ],
    []
  );

  const monthColumns = useMemo<MRT_ColumnDef<DealReportMonthRow>[]>(
    () => [
      { accessorKey: 'label', header: 'Month', size: 110 },
      { accessorKey: 'deals_to_close', header: 'Deals To Be Closed', size: 140 },
      {
        accessorKey: 'total_value',
        header: 'Total Deal Value',
        size: 130,
        Cell: ({ cell }) => money(cell.getValue<number>()),
      },
      {
        accessorKey: 'avg_value',
        header: 'Average Deal Value',
        size: 140,
        Cell: ({ cell }) => money(cell.getValue<number>()),
      },
      { accessorKey: 'won_deals', header: 'Won Deals', size: 100 },
      {
        accessorKey: 'won_value',
        header: 'Deals Won Value',
        size: 130,
        Cell: ({ cell }) => money(cell.getValue<number>()),
      },
      { accessorKey: 'lost_deals', header: 'Lost Deals', size: 100 },
      {
        accessorKey: 'lost_value',
        header: 'Deals Lost Value',
        size: 130,
        Cell: ({ cell }) => money(cell.getValue<number>()),
      },
      { accessorKey: 'other_deals', header: 'Other Deal Stages', size: 140 },
      {
        accessorKey: 'other_value',
        header: 'Other Deal Stages Value',
        size: 160,
        Cell: ({ cell }) => money(cell.getValue<number>()),
      },
    ],
    []
  );

  return (
    <>
      <Header title="Deal Report" breadcrumb="Deal Report" />
      <div className="page-body deal-report-page">
        <div className="dr-tabs">
          <button
            type="button"
            className={tab === 'agent' ? 'active' : ''}
            onClick={() => setTab('agent')}
          >
            Agent report
          </button>
          <button
            type="button"
            className={tab === 'deal' ? 'active' : ''}
            onClick={() => setTab('deal')}
          >
            Deal Report
          </button>
        </div>

        {tab === 'agent' ? (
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
              <span className="toolbar-label">Agent</span>
              <select
                className="toolbar-select"
                value={agentId}
                onChange={(e) => setAgentId(e.target.value)}
              >
                <option value="all">All</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div className="toolbar toolbar-deals">
            <div className="toolbar-field">
              <span className="toolbar-label">Pipeline</span>
              <select
                className="toolbar-select"
                value={pipelineId}
                onChange={(e) => setPipelineId(e.target.value)}
              >
                <option value="all">All</option>
                {pipelines.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="toolbar-field">
              <span className="toolbar-label">Category</span>
              <select
                className="toolbar-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="all">All</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="toolbar-field">
              <span className="toolbar-label">Year</span>
              <select
                className="toolbar-select"
                value={year}
                onChange={(e) => setYear(e.target.value)}
              >
                {years.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div className="dr-info-banner">
          The data displayed is filtered based on the deal close date.
        </div>

        {(isLoading || isFetching) && <div className="fr-loading">Loading deal report…</div>}

        {tab === 'deal' && (
          <div className="fr-card" style={{ marginBottom: 14 }}>
            <div className="fr-card-head">
              <h3>Monthly Values by Stage</h3>
            </div>
            <StageLineChart series={stageSeries} />
          </div>
        )}

        <div className="task-report-table-toolbar">
          <button
            type="button"
            className="btn"
            onClick={tab === 'agent' ? exportAgents : exportMonthly}
          >
            <IconExport size={16} /> Export
          </button>
        </div>

        {tab === 'agent' ? (
          <DataTable
            columns={agentColumns}
            data={agents}
            isLoading={isLoading || isFetching}
            getRowId={(row) => String(row.agent_id)}
            tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
          />
        ) : (
          <DataTable
            columns={monthColumns}
            data={monthly}
            isLoading={isLoading || isFetching}
            getRowId={(row) => String(row.month)}
            tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
          />
        )}
      </div>
    </>
  );
}

function downloadCsv(filename: string, header: string[], rows: string[][]) {
  const csv = [header, ...rows]
    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
