import { query } from '../../shared/config/db';
export const getDashboardStats = async (_req, res) => {
    const [clients, employees, leads, deals, dealValue, wonDeals] = await Promise.all([
        query('SELECT COUNT(*)::int AS n FROM clients'),
        query("SELECT COUNT(*)::int AS n FROM users WHERE role != 'admin'"),
        query('SELECT COUNT(*)::int AS n FROM lead_contacts'),
        query('SELECT COUNT(*)::int AS n FROM deals'),
        query('SELECT COALESCE(SUM(value),0)::float AS total FROM deals'),
        query("SELECT COUNT(*)::int AS n FROM deals d JOIN deal_stages s ON s.id=d.stage_id WHERE s.name='Won'"),
    ]);
    // Deals grouped by stage (for the pipeline chart)
    const byStage = await query(`
    SELECT s.name, s.color, COUNT(d.id)::int AS count, COALESCE(SUM(d.value),0)::float AS value
    FROM deal_stages s
    LEFT JOIN deals d ON d.stage_id = s.id
    GROUP BY s.id, s.name, s.color
    ORDER BY s.sort_order
  `);
    res.json({
        totals: {
            clients: clients.rows[0].n,
            employees: employees.rows[0].n,
            leads: leads.rows[0].n,
            deals: deals.rows[0].n,
            dealValue: dealValue.rows[0].total,
            wonDeals: wonDeals.rows[0].n,
        },
        dealsByStage: byStage.rows,
    });
};
//# sourceMappingURL=dashboard.controller.js.map