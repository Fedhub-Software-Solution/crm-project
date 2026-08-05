import { query } from '../../shared/config/db';
import { notifyUsers } from '../../shared/notifications/notify';
import type { Request, Response } from 'express';
import { logDealHistory } from './dealHistory';

const SELECT = `
  SELECT d.*,
         l.name  AS lead_name,
         l.email AS lead_email,
         l.mobile AS lead_mobile,
         l.company_name AS lead_company_name,
         p.name  AS pipeline_name,
         s.name  AS stage_name,
         s.color AS stage_color,
         ag.name AS agent_name,
         ag.designation AS agent_designation,
         ag.avatar_url AS agent_avatar,
         wt.name AS watcher_name,
         wt.designation AS watcher_designation,
         wt.avatar_url AS watcher_avatar
  FROM deals d
  LEFT JOIN lead_contacts l ON l.id = d.lead_contact_id
  LEFT JOIN pipelines p     ON p.id = d.pipeline_id
  LEFT JOIN deal_stages s   ON s.id = d.stage_id
  LEFT JOIN users ag        ON ag.id = d.agent_id
  LEFT JOIN users wt        ON wt.id = d.watcher_id
`;

export const getDeals = async (req: Request, res: Response): Promise<void> => {
  const {
    search,
    pipeline_id,
    lead_contact_id,
    from,
    to,
    category,
    products,
    stage_id,
  } = req.query;
  const where: string[] = [];
  const params: unknown[] = [];
  if (search) {
    params.push(`%${search}%`);
    where.push(
      `(d.name ILIKE $${params.length} OR l.name ILIKE $${params.length} OR d.contact_details ILIKE $${params.length} OR l.email ILIKE $${params.length})`
    );
  }
  if (pipeline_id && pipeline_id !== 'all') {
    params.push(pipeline_id);
    where.push(`d.pipeline_id = $${params.length}`);
  }
  if (lead_contact_id) {
    params.push(lead_contact_id);
    where.push(`d.lead_contact_id = $${params.length}`);
  }
  if (from) {
    params.push(from);
    where.push(`d.created_at >= $${params.length}::timestamptz`);
  }
  if (to) {
    params.push(to);
    where.push(`d.created_at < $${params.length}::timestamptz`);
  }
  if (category && category !== 'all') {
    params.push(category);
    where.push(`d.category = $${params.length}`);
  }
  if (products && products !== 'all') {
    params.push(products);
    where.push(`d.products = $${params.length}`);
  }
  if (stage_id && stage_id !== 'all') {
    params.push(stage_id);
    where.push(`d.stage_id = $${params.length}`);
  }
  const sql = `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY d.id DESC`;
  const { rows } = await query(sql, params);
  res.json(rows);
};

export const getDeal = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(`${SELECT} WHERE d.id = $1`, [req.params.id]);
  if (!rows.length) {
    res.status(404).json({ message: 'Deal not found' });
    return;
  }
  res.json(rows[0]);
};

export const createDeal = async (req: Request, res: Response): Promise<void> => {
  const {
    name, lead_contact_id, pipeline_id, stage_id, category, agent_id, watcher_id,
    value = 0, currency = 'USD', products, close_date, next_follow_up, contact_details,
  } = req.body;
  const { rows } = await query(
    `INSERT INTO deals
      (name, lead_contact_id, pipeline_id, stage_id, category, agent_id, watcher_id,
       value, currency, products, close_date, next_follow_up, contact_details)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
    [name, lead_contact_id || null, pipeline_id, stage_id, category, agent_id || null, watcher_id || null,
     value, currency, products, close_date || null, next_follow_up || null, contact_details]
  );
  await logDealHistory(rows[0].id, req.user?.id, 'Deal Created', `Deal "${name}" was created`);
  await notifyUsers([rows[0].agent_id, rows[0].watcher_id], {
    actorId: req.user?.id,
    type: 'deal_created',
    title: 'Deal assigned to you',
    message: `Deal "${name}" was created.`,
    link: `/deals/${rows[0].id}`,
    entityType: 'deal',
    entityId: rows[0].id,
  });
  res.status(201).json(rows[0]);
};

export const updateDeal = async (req: Request, res: Response): Promise<void> => {
  const {
    name, lead_contact_id, pipeline_id, stage_id, category, agent_id, watcher_id,
    value, currency, products, close_date, next_follow_up, contact_details,
  } = req.body;
  const { rows } = await query(
    `UPDATE deals SET
       name=$1, lead_contact_id=$2, pipeline_id=$3, stage_id=$4, category=$5,
       agent_id=$6, watcher_id=$7, value=$8, currency=$9, products=$10,
       close_date=$11, next_follow_up=$12, contact_details=$13
     WHERE id=$14 RETURNING *`,
    [name, lead_contact_id || null, pipeline_id, stage_id, category, agent_id || null, watcher_id || null,
     value, currency, products, close_date || null, next_follow_up || null, contact_details, req.params.id]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Deal not found' });
    return;
  }
  await logDealHistory(String(req.params.id), req.user?.id, 'Deal Updated', `Deal "${name}" was updated`);
  await notifyUsers([rows[0].agent_id, rows[0].watcher_id], {
    actorId: req.user?.id,
    type: 'deal_updated',
    title: 'Deal updated',
    message: `Deal "${name}" was updated.`,
    link: `/deals/${rows[0].id}`,
    entityType: 'deal',
    entityId: rows[0].id,
  });
  res.json(rows[0]);
};

export const updateDealStage = async (req: Request, res: Response): Promise<void> => {
  const { stage_id } = req.body;
  const { rows: stages } = await query('SELECT name FROM deal_stages WHERE id = $1', [stage_id]);
  const { rows } = await query('UPDATE deals SET stage_id=$1 WHERE id=$2 RETURNING *', [stage_id, req.params.id]);
  if (!rows.length) {
    res.status(404).json({ message: 'Deal not found' });
    return;
  }
  const stageName = stages[0]?.name || 'Unknown';
  await logDealHistory(String(req.params.id), req.user?.id, 'Stage Changed', `Stage set to "${stageName}"`);
  await notifyUsers([rows[0].agent_id, rows[0].watcher_id], {
    actorId: req.user?.id,
    type: 'deal_stage',
    title: 'Deal stage changed',
    message: `Deal "${rows[0].name}" moved to "${stageName}".`,
    link: `/deals/${rows[0].id}`,
    entityType: 'deal',
    entityId: rows[0].id,
  });
  res.json(rows[0]);
};

export const deleteDeal = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query('DELETE FROM deals WHERE id=$1', [req.params.id]);
  if (!rowCount) {
    res.status(404).json({ message: 'Deal not found' });
    return;
  }
  res.json({ message: 'Deal deleted' });
};
