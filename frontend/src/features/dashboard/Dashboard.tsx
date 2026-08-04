import { useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Header from '../../shared/components/Header';
import { useGetDashboardStatsQuery } from '../../shared/api/api';
import { Avatar, fmtDate, money } from '../../shared/components/common';
import {
  IconBoard,
  IconBriefcase,
  IconCalendar,
  IconCheck,
  IconClients,
  IconEvents,
  IconFile,
  IconFinance,
  IconInvoice,
  IconLeads,
  IconTickets,
  type IconProps,
} from '../../shared/components/Icons';
import type {
  DashboardChartPoint,
  DashboardStats,
  DashboardTotals,
  DealsByStage,
} from '../../shared/types';

type DashTab = 'overview' | 'project' | 'client' | 'finance';

const TABS: { key: DashTab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'project', label: 'Project' },
  { key: 'client', label: 'Client' },
  { key: 'finance', label: 'Finance' },
];

interface StatDef {
  key: keyof DashboardTotals;
  label: string;
  icon: ComponentType<IconProps>;
  fmt: (v: number) => string | number;
}

const OVERVIEW_STATS: StatDef[] = [
  { key: 'clients', label: 'Total Clients', icon: IconClients, fmt: (v) => v },
  { key: 'employees', label: 'Total Employees', icon: IconLeads, fmt: (v) => v },
  { key: 'projects', label: 'Total Projects', icon: IconBoard, fmt: (v) => v },
  { key: 'dueInvoices', label: 'Due Invoices', icon: IconInvoice, fmt: (v) => v },
  { key: 'hoursLogged', label: 'Hours Logged', icon: IconCalendar, fmt: (v) => `${v} hrs` },
  { key: 'pendingTasks', label: 'Pending Tasks', icon: IconCheck, fmt: (v) => v },
  { key: 'dealValue', label: 'Pipeline Value', icon: IconFinance, fmt: (v) => money(v) },
  { key: 'pendingFollowUps', label: 'Pending Follow-ups', icon: IconTickets, fmt: (v) => v },
];

function EmptyWidget({ message = '- No record found. -' }: { message?: string }) {
  return (
    <div className="dash-widget-empty">
      <IconFile size={28} />
      <span>{message}</span>
    </div>
  );
}

function WidgetCard({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="dash-widget">
      <div className="dash-widget-head">
        <h3>{title}</h3>
        {action}
      </div>
      <div className="dash-widget-body">{children}</div>
    </div>
  );
}

function IncomeChart({ points }: { points: DashboardChartPoint[] }) {
  const max = Math.max(1, ...points.map((p) => Number(p.amount) || 0));
  if (!points.length) return <EmptyWidget message="No income recorded yet." />;
  return (
    <div className="dash-bar-chart">
      {points.map((p) => (
        <div className="dash-bar-col" key={p.label}>
          <div className="dash-bar-value">{money(p.amount || 0)}</div>
          <div
            className="dash-bar"
            style={{ height: `${Math.max(6, ((Number(p.amount) || 0) / max) * 100)}%` }}
          />
          <div className="dash-bar-label">{p.label}</div>
        </div>
      ))}
    </div>
  );
}

function TimesheetChart({ points }: { points: DashboardChartPoint[] }) {
  if (!points.length) return <EmptyWidget message="No timesheet entries yet." />;
  const max = Math.max(1, ...points.map((p) => Number(p.hours) || 0));
  const w = 360;
  const h = 140;
  const pad = 16;
  const step = points.length > 1 ? (w - pad * 2) / (points.length - 1) : 0;
  const coords = points.map((p, i) => {
    const x = pad + i * step;
    const y = h - pad - ((Number(p.hours) || 0) / max) * (h - pad * 2);
    return { x, y, ...p };
  });
  const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const area = `${line} L ${coords[coords.length - 1].x} ${h - pad} L ${coords[0].x} ${h - pad} Z`;

  return (
    <div className="dash-line-chart">
      <svg viewBox={`0 0 ${w} ${h}`} className="dash-line-svg" preserveAspectRatio="none">
        <path d={area} fill="rgba(59,130,246,0.15)" />
        <path d={line} fill="none" stroke="#3b82f6" strokeWidth="2.5" />
        {coords.map((c) => (
          <g key={c.label}>
            <circle cx={c.x} cy={c.y} r="3.5" fill="#3b82f6" />
            <text x={c.x} y={c.y - 8} textAnchor="middle" className="dash-line-point">
              {c.hours}
            </text>
          </g>
        ))}
      </svg>
      <div className="dash-line-labels">
        {points.map((p) => (
          <span key={p.label}>{p.label}</span>
        ))}
      </div>
    </div>
  );
}

function StageChart({ stages }: { stages: DealsByStage[] }) {
  const maxCount = Math.max(1, ...stages.map((s) => s.count));
  if (!stages.length) return <EmptyWidget />;
  return (
    <div className="chart-bars dash-stage-chart">
      {stages.map((s) => (
        <div className="chart-bar-wrap" key={s.name}>
          <div className="chart-count">{s.count}</div>
          <div
            className="chart-bar"
            style={{ height: `${(s.count / maxCount) * 100}%`, background: s.color }}
          />
          <div className="chart-label">{s.name}</div>
          <div className="chart-stage-value">{money(s.value || 0)}</div>
        </div>
      ))}
    </div>
  );
}

function StatusDot({ name, color }: { name?: string | null; color?: string | null }) {
  return (
    <span className="dash-status">
      <span className="dash-status-dot" style={{ background: color || '#94a3b8' }} />
      {name || '--'}
    </span>
  );
}

export default function Dashboard() {
  const { data, isLoading } = useGetDashboardStatsQuery();
  const [tab, setTab] = useState<DashTab>('overview');

  const stats: DashboardStats | undefined = data;
  const totals: Partial<DashboardTotals> = stats?.totals || {};

  const emptyStats = useMemo(
    () =>
      ({
        totals: {},
        dealsByStage: [],
        incomeByMonth: [],
        timesheetByDay: [],
        pendingTasks: [],
        pendingFollowUps: [],
        upcomingEvents: [],
        dueInvoices: [],
        recentProjects: [],
        recentClients: [],
        recentLeads: [],
        expiringContracts: [],
      }) as unknown as DashboardStats,
    []
  );

  const d = stats || emptyStats;

  return (
    <>
      <Header title="Dashboard" breadcrumb="Dashboard" />
      <div className="page-body dash-page">
        <div className="dash-tabs">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={tab === t.key ? 'active' : ''}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {isLoading && !stats ? (
          <div className="page-loading">Loading dashboard…</div>
        ) : (
          <>
            {tab === 'overview' && (
              <>
                <div className="stat-grid dash-stat-grid">
                  {OVERVIEW_STATS.map((c) => (
                    <div className="stat-card" key={c.key}>
                      <div className="stat-top">
                        <span className="stat-label">{c.label}</span>
                        <c.icon className="stat-icon" />
                      </div>
                      <div className="stat-value">{c.fmt(Number(totals[c.key] ?? 0))}</div>
                    </div>
                  ))}
                </div>

                <div className="dash-grid-2">
                  <WidgetCard title="Income">
                    <IncomeChart points={d.incomeByMonth} />
                  </WidgetCard>
                  <WidgetCard title="Timesheet">
                    <TimesheetChart points={d.timesheetByDay} />
                  </WidgetCard>
                </div>

                <div className="dash-grid-2">
                  <WidgetCard
                    title="Pending Tasks"
                    action={<Link to="/work/tasks" className="dash-widget-link">View all</Link>}
                  >
                    {!d.pendingTasks.length ? (
                      <EmptyWidget />
                    ) : (
                      <ul className="dash-list">
                        {d.pendingTasks.map((t) => (
                          <li key={t.id}>
                            <Link to={`/work/tasks/${t.id}`} className="dash-list-main">
                              <div className="dash-list-title">{t.name}</div>
                              <div className="dash-list-sub">{t.project_name || 'No project'}</div>
                            </Link>
                            <Avatar name={t.assignee_name || '?'} url={t.assignee_avatar} sm />
                            <span className="dash-list-meta">{fmtDate(t.due_date)}</span>
                            <StatusDot name={t.status_name} color={t.status_color} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </WidgetCard>

                  <WidgetCard
                    title="Pending Follow-up"
                    action={<Link to="/deals" className="dash-widget-link">View deals</Link>}
                  >
                    {!d.pendingFollowUps.length ? (
                      <EmptyWidget />
                    ) : (
                      <ul className="dash-list">
                        {d.pendingFollowUps.map((f) => (
                          <li key={f.id}>
                            <Link to={`/deals/${f.deal_id}`} className="dash-list-main">
                              <div className="dash-list-title">{f.deal_name}</div>
                              <div className="dash-list-sub">{f.remark || 'Follow-up'}</div>
                            </Link>
                            <Avatar name={f.user_name || '?'} url={f.user_avatar} sm />
                            <span className="dash-list-meta">{fmtDate(f.next_follow_up)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </WidgetCard>
                </div>

                <div className="dash-grid-2">
                  <WidgetCard
                    title="Upcoming Events"
                    action={<Link to="/events" className="dash-widget-link">View all</Link>}
                  >
                    {!d.upcomingEvents.length ? (
                      <EmptyWidget message="No upcoming events." />
                    ) : (
                      <ul className="dash-list">
                        {d.upcomingEvents.map((e) => (
                          <li key={e.id}>
                            <div className="dash-list-main">
                              <div className="dash-list-title">{e.name}</div>
                              <div className="dash-list-sub">
                                {e.client_name || e.location || e.employee_name || 'Event'}
                              </div>
                            </div>
                            <span className="dash-list-meta">
                              {fmtDate(e.starts_at)}
                            </span>
                            <StatusDot name={e.status} color="#3b82f6" />
                          </li>
                        ))}
                      </ul>
                    )}
                  </WidgetCard>

                  <WidgetCard
                    title="Due Invoices"
                    action={<Link to="/finance/invoices" className="dash-widget-link">View all</Link>}
                  >
                    {!d.dueInvoices.length ? (
                      <EmptyWidget message="No due invoices." />
                    ) : (
                      <ul className="dash-list">
                        {d.dueInvoices.map((inv) => (
                          <li key={inv.id}>
                            <Link to={`/finance/invoices/${inv.id}`} className="dash-list-main">
                              <div className="dash-list-title">{inv.invoice_no}</div>
                              <div className="dash-list-sub">{inv.client_name || '--'}</div>
                            </Link>
                            <span className="dash-list-meta">{fmtDate(inv.due_date)}</span>
                            <span className="dash-list-amount">{money(inv.unpaid)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </WidgetCard>
                </div>

                <div className="dash-grid-2">
                  <WidgetCard title="Contract Expiries">
                    {!d.expiringContracts.length ? (
                      <EmptyWidget message="No upcoming contract expiries." />
                    ) : (
                      <ul className="dash-list">
                        {d.expiringContracts.map((c) => (
                          <li key={c.id}>
                            <Link to={`/work/contracts/${c.id}`} className="dash-list-main">
                              <div className="dash-list-title">{c.subject || c.contract_no}</div>
                              <div className="dash-list-sub">{c.client_name || c.contract_no}</div>
                            </Link>
                            <span className="dash-list-meta">{fmtDate(c.end_date)}</span>
                            <span className="dash-list-amount">{money(c.amount)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </WidgetCard>

                  <WidgetCard title="Deals by Stage">
                    <StageChart stages={d.dealsByStage} />
                  </WidgetCard>
                </div>
              </>
            )}

            {tab === 'project' && (
              <>
                <div className="stat-grid dash-stat-grid-4">
                  {[
                    { key: 'projects' as const, label: 'Total Projects', icon: IconBoard, fmt: (v: number) => v },
                    { key: 'pendingTasks' as const, label: 'Pending Tasks', icon: IconCheck, fmt: (v: number) => v },
                    { key: 'hoursLogged' as const, label: 'Hours Logged', icon: IconCalendar, fmt: (v: number) => `${v} hrs` },
                    { key: 'employees' as const, label: 'Team Members', icon: IconLeads, fmt: (v: number) => v },
                  ].map((c) => (
                    <div className="stat-card" key={c.key}>
                      <div className="stat-top">
                        <span className="stat-label">{c.label}</span>
                        <c.icon className="stat-icon" />
                      </div>
                      <div className="stat-value">{c.fmt(Number(totals[c.key] ?? 0))}</div>
                    </div>
                  ))}
                </div>

                <div className="dash-grid-2">
                  <WidgetCard
                    title="Recent Projects"
                    action={<Link to="/work/projects" className="dash-widget-link">View all</Link>}
                  >
                    {!d.recentProjects.length ? (
                      <EmptyWidget />
                    ) : (
                      <ul className="dash-list">
                        {d.recentProjects.map((p) => (
                          <li key={p.id}>
                            <Link to={`/work/projects/${p.id}`} className="dash-list-main">
                              <div className="dash-list-title">{p.name}</div>
                              <div className="dash-list-sub">{p.client_name || '--'}</div>
                            </Link>
                            <span className="dash-list-meta">{fmtDate(p.deadline)}</span>
                            <StatusDot name={p.status} color="#3b82f6" />
                          </li>
                        ))}
                      </ul>
                    )}
                  </WidgetCard>

                  <WidgetCard
                    title="Pending Tasks"
                    action={<Link to="/work/tasks" className="dash-widget-link">View all</Link>}
                  >
                    {!d.pendingTasks.length ? (
                      <EmptyWidget />
                    ) : (
                      <ul className="dash-list">
                        {d.pendingTasks.map((t) => (
                          <li key={t.id}>
                            <Link to={`/work/tasks/${t.id}`} className="dash-list-main">
                              <div className="dash-list-title">{t.name}</div>
                              <div className="dash-list-sub">{t.project_name || 'No project'}</div>
                            </Link>
                            <Avatar name={t.assignee_name || '?'} url={t.assignee_avatar} sm />
                            <span className="dash-list-meta">{fmtDate(t.due_date)}</span>
                            <StatusDot name={t.status_name} color={t.status_color} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </WidgetCard>
                </div>

                <WidgetCard title="Timesheet">
                  <TimesheetChart points={d.timesheetByDay} />
                </WidgetCard>
              </>
            )}

            {tab === 'client' && (
              <>
                <div className="stat-grid dash-stat-grid-4">
                  {[
                    { key: 'clients' as const, label: 'Total Clients', icon: IconClients, fmt: (v: number) => v },
                    { key: 'leads' as const, label: 'Total Leads', icon: IconLeads, fmt: (v: number) => v },
                    { key: 'deals' as const, label: 'Total Deals', icon: IconBriefcase, fmt: (v: number) => v },
                    { key: 'openDeals' as const, label: 'Open Deals', icon: IconEvents, fmt: (v: number) => v },
                  ].map((c) => (
                    <div className="stat-card" key={c.key}>
                      <div className="stat-top">
                        <span className="stat-label">{c.label}</span>
                        <c.icon className="stat-icon" />
                      </div>
                      <div className="stat-value">{c.fmt(Number(totals[c.key] ?? 0))}</div>
                    </div>
                  ))}
                </div>

                <div className="dash-grid-2">
                  <WidgetCard
                    title="Recent Clients"
                    action={<Link to="/clients" className="dash-widget-link">View all</Link>}
                  >
                    {!d.recentClients.length ? (
                      <EmptyWidget />
                    ) : (
                      <ul className="dash-list">
                        {d.recentClients.map((c) => (
                          <li key={c.id}>
                            <Link to={`/clients/${c.id}`} className="dash-list-main">
                              <div className="dash-list-title">{c.name}</div>
                              <div className="dash-list-sub">{c.email || c.mobile || '--'}</div>
                            </Link>
                            <span className="dash-list-meta">{fmtDate(c.created_at)}</span>
                            <StatusDot
                              name={c.status}
                              color={String(c.status).toLowerCase() === 'active' ? '#22c55e' : '#94a3b8'}
                            />
                          </li>
                        ))}
                      </ul>
                    )}
                  </WidgetCard>

                  <WidgetCard
                    title="Recent Leads"
                    action={<Link to="/leads" className="dash-widget-link">View all</Link>}
                  >
                    {!d.recentLeads.length ? (
                      <EmptyWidget />
                    ) : (
                      <ul className="dash-list">
                        {d.recentLeads.map((l) => (
                          <li key={l.id}>
                            <Link to={`/leads/${l.id}`} className="dash-list-main">
                              <div className="dash-list-title">{l.name}</div>
                              <div className="dash-list-sub">
                                {l.company_name || l.source_name || l.owner_name || '--'}
                              </div>
                            </Link>
                            <span className="dash-list-meta">{fmtDate(l.created_at)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </WidgetCard>
                </div>

                <div className="dash-grid-2">
                  <WidgetCard title="Pending Follow-up">
                    {!d.pendingFollowUps.length ? (
                      <EmptyWidget />
                    ) : (
                      <ul className="dash-list">
                        {d.pendingFollowUps.map((f) => (
                          <li key={f.id}>
                            <Link to={`/deals/${f.deal_id}`} className="dash-list-main">
                              <div className="dash-list-title">{f.deal_name}</div>
                              <div className="dash-list-sub">{f.remark || 'Follow-up'}</div>
                            </Link>
                            <span className="dash-list-meta">{fmtDate(f.next_follow_up)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </WidgetCard>
                  <WidgetCard title="Deals by Stage">
                    <StageChart stages={d.dealsByStage} />
                  </WidgetCard>
                </div>
              </>
            )}

            {tab === 'finance' && (
              <>
                <div className="stat-grid dash-stat-grid-4">
                  {[
                    { key: 'dueInvoices' as const, label: 'Due Invoices', icon: IconInvoice, fmt: (v: number) => v },
                    { key: 'dealValue' as const, label: 'Pipeline Value', icon: IconFinance, fmt: (v: number) => money(v) },
                    { key: 'wonDeals' as const, label: 'Deals Won', icon: IconCheck, fmt: (v: number) => v },
                    { key: 'openDeals' as const, label: 'Open Deals', icon: IconBriefcase, fmt: (v: number) => v },
                  ].map((c) => (
                    <div className="stat-card" key={c.key}>
                      <div className="stat-top">
                        <span className="stat-label">{c.label}</span>
                        <c.icon className="stat-icon" />
                      </div>
                      <div className="stat-value">{c.fmt(Number(totals[c.key] ?? 0))}</div>
                    </div>
                  ))}
                </div>

                <div className="dash-grid-2">
                  <WidgetCard title="Income">
                    <IncomeChart points={d.incomeByMonth} />
                  </WidgetCard>
                  <WidgetCard title="Deals by Stage">
                    <StageChart stages={d.dealsByStage} />
                  </WidgetCard>
                </div>

                <div className="dash-grid-2">
                  <WidgetCard
                    title="Due Invoices"
                    action={<Link to="/finance/invoices" className="dash-widget-link">View all</Link>}
                  >
                    {!d.dueInvoices.length ? (
                      <EmptyWidget message="No due invoices." />
                    ) : (
                      <ul className="dash-list">
                        {d.dueInvoices.map((inv) => (
                          <li key={inv.id}>
                            <Link to={`/finance/invoices/${inv.id}`} className="dash-list-main">
                              <div className="dash-list-title">{inv.invoice_no}</div>
                              <div className="dash-list-sub">{inv.client_name || '--'}</div>
                            </Link>
                            <span className="dash-list-meta">{fmtDate(inv.due_date)}</span>
                            <span className="dash-list-amount">{money(inv.unpaid)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </WidgetCard>

                  <WidgetCard
                    title="Contract Expiries"
                    action={<Link to="/work/contracts" className="dash-widget-link">View all</Link>}
                  >
                    {!d.expiringContracts.length ? (
                      <EmptyWidget message="No upcoming contract expiries." />
                    ) : (
                      <ul className="dash-list">
                        {d.expiringContracts.map((c) => (
                          <li key={c.id}>
                            <Link to={`/work/contracts/${c.id}`} className="dash-list-main">
                              <div className="dash-list-title">{c.subject || c.contract_no}</div>
                              <div className="dash-list-sub">{c.client_name || c.contract_no}</div>
                            </Link>
                            <span className="dash-list-meta">{fmtDate(c.end_date)}</span>
                            <span className="dash-list-amount">{money(c.amount)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </WidgetCard>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
