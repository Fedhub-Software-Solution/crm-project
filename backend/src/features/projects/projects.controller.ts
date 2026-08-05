import type { Request, Response } from 'express';
import { query } from '../../shared/config/db';
import { resolveExistingUserId } from '../../shared/utils/resolveUserId';

const SELECT = `
  SELECT p.*,
         cl.name AS client_name,
         cl.company_name AS client_company,
         cl.avatar_url AS client_avatar,
         pc.name AS category_name,
         u.name AS created_by_name,
         COALESCE(
           (SELECT json_agg(json_build_object(
              'id', mu.id,
              'name', mu.name,
              'avatar_url', mu.avatar_url,
              'designation', mu.designation,
              'hourly_rate', pm.hourly_rate,
              'is_admin', pm.is_admin
            ) ORDER BY mu.name)
            FROM project_members pm
            JOIN users mu ON mu.id = pm.user_id
            WHERE pm.project_id = p.id),
           '[]'::json
         ) AS member_users,
         COALESCE(
           (SELECT json_agg(json_build_object(
              'id', pl.id,
              'name', pl.name,
              'color', pl.color
            ) ORDER BY pl.name)
            FROM project_label_links pll
            JOIN project_labels pl ON pl.id = pll.label_id
            WHERE pll.project_id = p.id),
           '[]'::json
         ) AS labels
  FROM client_projects p
  LEFT JOIN clients cl ON cl.id = p.client_id
  LEFT JOIN project_categories pc ON pc.id = p.category_id
  LEFT JOIN users u ON u.id = p.created_by
`;

function parseOptionalId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

function parseMemberIds(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n > 0);
}

function parseLabelIds(value: unknown): number[] {
  return parseMemberIds(value);
}

async function seedProjectStatuses(projectId: number): Promise<void> {
  await query(
    `INSERT INTO project_task_statuses (project_id, name, color, sort_order, is_system)
     SELECT $1, name, color, sort_order, true
     FROM project_task_statuses
     WHERE project_id IS NULL
     ON CONFLICT (project_id, name) DO NOTHING`,
    [projectId]
  );
}

async function syncMembers(projectId: number, memberIds: number[]): Promise<void> {
  const unique = Array.from(new Set(memberIds));
  await query(
    `DELETE FROM project_members WHERE project_id = $1 AND NOT (user_id = ANY($2::int[]))`,
    [projectId, unique.length ? unique : [0]]
  );
  for (const userId of unique) {
    await query(
      `INSERT INTO project_members (project_id, user_id) VALUES ($1, $2)
       ON CONFLICT (project_id, user_id) DO NOTHING`,
      [projectId, userId]
    );
  }
  const names = unique.length
    ? (await query('SELECT name FROM users WHERE id = ANY($1::int[]) ORDER BY name', [unique])).rows
        .map((r) => r.name)
        .join(', ')
    : null;
  await query('UPDATE client_projects SET members = $1 WHERE id = $2', [names, projectId]);
}

async function syncLabels(projectId: number, labelIds: number[]): Promise<void> {
  await query('DELETE FROM project_label_links WHERE project_id = $1', [projectId]);
  for (const labelId of labelIds) {
    await query(
      'INSERT INTO project_label_links (project_id, label_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [projectId, labelId]
    );
  }
}

async function getFullProject(id: number | string) {
  const { rows } = await query(`${SELECT} WHERE p.id = $1`, [id]);
  return rows[0] || null;
}

function bodyToFields(body: Record<string, unknown>) {
  const withoutDeadline = Boolean(body.without_deadline);
  return {
    code: body.code ? String(body.code).trim() : null,
    name: String(body.name || '').trim(),
    client_id: parseOptionalId(body.client_id),
    category_id: parseOptionalId(body.category_id),
    department: body.department ? String(body.department).trim() : null,
    start_date: body.start_date ? String(body.start_date) : null,
    deadline: withoutDeadline ? null : (body.deadline ? String(body.deadline) : null),
    without_deadline: withoutDeadline,
    status: body.status ? String(body.status) : 'in progress',
    progress: Math.max(0, Math.min(100, Number(body.progress) || 0)),
    summary: body.summary != null ? String(body.summary) : null,
    notes: body.notes != null ? String(body.notes) : null,
    public_gantt: body.public_gantt !== false && body.public_gantt !== 'false',
    public_task_board: body.public_task_board !== false && body.public_task_board !== 'false',
    task_approval: Boolean(body.task_approval === true || body.task_approval === 'true'),
    is_public: Boolean(body.is_public === true || body.is_public === 'true'),
    currency: body.currency ? String(body.currency) : 'USD',
    budget: Number(body.budget) || 0,
    hours_estimate: body.hours_estimate != null && body.hours_estimate !== '' ? Number(body.hours_estimate) : null,
    progress_calc: body.progress_calc ? String(body.progress_calc) : null,
    allow_manual_time: Boolean(body.allow_manual_time === true || body.allow_manual_time === 'true'),
    enable_miroboard: Boolean(body.enable_miroboard === true || body.enable_miroboard === 'true'),
    notify_client: Boolean(body.notify_client === true || body.notify_client === 'true'),
    file_url: body.file_url ? String(body.file_url) : null,
    file_name: body.file_name ? String(body.file_name) : null,
    member_ids: parseMemberIds(body.member_ids),
    label_ids: parseLabelIds(body.label_ids),
  };
}

export const getProjects = async (req: Request, res: Response): Promise<void> => {
  const { search, status, progress, from, to, client_id, archived } = req.query;
  const clauses: string[] = [];
  const params: unknown[] = [];
  let i = 1;

  if (archived === 'true') {
    clauses.push('p.is_archived = true');
  } else {
    clauses.push('p.is_archived = false');
  }

  if (search) {
    clauses.push(`(p.name ILIKE $${i} OR p.code ILIKE $${i} OR cl.name ILIKE $${i} OR cl.company_name ILIKE $${i})`);
    params.push(`%${String(search)}%`);
    i += 1;
  }
  if (status && status !== 'all') {
    clauses.push(`p.status = $${i}`);
    params.push(String(status));
    i += 1;
  }
  if (client_id && client_id !== 'all') {
    clauses.push(`p.client_id = $${i}`);
    params.push(Number(client_id));
    i += 1;
  }
  if (from) {
    clauses.push(`p.start_date >= $${i}`);
    params.push(String(from));
    i += 1;
  }
  if (to) {
    clauses.push(`p.start_date <= $${i}`);
    params.push(String(to));
    i += 1;
  }
  if (progress && progress !== 'all') {
    const range = String(progress);
    if (range === '0-20') clauses.push('p.progress BETWEEN 0 AND 20');
    else if (range === '21-40') clauses.push('p.progress BETWEEN 21 AND 40');
    else if (range === '41-60') clauses.push('p.progress BETWEEN 41 AND 60');
    else if (range === '61-80') clauses.push('p.progress BETWEEN 61 AND 80');
    else if (range === '81-100') clauses.push('p.progress BETWEEN 81 AND 100');
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const { rows } = await query(
    `${SELECT} ${where} ORDER BY p.is_pinned DESC, p.id DESC`,
    params
  );
  res.json(rows);
};

export const getProject = async (req: Request, res: Response): Promise<void> => {
  const project = await getFullProject(String(req.params.id));
  if (!project) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  res.json(project);
};

export const createProject = async (req: Request, res: Response): Promise<void> => {
  const f = bodyToFields(req.body || {});
  if (!f.name) {
    res.status(400).json({ message: 'Project name is required' });
    return;
  }
  if (!f.start_date) {
    res.status(400).json({ message: 'Start date is required' });
    return;
  }
  if (!f.without_deadline && !f.deadline) {
    res.status(400).json({ message: 'Deadline is required' });
    return;
  }
  if (!f.member_ids.length) {
    res.status(400).json({ message: 'At least one project member is required' });
    return;
  }
  if (f.client_id) {
    const { rows } = await query('SELECT id FROM clients WHERE id = $1', [f.client_id]);
    if (!rows.length) {
      res.status(400).json({ message: 'Selected client does not exist' });
      return;
    }
  }

  const actorId = await resolveExistingUserId(req.user?.id);

  const { rows } = await query(
    `INSERT INTO client_projects (
      client_id, user_id, created_by, category_id, code, name, start_date, deadline, without_deadline,
      status, progress, department, summary, notes, public_gantt, public_task_board, task_approval,
      is_public, currency, budget, hours_estimate, progress_calc, allow_manual_time, enable_miroboard,
      notify_client, file_url, file_name
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27
    ) RETURNING id`,
    [
      f.client_id, actorId, actorId, f.category_id, f.code, f.name,
      f.start_date, f.deadline, f.without_deadline, f.status, f.progress, f.department,
      f.summary, f.notes, f.public_gantt, f.public_task_board, f.task_approval, f.is_public,
      f.currency, f.budget, f.hours_estimate, f.progress_calc, f.allow_manual_time,
      f.enable_miroboard, f.notify_client, f.file_url, f.file_name,
    ]
  );
  const id = rows[0].id as number;
  await syncMembers(id, f.member_ids);
  await syncLabels(id, f.label_ids);
  await seedProjectStatuses(id);
  res.status(201).json(await getFullProject(id));
};

export const updateProject = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullProject(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  const f = bodyToFields(req.body || {});
  if (!f.name) {
    res.status(400).json({ message: 'Project name is required' });
    return;
  }
  if (!f.start_date) {
    res.status(400).json({ message: 'Start date is required' });
    return;
  }
  if (!f.without_deadline && !f.deadline) {
    res.status(400).json({ message: 'Deadline is required' });
    return;
  }
  if (!f.member_ids.length) {
    res.status(400).json({ message: 'At least one project member is required' });
    return;
  }

  await query(
    `UPDATE client_projects SET
      client_id=$1, category_id=$2, code=$3, name=$4, start_date=$5, deadline=$6, without_deadline=$7,
      status=$8, progress=$9, department=$10, summary=$11, notes=$12, public_gantt=$13,
      public_task_board=$14, task_approval=$15, is_public=$16, currency=$17, budget=$18,
      hours_estimate=$19, progress_calc=$20, allow_manual_time=$21, enable_miroboard=$22,
      notify_client=$23, file_url=$24, file_name=$25
     WHERE id=$26`,
    [
      f.client_id, f.category_id, f.code, f.name, f.start_date, f.deadline, f.without_deadline,
      f.status, f.progress, f.department, f.summary, f.notes, f.public_gantt, f.public_task_board,
      f.task_approval, f.is_public, f.currency, f.budget, f.hours_estimate, f.progress_calc,
      f.allow_manual_time, f.enable_miroboard, f.notify_client, f.file_url, f.file_name,
      req.params.id,
    ]
  );
  await syncMembers(Number(req.params.id), f.member_ids);
  await syncLabels(Number(req.params.id), f.label_ids);
  res.json(await getFullProject(String(req.params.id)));
};

export const deleteProject = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query('DELETE FROM client_projects WHERE id = $1', [req.params.id]);
  if (!rowCount) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  res.json({ message: 'Project deleted' });
};

export const duplicateProject = async (req: Request, res: Response): Promise<void> => {
  const src = await getFullProject(String(req.params.id));
  if (!src) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  const actorId = await resolveExistingUserId(req.user?.id);
  const { rows } = await query(
    `INSERT INTO client_projects (
      client_id, user_id, created_by, category_id, code, name, start_date, deadline, without_deadline,
      status, progress, department, summary, notes, public_gantt, public_task_board, task_approval,
      is_public, currency, budget, hours_estimate, progress_calc, allow_manual_time, enable_miroboard,
      notify_client, file_url, file_name
    )
    SELECT client_id, $2, $2, category_id, code, 'Copy of ' || name, start_date, deadline, without_deadline,
      status, progress, department, summary, notes, public_gantt, public_task_board, task_approval,
      is_public, currency, budget, hours_estimate, progress_calc, allow_manual_time, enable_miroboard,
      notify_client, file_url, file_name
    FROM client_projects WHERE id = $1
    RETURNING id`,
    [req.params.id, actorId]
  );
  const newId = rows[0].id as number;
  await query(
    `INSERT INTO project_members (project_id, user_id, hourly_rate, is_admin)
     SELECT $2, user_id, hourly_rate, is_admin FROM project_members WHERE project_id = $1`,
    [req.params.id, newId]
  );
  await query(
    `INSERT INTO project_label_links (project_id, label_id)
     SELECT $2, label_id FROM project_label_links WHERE project_id = $1`,
    [req.params.id, newId]
  );
  await seedProjectStatuses(newId);
  const memberIds = (src.member_users || []).map((m: { id: number }) => m.id);
  await syncMembers(newId, memberIds);
  res.status(201).json(await getFullProject(newId));
};

export const pinProject = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `UPDATE client_projects SET is_pinned = NOT is_pinned WHERE id = $1 RETURNING id`,
    [req.params.id]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  res.json(await getFullProject(rows[0].id));
};

export const archiveProject = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `UPDATE client_projects SET is_archived = true, is_pinned = false WHERE id = $1 RETURNING id`,
    [req.params.id]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  res.json(await getFullProject(rows[0].id));
};

export const getProjectCategories = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query('SELECT * FROM project_categories ORDER BY name');
  res.json(rows);
};

export const createProjectCategory = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO project_categories (name) VALUES ($1)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING *`,
    [name]
  );
  res.status(201).json(rows[0]);
};

export const getProjectLabels = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query('SELECT * FROM project_labels ORDER BY name');
  res.json(rows);
};

export const createProjectLabel = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  const color = String(req.body?.color || '#3b82f6');
  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO project_labels (name, color) VALUES ($1, $2)
     ON CONFLICT (name) DO UPDATE SET color = EXCLUDED.color RETURNING *`,
    [name, color]
  );
  res.status(201).json(rows[0]);
};

export const getProjectDepartments = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query('SELECT * FROM project_departments ORDER BY name');
  res.json(rows);
};
