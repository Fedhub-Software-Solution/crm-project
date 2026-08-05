import type { Request, Response } from 'express';
import { query } from '../../shared/config/db';
import { createNotification } from '../../shared/notifications/notify';
import { resolveExistingUserId } from '../../shared/utils/resolveUserId';
import { getAuthRole } from '../../shared/middleware/roles';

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

function parseRepeatUnit(value: unknown): string {
  const unit = String(value || 'day').toLowerCase();
  if (unit === 'week' || unit === 'weeks' || unit === 'week(s)') return 'week';
  if (unit === 'month' || unit === 'months' || unit === 'month(s)') return 'month';
  if (unit === 'year' || unit === 'years' || unit === 'year(s)') return 'year';
  return 'day';
}

function parseTaskExtras(body: Record<string, unknown>) {
  const isRecurring = Boolean(body.is_recurring);
  const hasTimeEstimate = Boolean(body.has_time_estimate);
  return {
    milestone_id: parseOptionalId(body.milestone_id),
    is_private: Boolean(body.is_private),
    is_billable: Boolean(body.is_billable),
    has_time_estimate: hasTimeEstimate,
    is_dependent: Boolean(body.is_dependent),
    depends_on_task_id: Boolean(body.is_dependent) ? parseOptionalId(body.depends_on_task_id) : null,
    is_recurring: isRecurring,
    repeat_interval: isRecurring ? Math.max(1, Number(body.repeat_interval) || 1) : 1,
    repeat_unit: isRecurring ? parseRepeatUnit(body.repeat_unit) : 'day',
    repeat_cycles: isRecurring
      ? (body.repeat_cycles != null && String(body.repeat_cycles).trim() !== ''
        ? Math.max(1, Number(body.repeat_cycles) || 1)
        : null)
      : null,
    label: body.label != null && String(body.label).trim() ? String(body.label).trim() : null,
    estimated_minutes: hasTimeEstimate || body.estimated_minutes != null
      ? Number(body.estimated_minutes) || 0
      : 0,
  };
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
  const {
    search, status, from, to, assigned_to, project_id, hide_completed, my_tasks, pinned,
    date_field, recurring, priority,
  } = req.query;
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
  if (priority && priority !== 'all') {
    clauses.push(`LOWER(t.priority) = LOWER($${i})`);
    params.push(String(priority));
    i += 1;
  }
  if (my_tasks === 'true' && req.user?.id) {
    clauses.push(`t.assigned_to = $${i}`);
    params.push(req.user.id);
    i += 1;
  }
  if (getAuthRole(req.user) === 'employee' && req.user?.id) {
    clauses.push(`(t.assigned_to = $${i} OR t.created_by = $${i})`);
    params.push(req.user.id);
    i += 1;
  }
  if (pinned === 'true') {
    clauses.push('t.is_pinned = true');
  }
  if (recurring === 'true') {
    clauses.push('t.is_recurring = true');
  } else if (recurring === 'false') {
    clauses.push('t.is_recurring = false');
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
  if (getAuthRole(req.user) === 'employee' && req.user?.id) {
    const uid = req.user.id;
    const assigned = task.assigned_to != null ? Number(task.assigned_to) : null;
    const created = task.created_by != null ? Number(task.created_by) : null;
    if (assigned !== uid && created !== uid) {
      res.status(403).json({ message: 'You do not have permission to view this task.' });
      return;
    }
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
  const extras = parseTaskExtras(req.body || {});
  if (extras.is_recurring && extras.repeat_cycles == null) {
    res.status(400).json({ message: 'Cycles is required for recurring tasks' });
    return;
  }
  const createdBy = await resolveExistingUserId(req.user?.id);

  const { rows } = await query(
    `INSERT INTO project_tasks (
      project_id, milestone_id, category_id, status_id, code, title, description, priority,
      start_date, due_date, without_due_date, estimated_minutes, logged_minutes,
      assigned_to, created_by, is_private, is_billable, has_time_estimate, is_dependent,
      depends_on_task_id, is_recurring, repeat_interval, repeat_unit, repeat_cycles, label
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25
    ) RETURNING id`,
    [
      projectId,
      extras.milestone_id,
      parseOptionalId(req.body?.category_id),
      statusId,
      code,
      title,
      req.body?.description || null,
      req.body?.priority || 'Medium',
      startDate,
      dueDate,
      withoutDueDate,
      extras.estimated_minutes,
      Number(req.body?.logged_minutes) || 0,
      parseOptionalId(req.body?.assigned_to),
      createdBy,
      extras.is_private,
      extras.is_billable,
      extras.has_time_estimate,
      extras.is_dependent,
      extras.depends_on_task_id,
      extras.is_recurring,
      extras.repeat_interval,
      extras.repeat_unit,
      extras.repeat_cycles,
      extras.label,
    ]
  );
  await addHistory(rows[0].id, req.user?.id, 'created', `Task "${title}" created`);
  const task = await getFullTask(rows[0].id);
  await createNotification({
    userId: task?.assigned_to as number | null | undefined,
    actorId: req.user?.id,
    type: 'task_assigned',
    title: 'Task assigned to you',
    message: `Task "${title}" was assigned to you.`,
    link: `/work/tasks/${rows[0].id}`,
    entityType: 'task',
    entityId: rows[0].id,
  });
  res.status(201).json(task);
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

  const extras = parseTaskExtras(req.body || {});
  if (extras.is_recurring && extras.repeat_cycles == null) {
    res.status(400).json({ message: 'Cycles is required for recurring tasks' });
    return;
  }

  await query(
    `UPDATE project_tasks SET
      project_id=$1, milestone_id=$2, category_id=$3, status_id=$4, title=$5, description=$6, priority=$7,
      start_date=$8, due_date=$9, without_due_date=$10, completed_on=$11,
      estimated_minutes=$12, logged_minutes=$13, assigned_to=$14,
      is_private=$15, is_billable=$16, has_time_estimate=$17, is_dependent=$18,
      depends_on_task_id=$19, is_recurring=$20, repeat_interval=$21, repeat_unit=$22,
      repeat_cycles=$23, label=$24
     WHERE id=$25`,
    [
      projectId,
      extras.milestone_id,
      parseOptionalId(req.body?.category_id),
      statusId,
      title,
      req.body?.description || null,
      req.body?.priority || 'Medium',
      startDate,
      dueDate,
      withoutDueDate,
      completedOn,
      extras.estimated_minutes,
      Number(req.body?.logged_minutes) || 0,
      parseOptionalId(req.body?.assigned_to),
      extras.is_private,
      extras.is_billable,
      extras.has_time_estimate,
      extras.is_dependent,
      extras.depends_on_task_id,
      extras.is_recurring,
      extras.repeat_interval,
      extras.repeat_unit,
      extras.repeat_cycles,
      extras.label,
      req.params.id,
    ]
  );
  await addHistory(String(req.params.id), req.user?.id, 'updated', `Task "${title}" updated`);
  const task = await getFullTask(String(req.params.id));
  const prevAssignee = existing.assigned_to ? Number(existing.assigned_to) : null;
  const nextAssignee = task?.assigned_to ? Number(task.assigned_to) : null;
  if (nextAssignee && nextAssignee !== prevAssignee) {
    await createNotification({
      userId: nextAssignee,
      actorId: req.user?.id,
      type: 'task_assigned',
      title: 'Task assigned to you',
      message: `Task "${title}" was assigned to you.`,
      link: `/work/tasks/${req.params.id}`,
      entityType: 'task',
      entityId: req.params.id,
    });
  } else {
    await createNotification({
      userId: nextAssignee,
      actorId: req.user?.id,
      type: 'task_updated',
      title: 'Task updated',
      message: `Task "${title}" was updated.`,
      link: `/work/tasks/${req.params.id}`,
      entityType: 'task',
      entityId: req.params.id,
    });
  }
  res.json(task);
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
  const createdBy = await resolveExistingUserId(req.user?.id);
  const { rows } = await query(
    `INSERT INTO project_tasks (
      project_id, milestone_id, category_id, status_id, code, title, description, priority,
      start_date, due_date, without_due_date, estimated_minutes, logged_minutes,
      assigned_to, created_by, is_private, is_billable, has_time_estimate, is_dependent,
      depends_on_task_id, is_recurring, repeat_interval, repeat_unit, repeat_cycles, label
    )
    SELECT project_id, milestone_id, category_id, status_id, $2, 'Copy of ' || title, description, priority,
      start_date, due_date, without_due_date, estimated_minutes, 0,
      assigned_to, $3, is_private, is_billable, has_time_estimate, is_dependent,
      depends_on_task_id, is_recurring, repeat_interval, repeat_unit, repeat_cycles, label
    FROM project_tasks WHERE id = $1
    RETURNING id`,
    [req.params.id, code, createdBy]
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
  const task = await getFullTask(rows[0].id);
  await createNotification({
    userId: (task?.assigned_to as number | null | undefined) ?? (task?.created_by as number | null | undefined),
    actorId: req.user?.id,
    type: 'task_status',
    title: 'Task status updated',
    message: `Task "${task?.title || ''}" is now "${statusRows[0].name}".`,
    link: `/work/tasks/${rows[0].id}`,
    entityType: 'task',
    entityId: rows[0].id,
  });
  res.json(task);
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
