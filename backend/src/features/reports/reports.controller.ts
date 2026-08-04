import type { Request, Response } from 'express';
import { query } from '../../shared/config/db';

const PROJECT_COLORS = [
  '#22c55e', '#3b82f6', '#a855f7', '#ef4444', '#f59e0b',
  '#06b6d4', '#ec4899', '#84cc16', '#6366f1', '#14b8a6',
];

function parseOptionalId(value: unknown): number | null {
  if (value === null || value === undefined || value === '' || value === 'all') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

function toDateOnly(value: unknown, fallback: Date): string {
  if (value) {
    const s = String(value).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  }
  return fallback.toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00`);
  const b = new Date(`${to}T00:00:00`);
  const diff = Math.round((b.getTime() - a.getTime()) / 86400000) + 1;
  return Math.max(1, diff);
}

function addDays(dateStr: string, n: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function monthLabel(month: number): string {
  return [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ][month - 1] || String(month);
}

function paymentFilters(
  from: string,
  toExclusive: string,
  clientId: number | null,
  projectId: number | null,
  status: string | null,
  search: string | null,
  startIndex = 1
) {
  const where: string[] = [
    `p.paid_on >= $${startIndex}::date`,
    `p.paid_on < $${startIndex + 1}::date`,
  ];
  const params: unknown[] = [from, toExclusive];
  let i = startIndex + 2;

  if (clientId) {
    where.push(`p.client_id = $${i}`);
    params.push(clientId);
    i += 1;
  }
  if (projectId) {
    where.push(`p.project_id = $${i}`);
    params.push(projectId);
    i += 1;
  }
  if (status) {
    where.push(`LOWER(p.status) = LOWER($${i})`);
    params.push(status);
    i += 1;
  }
  if (search) {
    where.push(
      `(inv.invoice_no ILIKE $${i} OR cl.name ILIKE $${i} OR cp.name ILIKE $${i} OR p.transaction_id ILIKE $${i})`
    );
    params.push(`%${search}%`);
    i += 1;
  }

  return { where, params, next: i };
}

export const getFinanceReport = async (req: Request, res: Response): Promise<void> => {
  const now = new Date();
  const defaultTo = now.toISOString().slice(0, 10);
  const defaultFromDate = new Date(now);
  defaultFromDate.setDate(defaultFromDate.getDate() - 28);

  const from = toDateOnly(req.query.from, defaultFromDate);
  const toInclusive = toDateOnly(req.query.to, new Date(`${defaultTo}T00:00:00`));
  const toExclusive = addDays(toInclusive, 1);
  const view = String(req.query.view || 'days').toLowerCase();
  const clientId = parseOptionalId(req.query.client_id);
  const projectId = parseOptionalId(req.query.project_id);
  const statusRaw = req.query.status && req.query.status !== 'all' ? String(req.query.status) : null;
  // Worksuite "Complete" maps to payment status Complete
  const status =
    statusRaw && ['complete', 'completed', 'paid'].includes(statusRaw.toLowerCase())
      ? 'Complete'
      : statusRaw;
  const search = req.query.search ? String(req.query.search).trim() : null;

  const { where, params } = paymentFilters(from, toExclusive, clientId, projectId, status, search);
  const whereSql = where.join(' AND ');

  const paymentJoin = `
    FROM payments p
    LEFT JOIN invoices inv ON inv.id = p.invoice_id
    LEFT JOIN clients cl ON cl.id = COALESCE(p.client_id, inv.client_id)
    LEFT JOIN client_projects cp ON cp.id = COALESCE(p.project_id, inv.project_id)
  `;

  // KPIs
  const { rows: earnRows } = await query(
    `SELECT COALESCE(SUM(p.amount), 0)::float AS total_earnings,
            COUNT(*)::int AS payment_count
     ${paymentJoin}
     WHERE ${whereSql}`,
    params
  );
  const totalEarnings = Number(earnRows[0]?.total_earnings || 0);

  const invParams: unknown[] = [from, toExclusive];
  const invWhere = [`i.invoice_date >= $1::date`, `i.invoice_date < $2::date`];
  let ii = 3;
  if (clientId) {
    invWhere.push(`i.client_id = $${ii}`);
    invParams.push(clientId);
    ii += 1;
  }
  if (projectId) {
    invWhere.push(`i.project_id = $${ii}`);
    invParams.push(projectId);
    ii += 1;
  }
  if (search) {
    invWhere.push(`(i.invoice_no ILIKE $${ii} OR cl.name ILIKE $${ii} OR cp.name ILIKE $${ii})`);
    invParams.push(`%${search}%`);
    ii += 1;
  }

  const { rows: invRows } = await query(
    `SELECT COUNT(*)::int AS total_invoices,
            COALESCE(SUM(GREATEST(COALESCE(i.amount,0) - COALESCE(i.paid,0), 0)), 0)::float AS pending_amount
     FROM invoices i
     LEFT JOIN clients cl ON cl.id = i.client_id
     LEFT JOIN client_projects cp ON cp.id = i.project_id
     WHERE ${invWhere.join(' AND ')}`,
    invParams
  );
  const totalInvoices = Number(invRows[0]?.total_invoices || 0);
  const pendingAmount = Number(invRows[0]?.pending_amount || 0);

  // Pending open invoices (regardless of invoice_date in range) optionally filtered
  const pendingParams: unknown[] = [];
  const pendingWhere = [`LOWER(i.status) <> 'paid'`];
  let pi = 1;
  if (clientId) {
    pendingWhere.push(`i.client_id = $${pi}`);
    pendingParams.push(clientId);
    pi += 1;
  }
  if (projectId) {
    pendingWhere.push(`i.project_id = $${pi}`);
    pendingParams.push(projectId);
    pi += 1;
  }
  const { rows: openPending } = await query(
    `SELECT COALESCE(SUM(GREATEST(COALESCE(i.amount,0) - COALESCE(i.paid,0), 0)), 0)::float AS pending,
            COUNT(*)::int AS open_count
     FROM invoices i
     WHERE ${pendingWhere.join(' AND ')}`,
    pendingParams
  );
  const pendingTotal = Number(openPending[0]?.pending || pendingAmount);
  const openInvoiceCount = Number(openPending[0]?.open_count || 0);

  const dayCount = daysBetween(from, toInclusive);
  const avgDailyReceipt = totalEarnings / dayCount;

  // Time series — fill buckets based on view
  let seriesSql: string;
  if (view === 'month' || view === 'months') {
    seriesSql = `
      SELECT to_char(date_trunc('month', p.paid_on), 'YYYY-MM-DD') AS bucket,
             COALESCE(SUM(p.amount), 0)::float AS earnings
      ${paymentJoin}
      WHERE ${whereSql}
      GROUP BY 1 ORDER BY 1`;
  } else if (view === 'week' || view === 'weeks') {
    seriesSql = `
      SELECT to_char(date_trunc('week', p.paid_on), 'YYYY-MM-DD') AS bucket,
             COALESCE(SUM(p.amount), 0)::float AS earnings
      ${paymentJoin}
      WHERE ${whereSql}
      GROUP BY 1 ORDER BY 1`;
  } else if (view === 'year' || view === 'years') {
    seriesSql = `
      SELECT to_char(date_trunc('year', p.paid_on), 'YYYY-MM-DD') AS bucket,
             COALESCE(SUM(p.amount), 0)::float AS earnings
      ${paymentJoin}
      WHERE ${whereSql}
      GROUP BY 1 ORDER BY 1`;
  } else {
    seriesSql = `
      SELECT to_char(p.paid_on, 'YYYY-MM-DD') AS bucket,
             COALESCE(SUM(p.amount), 0)::float AS earnings
      ${paymentJoin}
      WHERE ${whereSql}
      GROUP BY 1 ORDER BY 1`;
  }

  const { rows: seriesRows } = await query(seriesSql, params);
  const seriesMap = new Map(seriesRows.map((r) => [String(r.bucket).slice(0, 10), Number(r.earnings)]));

  const timeSeries: { date: string; label: string; earnings: number }[] = [];
  if (view === 'days' || view === 'day' || view === 'custom' || !view) {
    let cur = from;
    while (cur <= toInclusive) {
      const d = new Date(`${cur}T00:00:00`);
      timeSeries.push({
        date: cur,
        label: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }),
        earnings: seriesMap.get(cur) || 0,
      });
      cur = addDays(cur, 1);
      if (timeSeries.length > 120) break;
    }
  } else {
    for (const [date, earnings] of seriesMap) {
      const d = new Date(`${date}T00:00:00`);
      let label = date;
      if (view.startsWith('week')) {
        label = `W ${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}`;
      } else if (view.startsWith('month')) {
        label = d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
      } else if (view.startsWith('year')) {
        label = String(d.getFullYear());
      }
      timeSeries.push({ date, label, earnings });
    }
  }

  // By project
  const { rows: projectRows } = await query(
    `SELECT COALESCE(cp.id, 0) AS project_id,
            COALESCE(cp.name, 'No Project') AS project,
            COALESCE(SUM(p.amount), 0)::float AS amount
     ${paymentJoin}
     WHERE ${whereSql}
     GROUP BY cp.id, cp.name
     ORDER BY amount DESC
     LIMIT 12`,
    params
  );
  const byProject = projectRows.map((r, idx) => ({
    projectId: Number(r.project_id) || null,
    project: String(r.project),
    amount: Number(r.amount),
    color: PROJECT_COLORS[idx % PROJECT_COLORS.length],
  }));

  // Monthly comparison — current calendar year vs previous, filtered by client/project when set
  const year = now.getFullYear();
  const mcParams: unknown[] = [];
  const mcWhere: string[] = [`EXTRACT(YEAR FROM p.paid_on) IN ($1, $2)`];
  mcParams.push(year, year - 1);
  let mci = 3;
  if (clientId) {
    mcWhere.push(`p.client_id = $${mci}`);
    mcParams.push(clientId);
    mci += 1;
  }
  if (projectId) {
    mcWhere.push(`p.project_id = $${mci}`);
    mcParams.push(projectId);
    mci += 1;
  }
  if (status) {
    mcWhere.push(`LOWER(p.status) = LOWER($${mci})`);
    mcParams.push(status);
    mci += 1;
  }

  const { rows: monthRows } = await query(
    `SELECT EXTRACT(YEAR FROM p.paid_on)::int AS yr,
            EXTRACT(MONTH FROM p.paid_on)::int AS mo,
            COALESCE(SUM(p.amount), 0)::float AS amount
     FROM payments p
     WHERE ${mcWhere.join(' AND ')}
     GROUP BY 1, 2
     ORDER BY 1, 2`,
    mcParams
  );

  const currentYear = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    label: monthLabel(i + 1),
    amount: 0,
  }));
  const previousYear = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    label: monthLabel(i + 1),
    amount: 0,
  }));
  for (const r of monthRows) {
    const mo = Number(r.mo);
    const amt = Number(r.amount);
    if (Number(r.yr) === year) currentYear[mo - 1].amount = amt;
    else previousYear[mo - 1].amount = amt;
  }

  // Top clients
  const { rows: clientRows } = await query(
    `SELECT COALESCE(cl.id, 0) AS client_id,
            COALESCE(cl.company_name, cl.name, 'Unknown') AS client,
            COALESCE(SUM(p.amount), 0)::float AS amount
     ${paymentJoin}
     WHERE ${whereSql}
     GROUP BY cl.id, cl.company_name, cl.name
     ORDER BY amount DESC
     LIMIT 8`,
    params
  );
  const topClients = clientRows.map((r) => ({
    clientId: Number(r.client_id) || null,
    client: String(r.client),
    amount: Number(r.amount),
  }));

  // Transaction log
  const { rows: logRows } = await query(
    `SELECT p.id, p.paid_on, p.amount, p.currency, p.status,
            p.invoice_id, inv.invoice_no,
            COALESCE(cp.name, '') AS project_name,
            COALESCE(cl.company_name, cl.name, '') AS client_name
     ${paymentJoin}
     WHERE ${whereSql}
     ORDER BY p.paid_on DESC, p.id DESC
     LIMIT 200`,
    params
  );

  const transactionLog = logRows.map((r) => ({
    id: Number(r.id),
    paid_on: r.paid_on ? String(r.paid_on).slice(0, 10) : null,
    amount: Number(r.amount || 0),
    currency: String(r.currency || 'USD'),
    amount_usd: Number(r.amount || 0),
    status: String(r.status || 'Complete'),
    invoice_id: r.invoice_id ? Number(r.invoice_id) : null,
    invoice_no: r.invoice_no ? String(r.invoice_no) : null,
    project_name: r.project_name ? String(r.project_name) : null,
    client_name: r.client_name ? String(r.client_name) : null,
  }));

  res.json({
    range: { from, to: toInclusive },
    kpis: {
      totalEarnings,
      totalInvoices,
      pendingAmount: pendingTotal,
      avgDailyReceipt,
      openInvoices: openInvoiceCount,
      dayCount,
    },
    timeSeries,
    byProject,
    monthlyComparison: {
      currentYearLabel: String(year),
      previousYearLabel: String(year - 1),
      currentYear,
      previousYear,
    },
    topClients,
    transactionLog,
  });
};

const CATEGORY_COLORS = [
  '#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#a855f7',
  '#06b6d4', '#ec4899', '#84cc16', '#6366f1', '#14b8a6',
];

export const getExpenseReport = async (req: Request, res: Response): Promise<void> => {
  const now = new Date();
  const defaultTo = now.toISOString().slice(0, 10);
  const defaultFromDate = new Date(now);
  defaultFromDate.setDate(defaultFromDate.getDate() - 28);

  const from = toDateOnly(req.query.from, defaultFromDate);
  const toInclusive = toDateOnly(req.query.to, new Date(`${defaultTo}T00:00:00`));
  const toExclusive = addDays(toInclusive, 1);
  const categoryId = parseOptionalId(req.query.category_id);
  const employeeId = parseOptionalId(req.query.employee_id);
  const projectId = parseOptionalId(req.query.project_id);

  const where: string[] = [
    `e.purchase_date >= $1::date`,
    `e.purchase_date < $2::date`,
  ];
  const params: unknown[] = [from, toExclusive];
  let i = 3;

  if (categoryId) {
    where.push(`e.category_id = $${i}`);
    params.push(categoryId);
    i += 1;
  }
  if (employeeId) {
    where.push(`e.employee_id = $${i}`);
    params.push(employeeId);
    i += 1;
  }
  if (projectId) {
    where.push(`e.project_id = $${i}`);
    params.push(projectId);
    i += 1;
  }

  const whereSql = where.join(' AND ');
  const expenseJoin = `
    FROM expenses e
    LEFT JOIN users emp ON emp.id = e.employee_id
    LEFT JOIN client_projects cp ON cp.id = e.project_id
    LEFT JOIN expense_categories cat ON cat.id = e.category_id
  `;

  const { rows: totalRows } = await query(
    `SELECT COALESCE(SUM(e.price * COALESCE(NULLIF(e.exchange_rate, 0), 1)), 0)::float AS total_expenses,
            COUNT(*)::int AS expense_count
     ${expenseJoin}
     WHERE ${whereSql}`,
    params
  );
  const totalExpenses = Number(totalRows[0]?.total_expenses || 0);
  const expenseCount = Number(totalRows[0]?.expense_count || 0);

  const { rows: seriesRows } = await query(
    `SELECT to_char(e.purchase_date, 'YYYY-MM-DD') AS bucket,
            COALESCE(SUM(e.price * COALESCE(NULLIF(e.exchange_rate, 0), 1)), 0)::float AS amount
     ${expenseJoin}
     WHERE ${whereSql}
     GROUP BY 1
     ORDER BY 1`,
    params
  );
  const seriesMap = new Map(
    seriesRows.map((r) => [String(r.bucket).slice(0, 10), Number(r.amount)])
  );

  const timeSeries: { date: string; label: string; amount: number }[] = [];
  for (const [date, amount] of seriesMap) {
    const d = new Date(`${date}T00:00:00`);
    timeSeries.push({
      date,
      label: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }),
      amount,
    });
  }

  const { rows: categoryRows } = await query(
    `SELECT COALESCE(cat.id, 0) AS category_id,
            COALESCE(cat.name, 'Uncategorized') AS category,
            COALESCE(SUM(e.price * COALESCE(NULLIF(e.exchange_rate, 0), 1)), 0)::float AS amount,
            COUNT(*)::int AS count
     ${expenseJoin}
     WHERE ${whereSql}
     GROUP BY cat.id, cat.name
     HAVING COALESCE(SUM(e.price * COALESCE(NULLIF(e.exchange_rate, 0), 1)), 0) > 0
     ORDER BY amount DESC
     LIMIT 12`,
    params
  );
  const byCategory = categoryRows.map((r, idx) => ({
    categoryId: Number(r.category_id) || null,
    category: String(r.category),
    amount: Number(r.amount),
    count: Number(r.count),
    color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
  }));

  const { rows: logRows } = await query(
    `SELECT e.id, e.item_name, e.currency, e.exchange_rate, e.price, e.purchase_date,
            e.purchased_from, e.bank_account, e.bill_name, e.bill_url, e.status,
            e.employee_id, emp.name AS employee_name, emp.designation AS employee_designation,
            emp.avatar_url AS employee_avatar,
            e.project_id, cp.name AS project_name,
            e.category_id, cat.name AS category_name
     ${expenseJoin}
     WHERE ${whereSql}
     ORDER BY e.purchase_date DESC, e.id DESC
     LIMIT 500`,
    params
  );

  const expenses = logRows.map((r) => {
    const price = Number(r.price || 0);
    const rate = Number(r.exchange_rate || 1) || 1;
    return {
      id: Number(r.id),
      item_name: String(r.item_name || ''),
      currency: String(r.currency || 'USD'),
      exchange_rate: rate,
      price,
      price_usd: price * rate,
      purchase_date: r.purchase_date ? String(r.purchase_date).slice(0, 10) : null,
      purchased_from: r.purchased_from ? String(r.purchased_from) : null,
      bank_account: r.bank_account ? String(r.bank_account) : null,
      bill_name: r.bill_name ? String(r.bill_name) : null,
      bill_url: r.bill_url ? String(r.bill_url) : null,
      status: String(r.status || 'Pending'),
      employee_id: r.employee_id ? Number(r.employee_id) : null,
      employee_name: r.employee_name ? String(r.employee_name) : null,
      employee_designation: r.employee_designation ? String(r.employee_designation) : null,
      employee_avatar: r.employee_avatar ? String(r.employee_avatar) : null,
      project_id: r.project_id ? Number(r.project_id) : null,
      project_name: r.project_name ? String(r.project_name) : null,
      category_id: r.category_id ? Number(r.category_id) : null,
      category_name: r.category_name ? String(r.category_name) : null,
    };
  });

  res.json({
    range: { from, to: toInclusive },
    kpis: {
      totalExpenses,
      expenseCount,
    },
    timeSeries,
    byCategory,
    expenses,
  });
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const getDealReport = async (req: Request, res: Response): Promise<void> => {
  const now = new Date();
  const defaultTo = now.toISOString().slice(0, 10);
  const defaultFromDate = new Date(now);
  defaultFromDate.setDate(defaultFromDate.getDate() - 28);

  const tab = String(req.query.tab || 'agent').toLowerCase();
  const year = Number(req.query.year) || now.getFullYear();
  const agentId = parseOptionalId(req.query.agent_id);
  const pipelineId = parseOptionalId(req.query.pipeline_id);
  const category =
    req.query.category && req.query.category !== 'all' ? String(req.query.category).trim() : null;

  const from = toDateOnly(req.query.from, defaultFromDate);
  const toInclusive = toDateOnly(req.query.to, new Date(`${defaultTo}T00:00:00`));
  const toExclusive = addDays(toInclusive, 1);

  // ---- Agent report ----
  const agentParams: unknown[] = [from, toExclusive];
  const agentWhere = [
    `d.close_date IS NOT NULL`,
    `d.close_date >= $1::date`,
    `d.close_date < $2::date`,
  ];
  let ai = 3;
  if (agentId) {
    agentWhere.push(`d.agent_id = $${ai}`);
    agentParams.push(agentId);
    ai += 1;
  }

  const { rows: agentRows } = await query(
    `WITH filtered AS (
       SELECT d.id, d.agent_id, d.value, s.name AS stage_name
       FROM deals d
       LEFT JOIN deal_stages s ON s.id = d.stage_id
       WHERE ${agentWhere.join(' AND ')}
         AND d.agent_id IS NOT NULL
     )
     SELECT
       u.id AS agent_id,
       u.name AS agent_name,
       u.avatar_url AS agent_avatar,
       u.designation AS agent_designation,
       COUNT(f.id)::int AS total_deals,
       COUNT(f.id) FILTER (WHERE LOWER(COALESCE(f.stage_name, '')) = 'won')::int AS won_deals,
       COUNT(f.id) FILTER (WHERE LOWER(COALESCE(f.stage_name, '')) = 'lost')::int AS lost_deals,
       COALESCE(SUM(f.value), 0)::float AS total_amount,
       COALESCE(SUM(f.value) FILTER (WHERE LOWER(COALESCE(f.stage_name, '')) = 'won'), 0)::float AS converted_amount,
       COALESCE(SUM(fu.cnt), 0)::int AS total_follow_ups,
       COALESCE(SUM(fu.pending), 0)::int AS pending_follow_ups
     FROM filtered f
     JOIN users u ON u.id = f.agent_id
     LEFT JOIN (
       SELECT deal_id,
              COUNT(*)::int AS cnt,
              COUNT(*) FILTER (WHERE status = 'pending')::int AS pending
       FROM deal_follow_ups
       GROUP BY deal_id
     ) fu ON fu.deal_id = f.id
     GROUP BY u.id, u.name, u.avatar_url, u.designation
     ORDER BY u.name`,
    agentParams
  );

  const agents = agentRows.map((r) => ({
    agent_id: Number(r.agent_id),
    agent_name: String(r.agent_name || ''),
    agent_avatar: r.agent_avatar ? String(r.agent_avatar) : null,
    agent_designation: r.agent_designation ? String(r.agent_designation) : null,
    total_deals: Number(r.total_deals || 0),
    won_deals: Number(r.won_deals || 0),
    lost_deals: Number(r.lost_deals || 0),
    total_amount: Number(r.total_amount || 0),
    converted_amount: Number(r.converted_amount || 0),
    total_follow_ups: Number(r.total_follow_ups || 0),
    pending_follow_ups: Number(r.pending_follow_ups || 0),
  }));

  // ---- Deal report (year / pipeline / category) ----
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year + 1}-01-01`;
  const dealParams: unknown[] = [yearStart, yearEnd];
  const dealWhere = [
    `d.close_date IS NOT NULL`,
    `d.close_date >= $1::date`,
    `d.close_date < $2::date`,
  ];
  let di = 3;
  if (pipelineId) {
    dealWhere.push(`d.pipeline_id = $${di}`);
    dealParams.push(pipelineId);
    di += 1;
  }
  if (category) {
    dealWhere.push(`d.category = $${di}`);
    dealParams.push(category);
    di += 1;
  }

  const { rows: monthlyRows } = await query(
    `SELECT EXTRACT(MONTH FROM d.close_date)::int AS mo,
            COUNT(*)::int AS deals_to_close,
            COALESCE(SUM(d.value), 0)::float AS total_value,
            COALESCE(AVG(d.value), 0)::float AS avg_value,
            COUNT(*) FILTER (WHERE LOWER(COALESCE(s.name, '')) = 'won')::int AS won_deals,
            COALESCE(SUM(d.value) FILTER (WHERE LOWER(COALESCE(s.name, '')) = 'won'), 0)::float AS won_value,
            COUNT(*) FILTER (WHERE LOWER(COALESCE(s.name, '')) = 'lost')::int AS lost_deals,
            COALESCE(SUM(d.value) FILTER (WHERE LOWER(COALESCE(s.name, '')) = 'lost'), 0)::float AS lost_value,
            COUNT(*) FILTER (WHERE LOWER(COALESCE(s.name, '')) NOT IN ('won', 'lost'))::int AS other_deals,
            COALESCE(SUM(d.value) FILTER (WHERE LOWER(COALESCE(s.name, '')) NOT IN ('won', 'lost')), 0)::float AS other_value
     FROM deals d
     LEFT JOIN deal_stages s ON s.id = d.stage_id
     WHERE ${dealWhere.join(' AND ')}
     GROUP BY 1
     ORDER BY 1`,
    dealParams
  );

  const monthlyMap = new Map(monthlyRows.map((r) => [Number(r.mo), r]));
  const monthly = Array.from({ length: 12 }, (_, i) => {
    const mo = i + 1;
    const r = monthlyMap.get(mo);
    return {
      month: mo,
      label: MONTH_NAMES[i],
      deals_to_close: Number(r?.deals_to_close || 0),
      total_value: Number(r?.total_value || 0),
      avg_value: Number(r?.avg_value || 0),
      won_deals: Number(r?.won_deals || 0),
      won_value: Number(r?.won_value || 0),
      lost_deals: Number(r?.lost_deals || 0),
      lost_value: Number(r?.lost_value || 0),
      other_deals: Number(r?.other_deals || 0),
      other_value: Number(r?.other_value || 0),
    };
  });

  // Stages for chart series
  let stages: { id: number; name: string; color: string; sort_order: number }[] = [];
  if (pipelineId) {
    const { rows } = await query(
      `SELECT s.id, s.name, s.color, s.sort_order
       FROM deal_stages s
       WHERE s.pipeline_id = $1
       ORDER BY s.sort_order, s.id`,
      [pipelineId]
    );
    stages = rows.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      color: String(r.color || '#94a3b8'),
      sort_order: Number(r.sort_order || 0),
    }));
  } else {
    const { rows } = await query(
      `SELECT DISTINCT ON (LOWER(s.name)) s.id, s.name, s.color, s.sort_order
       FROM deal_stages s
       ORDER BY LOWER(s.name), s.sort_order, s.id`
    );
    stages = rows.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      color: String(r.color || '#94a3b8'),
      sort_order: Number(r.sort_order || 0),
    }));
  }

  const { rows: stageMonthRows } = await query(
    `SELECT EXTRACT(MONTH FROM d.close_date)::int AS mo,
            LOWER(COALESCE(s.name, 'unknown')) AS stage_key,
            COALESCE(SUM(d.value), 0)::float AS value
     FROM deals d
     LEFT JOIN deal_stages s ON s.id = d.stage_id
     WHERE ${dealWhere.join(' AND ')}
     GROUP BY 1, 2
     ORDER BY 1`,
    dealParams
  );

  const stageMonthMap = new Map<string, number>();
  for (const r of stageMonthRows) {
    stageMonthMap.set(`${Number(r.mo)}::${String(r.stage_key)}`, Number(r.value));
  }

  const stageSeries = stages.map((s) => ({
    stage_id: s.id,
    stage_name: s.name,
    color: s.color,
    points: Array.from({ length: 12 }, (_, i) => {
      const mo = i + 1;
      const key = `${mo}::${s.name.toLowerCase()}`;
      return {
        month: mo,
        label: monthLabel(mo),
        value: stageMonthMap.get(key) || 0,
      };
    }),
  }));

  const averagePoints = Array.from({ length: 12 }, (_, i) => {
    const mo = i + 1;
    const row = monthlyMap.get(mo);
    const stageCount = Math.max(stages.length, 1);
    const total = Number(row?.total_value || 0);
    return {
      month: mo,
      label: monthLabel(mo),
      value: total / stageCount,
    };
  });

  stageSeries.push({
    stage_id: 0,
    stage_name: 'Average',
    color: '#22c55e',
    points: averagePoints,
  });

  res.json({
    tab,
    range: { from, to: toInclusive },
    year,
    agents,
    monthly,
    stages: stageSeries.map((s) => ({
      stage_id: s.stage_id,
      stage_name: s.stage_name,
      color: s.color,
    })),
    stageSeries,
  });
};
