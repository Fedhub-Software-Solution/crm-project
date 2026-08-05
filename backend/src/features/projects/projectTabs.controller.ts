import type { Request, Response } from 'express';
import { query } from '../../shared/config/db';
import { notifyUsers } from '../../shared/notifications/notify';

const projectIdParam = (req: Request) => String(req.params.id);

async function ensureProject(projectId: string): Promise<boolean> {
  const { rows } = await query('SELECT id FROM client_projects WHERE id = $1', [projectId]);
  return rows.length > 0;
}

async function ensureStatuses(projectId: string): Promise<void> {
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

function formatHours(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return `${h} Hour(s) ${m} Minute(s)`;
  if (h) return `${h} Hour(s) 0 Minute(s)`;
  if (m) return `0 Hour(s) ${m} Minute(s)`;
  return '0 Hour(s) 0 Minute(s)';
}

function formatShortDuration(minutes: number) {
  if (!minutes) return '0s';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

// ---- Overview ----
export const getProjectOverview = async (req: Request, res: Response): Promise<void> => {
  const projectId = projectIdParam(req);
  const { rows: projects } = await query(
    `SELECT p.*, cl.name AS client_name, cl.company_name AS client_company, cl.avatar_url AS client_avatar
     FROM client_projects p
     LEFT JOIN clients cl ON cl.id = p.client_id
     WHERE p.id = $1`,
    [projectId]
  );
  if (!projects.length) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  const project = projects[0];
  await ensureStatuses(projectId);

  const { rows: taskStats } = await query(
    `SELECT s.name, s.color, COUNT(t.id)::int AS count
     FROM project_task_statuses s
     LEFT JOIN project_tasks t ON t.status_id = s.id AND t.project_id = $1
     WHERE s.project_id = $1
     GROUP BY s.id, s.name, s.color, s.sort_order
     ORDER BY s.sort_order`,
    [projectId]
  );

  const { rows: hourRows } = await query(
    `SELECT COALESCE(SUM(logged_minutes), 0)::int AS logged_minutes,
            COALESCE(SUM(estimated_minutes), 0)::int AS estimated_minutes
     FROM project_tasks WHERE project_id = $1`,
    [projectId]
  );
  const loggedMinutes = Number(hourRows[0]?.logged_minutes || 0);
  const estimatedMinutes = Number(hourRows[0]?.estimated_minutes || 0);
  const plannedHours = Number(project.hours_estimate || 0) * 60 || estimatedMinutes;
  const budget = Number(project.budget || 0);
  const { rows: invEarn } = await query(
    `SELECT COALESCE(SUM(paid), 0)::float AS earnings
     FROM invoices WHERE project_id = $1 AND lower(status) IN ('paid', 'partial')`,
    [projectId]
  );
  const { rows: expRows } = await query(
    `SELECT COALESCE(SUM(price), 0)::float AS expenses
     FROM expenses WHERE project_id = $1 AND status = 'Approved'`,
    [projectId]
  );
  const earnings = Number(invEarn[0]?.earnings || 0);
  const expenses = Number(expRows[0]?.expenses || 0);
  const profit = earnings - expenses;

  res.json({
    progress: Number(project.progress || 0),
    start_date: project.start_date,
    deadline: project.without_deadline ? null : project.deadline,
    without_deadline: project.without_deadline,
    client: project.client_id
      ? {
          id: project.client_id,
          name: project.client_name,
          company: project.client_company,
          avatar_url: project.client_avatar,
        }
      : null,
    budget,
    currency: project.currency || 'USD',
    hours_logged: formatHours(loggedMinutes),
    hours_logged_minutes: loggedMinutes,
    hours_planned_minutes: plannedHours,
    earnings,
    expenses,
    profit,
    task_stats: taskStats,
    summary: project.summary,
    notes: project.notes,
  });
};

// ---- Members ----
const MEMBER_SELECT = `
  SELECT pm.project_id, pm.user_id AS id, pm.hourly_rate, pm.is_admin,
         u.name, u.avatar_url, u.designation, u.email
  FROM project_members pm
  JOIN users u ON u.id = pm.user_id
  WHERE pm.project_id = $1
  ORDER BY u.name
`;

export const getProjectMembers = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(MEMBER_SELECT, [projectIdParam(req)]);
  res.json(rows);
};

export const addProjectMembers = async (req: Request, res: Response): Promise<void> => {
  const projectId = projectIdParam(req);
  if (!(await ensureProject(projectId))) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  const ids = Array.isArray(req.body?.user_ids)
    ? req.body.user_ids.map((v: unknown) => Number(v)).filter((n: number) => Number.isInteger(n) && n > 0)
    : [];
  if (!ids.length) {
    res.status(400).json({ message: 'Select at least one member' });
    return;
  }
  for (const userId of ids) {
    await query(
      `INSERT INTO project_members (project_id, user_id) VALUES ($1, $2)
       ON CONFLICT (project_id, user_id) DO NOTHING`,
      [projectId, userId]
    );
  }
  const { rows: names } = await query(
    `SELECT string_agg(u.name, ', ' ORDER BY u.name) AS members
     FROM project_members pm JOIN users u ON u.id = pm.user_id WHERE pm.project_id = $1`,
    [projectId]
  );
  await query('UPDATE client_projects SET members = $1 WHERE id = $2', [names[0]?.members || null, projectId]);
  const { rows: projectRows } = await query('SELECT name FROM client_projects WHERE id = $1', [projectId]);
  await notifyUsers(ids, {
    actorId: req.user?.id,
    type: 'project_member',
    title: 'Added to project',
    message: `You were added to project "${projectRows[0]?.name || projectId}".`,
    link: `/work/projects/${projectId}`,
    entityType: 'project',
    entityId: projectId,
  });
  const { rows } = await query(MEMBER_SELECT, [projectId]);
  res.status(201).json(rows);
};

export const updateProjectMember = async (req: Request, res: Response): Promise<void> => {
  const projectId = projectIdParam(req);
  const userId = String(req.params.userId);
  const hourlyRate = req.body?.hourly_rate != null ? Number(req.body.hourly_rate) : 0;
  const isAdmin = Boolean(req.body?.is_admin);

  if (isAdmin) {
    await query('UPDATE project_members SET is_admin = false WHERE project_id = $1', [projectId]);
  }

  const { rows } = await query(
    `UPDATE project_members SET hourly_rate = $1, is_admin = $2
     WHERE project_id = $3 AND user_id = $4 RETURNING *`,
    [hourlyRate, isAdmin, projectId, userId]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Member not found' });
    return;
  }
  const { rows: full } = await query(
    `${MEMBER_SELECT.replace('WHERE pm.project_id = $1', 'WHERE pm.project_id = $1 AND pm.user_id = $2')}`,
    [projectId, userId]
  );
  res.json(full[0]);
};

export const deleteProjectMember = async (req: Request, res: Response): Promise<void> => {
  const projectId = projectIdParam(req);
  const { rowCount } = await query(
    'DELETE FROM project_members WHERE project_id = $1 AND user_id = $2',
    [projectId, String(req.params.userId)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Member not found' });
    return;
  }
  const { rows: names } = await query(
    `SELECT string_agg(u.name, ', ' ORDER BY u.name) AS members
     FROM project_members pm JOIN users u ON u.id = pm.user_id WHERE pm.project_id = $1`,
    [projectId]
  );
  await query('UPDATE client_projects SET members = $1 WHERE id = $2', [names[0]?.members || null, projectId]);
  res.json({ message: 'Member removed' });
};

// ---- Files ----
export const getProjectFiles = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT f.*, u.name AS user_name, u.avatar_url AS user_avatar
     FROM project_files f
     LEFT JOIN users u ON u.id = f.user_id
     WHERE f.project_id = $1
     ORDER BY f.created_at DESC, f.id DESC`,
    [projectIdParam(req)]
  );
  res.json(rows);
};

export const createProjectFile = async (req: Request, res: Response): Promise<void> => {
  const fileName = String(req.body?.file_name || '').trim();
  const fileUrl = String(req.body?.file_url || '').trim();
  if (!fileName || !fileUrl) {
    res.status(400).json({ message: 'File name and file data are required' });
    return;
  }
  if (fileUrl.length > 8_000_000) {
    res.status(400).json({ message: 'File is too large (max ~5MB)' });
    return;
  }
  if (!(await ensureProject(projectIdParam(req)))) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO project_files (project_id, user_id, file_name, file_url, file_size, mime_type)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [
      projectIdParam(req),
      req.user?.id ?? null,
      fileName,
      fileUrl,
      req.body?.file_size != null ? Number(req.body.file_size) : null,
      req.body?.mime_type ? String(req.body.mime_type) : null,
    ]
  );
  res.status(201).json(rows[0]);
};

export const deleteProjectFile = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM project_files WHERE id = $1 AND project_id = $2',
    [String(req.params.fileId), projectIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'File not found' });
    return;
  }
  res.json({ message: 'File deleted' });
};

// ---- Milestones ----
export const getProjectMilestones = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT * FROM project_milestones WHERE project_id = $1 ORDER BY due_date NULLS LAST, id DESC`,
    [projectIdParam(req)]
  );
  res.json(rows);
};

export const createProjectMilestone = async (req: Request, res: Response): Promise<void> => {
  const title = String(req.body?.title || '').trim();
  if (!title) {
    res.status(400).json({ message: 'Title is required' });
    return;
  }
  if (!(await ensureProject(projectIdParam(req)))) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO project_milestones (project_id, title, due_date, status, cost)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [
      projectIdParam(req),
      title,
      req.body?.due_date || null,
      req.body?.status || 'incomplete',
      Number(req.body?.cost) || 0,
    ]
  );
  res.status(201).json(rows[0]);
};

export const updateProjectMilestone = async (req: Request, res: Response): Promise<void> => {
  const title = String(req.body?.title || '').trim();
  if (!title) {
    res.status(400).json({ message: 'Title is required' });
    return;
  }
  const { rows } = await query(
    `UPDATE project_milestones SET title=$1, due_date=$2, status=$3, cost=$4
     WHERE id=$5 AND project_id=$6 RETURNING *`,
    [
      title,
      req.body?.due_date || null,
      req.body?.status || 'incomplete',
      Number(req.body?.cost) || 0,
      String(req.params.milestoneId),
      projectIdParam(req),
    ]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Milestone not found' });
    return;
  }
  res.json(rows[0]);
};

export const deleteProjectMilestone = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM project_milestones WHERE id = $1 AND project_id = $2',
    [String(req.params.milestoneId), projectIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Milestone not found' });
    return;
  }
  res.json({ message: 'Milestone deleted' });
};

// ---- Task statuses ----
export const getProjectTaskStatuses = async (req: Request, res: Response): Promise<void> => {
  await ensureStatuses(projectIdParam(req));
  const { rows } = await query(
    `SELECT * FROM project_task_statuses WHERE project_id = $1 ORDER BY sort_order, id`,
    [projectIdParam(req)]
  );
  res.json(rows);
};

export const createProjectTaskStatus = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Status name is required' });
    return;
  }
  await ensureStatuses(projectIdParam(req));
  const { rows: max } = await query(
    'SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM project_task_statuses WHERE project_id = $1',
    [projectIdParam(req)]
  );
  const { rows } = await query(
    `INSERT INTO project_task_statuses (project_id, name, color, sort_order, is_system)
     VALUES ($1,$2,$3,$4,false) RETURNING *`,
    [projectIdParam(req), name, req.body?.color || '#64748b', max[0].n]
  );
  res.status(201).json(rows[0]);
};

// ---- Tasks ----
const TASK_SELECT = `
  SELECT t.*,
         s.name AS status_name, s.color AS status_color,
         m.title AS milestone_title,
         au.name AS assignee_name, au.avatar_url AS assignee_avatar,
         p.name AS project_name, p.code AS project_code
  FROM project_tasks t
  LEFT JOIN project_task_statuses s ON s.id = t.status_id
  LEFT JOIN project_milestones m ON m.id = t.milestone_id
  LEFT JOIN users au ON au.id = t.assigned_to
  LEFT JOIN client_projects p ON p.id = t.project_id
`;

async function nextTaskCode(projectId: string): Promise<string> {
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

export const getProjectTasks = async (req: Request, res: Response): Promise<void> => {
  const projectId = projectIdParam(req);
  await ensureStatuses(projectId);
  const { search, status, assigned_to, milestone_id, hide_completed } = req.query;
  const clauses = ['t.project_id = $1'];
  const params: unknown[] = [projectId];
  let i = 2;

  if (search) {
    clauses.push(`(t.title ILIKE $${i} OR t.code ILIKE $${i})`);
    params.push(`%${String(search)}%`);
    i += 1;
  }
  if (status && status !== 'all') {
    clauses.push(`s.name = $${i}`);
    params.push(String(status));
    i += 1;
  }
  if (assigned_to && assigned_to !== 'all') {
    clauses.push(`t.assigned_to = $${i}`);
    params.push(Number(assigned_to));
    i += 1;
  }
  if (milestone_id && milestone_id !== 'all') {
    clauses.push(`t.milestone_id = $${i}`);
    params.push(Number(milestone_id));
    i += 1;
  }
  if (hide_completed === 'true' || hide_completed === '1') {
    clauses.push(`LOWER(COALESCE(s.name, '')) <> 'completed'`);
  }

  const { rows } = await query(
    `${TASK_SELECT} WHERE ${clauses.join(' AND ')} ORDER BY t.id DESC`,
    params
  );
  res.json(
    rows.map((row) => ({
      ...row,
      estimated_time_label: formatShortDuration(Number(row.estimated_minutes || 0)),
      hours_logged_label: formatShortDuration(Number(row.logged_minutes || 0)),
    }))
  );
};

export const createProjectTask = async (req: Request, res: Response): Promise<void> => {
  const projectId = projectIdParam(req);
  const title = String(req.body?.title || '').trim();
  if (!title) {
    res.status(400).json({ message: 'Task title is required' });
    return;
  }
  if (!(await ensureProject(projectId))) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  await ensureStatuses(projectId);

  let statusId = req.body?.status_id ? Number(req.body.status_id) : null;
  if (!statusId) {
    const { rows: def } = await query(
      `SELECT id FROM project_task_statuses WHERE project_id = $1 AND name = 'Incomplete' LIMIT 1`,
      [projectId]
    );
    statusId = def[0]?.id || null;
  }

  const code = req.body?.code ? String(req.body.code) : await nextTaskCode(projectId);
  const { rows } = await query(
    `INSERT INTO project_tasks (
      project_id, milestone_id, status_id, code, title, description, priority,
      start_date, due_date, estimated_minutes, logged_minutes, assigned_to, created_by
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
    [
      projectId,
      req.body?.milestone_id || null,
      statusId,
      code,
      title,
      req.body?.description || null,
      req.body?.priority || 'Medium',
      req.body?.start_date || null,
      req.body?.due_date || null,
      Number(req.body?.estimated_minutes) || 0,
      Number(req.body?.logged_minutes) || 0,
      req.body?.assigned_to || null,
      req.user?.id ?? null,
    ]
  );
  const { rows: full } = await query(`${TASK_SELECT} WHERE t.id = $1`, [rows[0].id]);
  res.status(201).json({
    ...full[0],
    estimated_time_label: formatShortDuration(Number(full[0].estimated_minutes || 0)),
    hours_logged_label: formatShortDuration(Number(full[0].logged_minutes || 0)),
  });
};

export const updateProjectTask = async (req: Request, res: Response): Promise<void> => {
  const title = String(req.body?.title || '').trim();
  if (!title) {
    res.status(400).json({ message: 'Task title is required' });
    return;
  }
  const statusName = String(req.body?.status_name || '').toLowerCase();
  const completedOn =
    statusName === 'completed'
      ? req.body?.completed_on || new Date().toISOString().slice(0, 10)
      : null;

  const { rows } = await query(
    `UPDATE project_tasks SET
      milestone_id=$1, status_id=$2, title=$3, description=$4, priority=$5,
      start_date=$6, due_date=$7, completed_on=$8, estimated_minutes=$9,
      logged_minutes=$10, assigned_to=$11
     WHERE id=$12 AND project_id=$13 RETURNING id`,
    [
      req.body?.milestone_id || null,
      req.body?.status_id || null,
      title,
      req.body?.description || null,
      req.body?.priority || 'Medium',
      req.body?.start_date || null,
      req.body?.due_date || null,
      completedOn,
      Number(req.body?.estimated_minutes) || 0,
      Number(req.body?.logged_minutes) || 0,
      req.body?.assigned_to || null,
      String(req.params.taskId),
      projectIdParam(req),
    ]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  const { rows: full } = await query(`${TASK_SELECT} WHERE t.id = $1`, [rows[0].id]);
  res.json({
    ...full[0],
    estimated_time_label: formatShortDuration(Number(full[0].estimated_minutes || 0)),
    hours_logged_label: formatShortDuration(Number(full[0].logged_minutes || 0)),
  });
};

export const updateProjectTaskStatus = async (req: Request, res: Response): Promise<void> => {
  const statusId = Number(req.body?.status_id);
  if (!statusId) {
    res.status(400).json({ message: 'status_id is required' });
    return;
  }
  const { rows: statusRows } = await query(
    'SELECT * FROM project_task_statuses WHERE id = $1 AND project_id = $2',
    [statusId, projectIdParam(req)]
  );
  if (!statusRows.length) {
    res.status(400).json({ message: 'Invalid status' });
    return;
  }
  if (statusRows[0].name === 'Waiting for Approval') {
    // Allow setting via tasks menu, but board will block moves — still allow API from tasks table
  }
  const completedOn =
    String(statusRows[0].name).toLowerCase() === 'completed'
      ? new Date().toISOString().slice(0, 10)
      : null;

  const { rows } = await query(
    `UPDATE project_tasks SET status_id = $1, completed_on = $2
     WHERE id = $3 AND project_id = $4 RETURNING id`,
    [statusId, completedOn, String(req.params.taskId), projectIdParam(req)]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  const { rows: full } = await query(`${TASK_SELECT} WHERE t.id = $1`, [rows[0].id]);
  res.json({
    ...full[0],
    estimated_time_label: formatShortDuration(Number(full[0].estimated_minutes || 0)),
    hours_logged_label: formatShortDuration(Number(full[0].logged_minutes || 0)),
  });
};

export const deleteProjectTask = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM project_tasks WHERE id = $1 AND project_id = $2',
    [String(req.params.taskId), projectIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  res.json({ message: 'Task deleted' });
};
