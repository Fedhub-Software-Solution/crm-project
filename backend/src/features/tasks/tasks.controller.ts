import type { Request, Response } from 'express';
import { query } from '../../shared/config/db';

const TASK_SELECT = `
  SELECT t.*,
         s.name AS status_name, s.color AS status_color,
         m.title AS milestone_title,
         tc.name AS category_name,
         au.name AS assignee_name, au.avatar_url AS assignee_avatar,
         p.name AS project_name, p.code AS project_code,
         cl.id AS client_id, cl.name AS client_name, cl.company_name AS client_company,
         (SELECT COUNT(*)::int FROM task_files tf WHERE tf.task_id = t.id) AS files_count,
         (SELECT COUNT(*)::int FROM project_tasks st WHERE st.parent_task_id = t.id) AS subtasks_count,
         (SELECT COUNT(*)::int FROM task_comments tc2 WHERE tc2.task_id = t.id) AS comments_count,
         (SELECT COUNT(*)::int FROM task_timesheets tt WHERE tt.task_id = t.id) AS timesheets_count,
         (SELECT COUNT(*)::int FROM task_notes tn WHERE tn.task_id = t.id) AS notes_count,
         EXISTS (
           SELECT 1 FROM task_timesheets tr
           WHERE tr.task_id = t.id AND tr.is_running = true
         ) AS timer_running
  FROM project_tasks t
  LEFT JOIN project_task_statuses s ON s.id = t.status_id
  LEFT JOIN project_milestones m ON m.id = t.milestone_id
  LEFT JOIN task_categories tc ON tc.id = t.category_id
  LEFT JOIN users au ON au.id = t.assigned_to
  LEFT JOIN client_projects p ON p.id = t.project_id
  LEFT JOIN clients cl ON cl.id = p.client_id
`;

async function addHistory(taskId: number | string, userId: number | null | undefined, action: string, details?: string) {
  await query(
    `INSERT INTO task_history (task_id, user_id, action, details) VALUES ($1, $2, $3, $4)`,
    [taskId, userId ?? null, action, details || null]
  );
}

function formatShortDuration(minutes: number) {
  if (!minutes) return '0s';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

function mapTask(row: Record<string, unknown>) {
  return {
    ...row,
    estimated_time_label: formatShortDuration(Number(row.estimated_minutes || 0)),
    hours_logged_label: formatShortDuration(Number(row.logged_minutes || 0)),
  } as Record<string, unknown> & {
    estimated_time_label: string;
    hours_logged_label: string;
    project_id?: number | null;
  };
}

function parseOptionalId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

async function ensureProjectStatuses(projectId: number): Promise<void> {
  const { rows } = await query(
    'SELECT id FROM project_task_statuses WHERE project_id = $1 LIMIT 1',
    [projectId]
  );
  if (rows.length) return;
  await query(
    `INSERT INTO project_task_statuses (project_id, name, color, sort_order, is_system)
     SELECT $1, name, color, sort_order, true
     FROM project_task_statuses WHERE project_id IS NULL
     ON CONFLICT (project_id, name) DO NOTHING`,
    [projectId]
  );
}

async function resolveStatusId(
  projectId: number | null,
  statusId: number | null,
  statusName?: string | null
): Promise<number | null> {
  if (statusId) return statusId;
  const name = statusName || 'Incomplete';
  if (projectId) {
    await ensureProjectStatuses(projectId);
    const { rows } = await query(
      `SELECT id FROM project_task_statuses WHERE project_id = $1 AND name = $2 LIMIT 1`,
      [projectId, name]
    );
    return rows[0]?.id || null;
  }
  const { rows } = await query(
    `SELECT id FROM project_task_statuses WHERE project_id IS NULL AND name = $1 LIMIT 1`,
    [name]
  );
  return rows[0]?.id || null;
}

async function nextTaskCode(projectId: number | null): Promise<string> {
  if (projectId) {
    const { rows } = await query('SELECT code, name FROM client_projects WHERE id = $1', [projectId]);
    const prefix = String(rows[0]?.code || rows[0]?.name || 'TASK')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'TSK';
    const { rows: countRows } = await query(
      'SELECT COUNT(*)::int AS n FROM project_tasks WHERE project_id = $1',
      [projectId]
    );
    return `${prefix}-${Number(countRows[0]?.n || 0) + 1}`;
  }
  const { rows } = await query(
    `SELECT COALESCE(MAX(CAST(NULLIF(regexp_replace(code, '\\D', '', 'g'), '') AS INTEGER)), 0) + 1 AS n
     FROM project_tasks WHERE project_id IS NULL`
  );
  return `TASK-${Number(rows[0]?.n || 1)}`;
}

async function getFullTask(id: string | number) {
  const { rows } = await query(`${TASK_SELECT} WHERE t.id = $1`, [id]);
  return rows[0] ? mapTask(rows[0]) : null;
}

export const getTasks = async (req: Request, res: Response): Promise<void> => {
  const { search, status, from, to, assigned_to, project_id, hide_completed, my_tasks, pinned, date_field } =
    req.query;
  const clauses: string[] = ['t.parent_task_id IS NULL'];
  const params: unknown[] = [];
  let i = 1;
  const dateCol =
    String(date_field || '') === 'due' ? 'COALESCE(t.due_date, t.start_date)' : 't.start_date';

  if (search) {
    clauses.push(`(t.title ILIKE $${i} OR t.code ILIKE $${i} OR p.name ILIKE $${i} OR cl.name ILIKE $${i})`);
    params.push(`%${String(search)}%`);
    i += 1;
  }
  if (status && status !== 'all' && status !== 'hide_completed') {
    clauses.push(`s.name = $${i}`);
    params.push(String(status));
    i += 1;
  }
  if (hide_completed === 'true' || status === 'hide_completed') {
    clauses.push(`LOWER(COALESCE(s.name, '')) <> 'completed'`);
  }
  if (from) {
    clauses.push(`${dateCol} >= $${i}`);
    params.push(String(from).slice(0, 10));
    i += 1;
  }
  if (to) {
    clauses.push(`${dateCol} <= $${i}`);
    params.push(String(to).slice(0, 10));
    i += 1;
  }
  if (assigned_to && assigned_to !== 'all') {
    clauses.push(`t.assigned_to = $${i}`);
    params.push(Number(assigned_to));
    i += 1;
  }
  if (project_id && project_id !== 'all') {
    clauses.push(`t.project_id = $${i}`);
    params.push(Number(project_id));
    i += 1;
  }
  if (my_tasks === 'true' && req.user?.id) {
    clauses.push(`t.assigned_to = $${i}`);
    params.push(req.user.id);
    i += 1;
  }
  if (pinned === 'true') {
    clauses.push('t.is_pinned = true');
  }

  const { rows } = await query(
    `${TASK_SELECT} WHERE ${clauses.join(' AND ')} ORDER BY t.is_pinned DESC, t.id DESC`,
    params
  );
  res.json(rows.map(mapTask));
};

export const getTask = async (req: Request, res: Response): Promise<void> => {
  const task = await getFullTask(String(req.params.id));
  if (!task) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  res.json(task);
};

export const createTask = async (req: Request, res: Response): Promise<void> => {
  const title = String(req.body?.title || '').trim();
  if (!title) {
    res.status(400).json({ message: 'Title is required' });
    return;
  }
  const startDate = req.body?.start_date ? String(req.body.start_date) : null;
  if (!startDate) {
    res.status(400).json({ message: 'Start date is required' });
    return;
  }
  const withoutDueDate = Boolean(req.body?.without_due_date);
  const dueDate = withoutDueDate ? null : (req.body?.due_date ? String(req.body.due_date) : null);
  if (!withoutDueDate && !dueDate) {
    res.status(400).json({ message: 'Due date is required' });
    return;
  }

  const projectId = parseOptionalId(req.body?.project_id);
  if (projectId) {
    const { rows } = await query('SELECT id FROM client_projects WHERE id = $1', [projectId]);
    if (!rows.length) {
      res.status(400).json({ message: 'Selected project does not exist' });
      return;
    }
  }

  const statusId = await resolveStatusId(
    projectId,
    parseOptionalId(req.body?.status_id),
    req.body?.status_name ? String(req.body.status_name) : 'Incomplete'
  );
  const code = req.body?.code ? String(req.body.code) : await nextTaskCode(projectId);

  const { rows } = await query(
    `INSERT INTO project_tasks (
      project_id, category_id, status_id, code, title, description, priority,
      start_date, due_date, without_due_date, estimated_minutes, logged_minutes,
      assigned_to, created_by
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
    [
      projectId,
      parseOptionalId(req.body?.category_id),
      statusId,
      code,
      title,
      req.body?.description || null,
      req.body?.priority || 'Medium',
      startDate,
      dueDate,
      withoutDueDate,
      Number(req.body?.estimated_minutes) || 0,
      Number(req.body?.logged_minutes) || 0,
      parseOptionalId(req.body?.assigned_to),
      req.user?.id ?? null,
    ]
  );
  await addHistory(rows[0].id, req.user?.id, 'created', `Task "${title}" created`);
  res.status(201).json(await getFullTask(rows[0].id));
};

export const updateTask = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullTask(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  const title = String(req.body?.title || '').trim();
  if (!title) {
    res.status(400).json({ message: 'Title is required' });
    return;
  }
  const startDate = req.body?.start_date ? String(req.body.start_date) : null;
  if (!startDate) {
    res.status(400).json({ message: 'Start date is required' });
    return;
  }
  const withoutDueDate = Boolean(req.body?.without_due_date);
  const dueDate = withoutDueDate ? null : (req.body?.due_date ? String(req.body.due_date) : null);
  if (!withoutDueDate && !dueDate) {
    res.status(400).json({ message: 'Due date is required' });
    return;
  }

  const projectId = parseOptionalId(req.body?.project_id);
  const statusId = await resolveStatusId(
    projectId,
    parseOptionalId(req.body?.status_id),
    req.body?.status_name ? String(req.body.status_name) : null
  );

  const { rows: statusRows } = statusId
    ? await query('SELECT name FROM project_task_statuses WHERE id = $1', [statusId])
    : { rows: [] as Array<{ name: string }> };
  const completedOn =
    String(statusRows[0]?.name || '').toLowerCase() === 'completed'
      ? new Date().toISOString().slice(0, 10)
      : null;

  await query(
    `UPDATE project_tasks SET
      project_id=$1, category_id=$2, status_id=$3, title=$4, description=$5, priority=$6,
      start_date=$7, due_date=$8, without_due_date=$9, completed_on=$10,
      estimated_minutes=$11, logged_minutes=$12, assigned_to=$13
     WHERE id=$14`,
    [
      projectId,
      parseOptionalId(req.body?.category_id),
      statusId,
      title,
      req.body?.description || null,
      req.body?.priority || 'Medium',
      startDate,
      dueDate,
      withoutDueDate,
      completedOn,
      Number(req.body?.estimated_minutes) || 0,
      Number(req.body?.logged_minutes) || 0,
      parseOptionalId(req.body?.assigned_to),
      req.params.id,
    ]
  );
  await addHistory(String(req.params.id), req.user?.id, 'updated', `Task "${title}" updated`);
  res.json(await getFullTask(String(req.params.id)));
};

export const deleteTask = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query('DELETE FROM project_tasks WHERE id = $1', [req.params.id]);
  if (!rowCount) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  res.json({ message: 'Task deleted' });
};

export const duplicateTask = async (req: Request, res: Response): Promise<void> => {
  const src = await getFullTask(String(req.params.id));
  if (!src) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  const projectId = src.project_id ? Number(src.project_id) : null;
  const code = await nextTaskCode(projectId);
  const { rows } = await query(
    `INSERT INTO project_tasks (
      project_id, category_id, status_id, code, title, description, priority,
      start_date, due_date, without_due_date, estimated_minutes, logged_minutes,
      assigned_to, created_by
    )
    SELECT project_id, category_id, status_id, $2, 'Copy of ' || title, description, priority,
      start_date, due_date, without_due_date, estimated_minutes, 0,
      assigned_to, $3
    FROM project_tasks WHERE id = $1
    RETURNING id`,
    [req.params.id, code, req.user?.id ?? null]
  );
  res.status(201).json(await getFullTask(rows[0].id));
};

export const pinTask = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `UPDATE project_tasks SET is_pinned = NOT is_pinned WHERE id = $1 RETURNING id`,
    [req.params.id]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  res.json(await getFullTask(rows[0].id));
};

export const updateTaskStatus = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullTask(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }

  let statusId = parseOptionalId(req.body?.status_id);
  if (!statusId && req.body?.status_name) {
    statusId = await resolveStatusId(
      existing.project_id ? Number(existing.project_id) : null,
      null,
      String(req.body.status_name)
    );
  }
  if (!statusId) {
    res.status(400).json({ message: 'status_id or status_name is required' });
    return;
  }
  const { rows: statusRows } = await query('SELECT name FROM project_task_statuses WHERE id = $1', [statusId]);
  if (!statusRows.length) {
    res.status(400).json({ message: 'Invalid status' });
    return;
  }
  const completedOn =
    String(statusRows[0].name).toLowerCase() === 'completed'
      ? new Date().toISOString().slice(0, 10)
      : null;
  const { rows } = await query(
    `UPDATE project_tasks SET status_id = $1, completed_on = $2 WHERE id = $3 RETURNING id`,
    [statusId, completedOn, req.params.id]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  await addHistory(rows[0].id, req.user?.id, 'status_changed', `Status changed to ${statusRows[0].name}`);
  res.json(await getFullTask(rows[0].id));
};

export const getTaskStatuses = async (req: Request, res: Response): Promise<void> => {
  const projectId = parseOptionalId(req.query.project_id);
  if (projectId) {
    await ensureProjectStatuses(projectId);
    const { rows } = await query(
      `SELECT * FROM project_task_statuses WHERE project_id = $1 ORDER BY sort_order, id`,
      [projectId]
    );
    res.json(rows);
    return;
  }
  const { rows } = await query(
    `SELECT * FROM project_task_statuses WHERE project_id IS NULL ORDER BY sort_order, id`
  );
  res.json(rows);
};

export const getTaskCategories = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query('SELECT * FROM task_categories ORDER BY name');
  res.json(rows);
};

export const createTaskCategory = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO task_categories (name) VALUES ($1)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING *`,
    [name]
  );
  res.status(201).json(rows[0]);
};
