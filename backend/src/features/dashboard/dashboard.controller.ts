import { query } from '../../shared/config/db';
import type { Request, Response } from 'express';

const OPEN_STAGE_SQL = `LOWER(TRIM(s.name)) NOT IN ('won', 'lost')`;
const TASK_OPEN_SQL = `LOWER(TRIM(COALESCE(st.name, ''))) NOT IN ('completed', 'complete', 'done')`;
const INVOICE_OPEN_SQL = `LOWER(TRIM(COALESCE(i.status, ''))) <> 'paid'`;
//test
export const getDashboardStats = async (_req: Request, res: Response): Promise<void> => {
  const [
    clients,
    employees,
    projects,
    dueInvoicesCount,
    hoursLogged,
    pendingTasksCount,
    pipelineValue,
    pendingFollowUpsCount,
    openDeals,
    leads,
    deals,
    wonDeals,
  ] = await Promise.all([
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM clients'),
    query<{ n: number }>("SELECT COUNT(*)::int AS n FROM users WHERE role <> 'admin'"),
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM client_projects'),
    query<{ n: number }>(`
      SELECT COUNT(*)::int AS n FROM invoices i WHERE ${INVOICE_OPEN_SQL}
    `),
    query<{ hours: number }>(`
      SELECT COALESCE(ROUND(SUM(minutes) / 60.0, 1), 0)::float AS hours
      FROM task_timesheets
    `),
    query<{ n: number }>(`
      SELECT COUNT(*)::int AS n
      FROM project_tasks t
      LEFT JOIN project_task_statuses st ON st.id = t.status_id
      WHERE ${TASK_OPEN_SQL}
    `),
    query<{ total: number }>(`
      SELECT COALESCE(SUM(d.value), 0)::float AS total
      FROM deals d
      JOIN deal_stages s ON s.id = d.stage_id
      WHERE ${OPEN_STAGE_SQL}
    `),
    query<{ n: number }>(`
      SELECT COUNT(*)::int AS n
      FROM deal_follow_ups
      WHERE LOWER(TRIM(COALESCE(status, 'pending'))) = 'pending'
    `),
    query<{ n: number }>(`
      SELECT COUNT(*)::int AS n
      FROM deals d
      JOIN deal_stages s ON s.id = d.stage_id
      WHERE ${OPEN_STAGE_SQL}
    `),
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM lead_contacts'),
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM deals'),
    query<{ n: number }>(`
      SELECT COUNT(*)::int AS n
      FROM deals d
      JOIN deal_stages s ON s.id = d.stage_id
      WHERE LOWER(TRIM(s.name)) = 'won'
    `),
  ]);

  const [
    dealsByStage,
    incomeByMonth,
    timesheetByDay,
    pendingTasks,
    pendingFollowUps,
    upcomingEvents,
    dueInvoices,
    recentProjects,
    recentClients,
    recentLeads,
    expiringContracts,
  ] = await Promise.all([
    query(`
      SELECT
        s.name,
        s.color,
        COUNT(d.id)::int AS count,
        COALESCE(SUM(d.value), 0)::float AS value
      FROM deal_stages s
      LEFT JOIN deals d ON d.stage_id = s.id
      GROUP BY s.id, s.name, s.color, s.sort_order
      ORDER BY s.sort_order
    `),
    query(`
      SELECT
        to_char(date_trunc('month', p.paid_on), 'Mon YYYY') AS label,
        date_trunc('month', p.paid_on) AS bucket,
        COALESCE(SUM(p.amount), 0)::float AS amount
      FROM payments p
      WHERE p.paid_on >= (date_trunc('month', CURRENT_DATE) - INTERVAL '5 months')
      GROUP BY 1, 2
      ORDER BY bucket ASC
    `),
    query(`
      SELECT
        to_char(COALESCE(tt.ended_at, tt.started_at)::date, 'DD Mon') AS label,
        COALESCE(tt.ended_at, tt.started_at)::date AS bucket,
        COALESCE(ROUND(SUM(tt.minutes) / 60.0, 1), 0)::float AS hours
      FROM task_timesheets tt
      WHERE COALESCE(tt.ended_at, tt.started_at)::date
            >= (CURRENT_DATE - INTERVAL '13 days')
      GROUP BY 1, 2
      ORDER BY bucket ASC
    `),
    query(`
      SELECT
        t.id,
        t.title AS name,
        p.name AS project_name,
        t.due_date,
        st.name AS status_name,
        st.color AS status_color,
        u.name AS assignee_name,
        u.avatar_url AS assignee_avatar
      FROM project_tasks t
      LEFT JOIN client_projects p ON p.id = t.project_id
      LEFT JOIN project_task_statuses st ON st.id = t.status_id
      LEFT JOIN users u ON u.id = t.assigned_to
      WHERE ${TASK_OPEN_SQL}
      ORDER BY t.due_date NULLS LAST, t.id DESC
      LIMIT 8
    `),
    query(`
      SELECT
        f.id,
        f.next_follow_up,
        f.remark,
        f.status,
        d.id AS deal_id,
        d.name AS deal_name,
        u.name AS user_name,
        u.avatar_url AS user_avatar
      FROM deal_follow_ups f
      JOIN deals d ON d.id = f.deal_id
      LEFT JOIN users u ON u.id = f.user_id
      WHERE LOWER(TRIM(COALESCE(f.status, 'pending'))) = 'pending'
      ORDER BY f.next_follow_up ASC, f.id ASC
      LIMIT 8
    `),
    query(`
      SELECT
        e.id,
        e.name,
        e.starts_at,
        e.ends_at,
        e.status,
        e.location,
        c.name AS client_name,
        u.name AS employee_name
      FROM events e
      LEFT JOIN clients c ON c.id = e.client_id
      LEFT JOIN users u ON u.id = e.employee_id
      WHERE e.starts_at >= NOW()
        AND LOWER(TRIM(COALESCE(e.status, ''))) <> 'cancelled'
      ORDER BY e.starts_at ASC
      LIMIT 8
    `),
    query(`
      SELECT
        i.id,
        i.invoice_no,
        i.due_date,
        i.status,
        i.amount::float AS amount,
        i.paid::float AS paid,
        GREATEST(COALESCE(i.amount, 0) - COALESCE(i.paid, 0), 0)::float AS unpaid,
        c.name AS client_name
      FROM invoices i
      LEFT JOIN clients c ON c.id = i.client_id
      WHERE ${INVOICE_OPEN_SQL}
      ORDER BY i.due_date NULLS LAST, i.id DESC
      LIMIT 8
    `),
    query(`
      SELECT
        p.id,
        p.name,
        p.status,
        p.deadline,
        p.progress,
        c.name AS client_name
      FROM client_projects p
      LEFT JOIN clients c ON c.id = p.client_id
      ORDER BY p.updated_at DESC NULLS LAST, p.id DESC
      LIMIT 8
    `),
    query(`
      SELECT id, name, email, status, mobile, created_at
      FROM clients
      ORDER BY created_at DESC, id DESC
      LIMIT 8
    `),
    query(`
      SELECT
        l.id,
        l.name,
        l.company_name,
        l.email,
        l.created_at,
        s.name AS source_name,
        u.name AS owner_name
      FROM lead_contacts l
      LEFT JOIN lead_sources s ON s.id = l.lead_source_id
      LEFT JOIN users u ON u.id = l.lead_owner_id
      ORDER BY l.created_at DESC, l.id DESC
      LIMIT 8
    `),
    query(`
      SELECT
        ct.id,
        ct.contract_no,
        ct.subject,
        ct.end_date,
        ct.amount::float AS amount,
        c.name AS client_name
      FROM contracts ct
      LEFT JOIN clients c ON c.id = ct.client_id
      WHERE ct.end_date IS NOT NULL
        AND ct.end_date >= CURRENT_DATE
        AND ct.end_date <= (CURRENT_DATE + INTERVAL '60 days')
      ORDER BY ct.end_date ASC
      LIMIT 8
    `),
  ]);

  res.json({
    totals: {
      clients: clients.rows[0].n,
      employees: employees.rows[0].n,
      projects: projects.rows[0].n,
      dueInvoices: dueInvoicesCount.rows[0].n,
      hoursLogged: hoursLogged.rows[0].hours,
      pendingTasks: pendingTasksCount.rows[0].n,
      dealValue: pipelineValue.rows[0].total,
      pendingFollowUps: pendingFollowUpsCount.rows[0].n,
      openDeals: openDeals.rows[0].n,
      leads: leads.rows[0].n,
      deals: deals.rows[0].n,
      wonDeals: wonDeals.rows[0].n,
    },
    dealsByStage: dealsByStage.rows,
    incomeByMonth: incomeByMonth.rows.map((r) => ({
      label: r.label,
      amount: Number(r.amount) || 0,
    })),
    timesheetByDay: timesheetByDay.rows.map((r) => ({
      label: r.label,
      hours: Number(r.hours) || 0,
    })),
    pendingTasks: pendingTasks.rows,
    pendingFollowUps: pendingFollowUps.rows,
    upcomingEvents: upcomingEvents.rows,
    dueInvoices: dueInvoices.rows,
    recentProjects: recentProjects.rows,
    recentClients: recentClients.rows,
    recentLeads: recentLeads.rows,
    expiringContracts: expiringContracts.rows,
  });
};
