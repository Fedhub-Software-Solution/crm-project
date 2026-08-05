import type { Request, Response } from 'express';
import { query } from '../../shared/config/db';
import { createNotification, notifyUsers } from '../../shared/notifications/notify';

const taskIdParam = (req: Request) => String(req.params.id);
const USER = `u.name AS user_name, u.avatar_url AS user_avatar, u.designation AS user_designation`;

async function ensureTask(taskId: string) {
  const { rows } = await query('SELECT id, project_id, logged_minutes FROM project_tasks WHERE id = $1', [taskId]);
  return rows[0] || null;
}

async function addHistory(taskId: string | number, userId: number | null | undefined, action: string, details?: string) {
  await query(
    `INSERT INTO task_history (task_id, user_id, action, details) VALUES ($1,$2,$3,$4)`,
    [taskId, userId ?? null, action, details || null]
  );
}

async function refreshLoggedMinutes(taskId: string | number) {
  const { rows } = await query(
    `SELECT COALESCE(SUM(minutes), 0)::int AS total FROM task_timesheets WHERE task_id = $1 AND is_running = false`,
    [taskId]
  );
  await query('UPDATE project_tasks SET logged_minutes = $1 WHERE id = $2', [rows[0].total, taskId]);
}

function formatShortDuration(minutes: number) {
  if (!minutes) return '0s';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

// ---- Files ----
export const getTaskFiles = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT f.*, ${USER}
     FROM task_files f LEFT JOIN users u ON u.id = f.user_id
     WHERE f.task_id = $1 ORDER BY f.created_at DESC, f.id DESC`,
    [taskIdParam(req)]
  );
  res.json(rows);
};

export const createTaskFile = async (req: Request, res: Response): Promise<void> => {
  const fileName = String(req.body?.file_name || '').trim();
  const fileUrl = String(req.body?.file_url || '').trim();
  if (!fileName || !fileUrl) {
    res.status(400).json({ message: 'File name and file data are required' });
    return;
  }
  if (!(await ensureTask(taskIdParam(req)))) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO task_files (task_id, user_id, file_name, file_url, file_size, mime_type)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [
      taskIdParam(req),
      req.user?.id ?? null,
      fileName,
      fileUrl,
      req.body?.file_size != null ? Number(req.body.file_size) : null,
      req.body?.mime_type ? String(req.body.mime_type) : null,
    ]
  );
  await addHistory(taskIdParam(req), req.user?.id, 'file_uploaded', fileName);
  res.status(201).json(rows[0]);
};

export const deleteTaskFile = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM task_files WHERE id = $1 AND task_id = $2',
    [String(req.params.fileId), taskIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'File not found' });
    return;
  }
  await addHistory(taskIdParam(req), req.user?.id, 'file_deleted', 'A file was deleted');
  res.json({ message: 'File deleted' });
};

// ---- Sub tasks ----
export const getSubTasks = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT st.*,
            s.name AS status_name, s.color AS status_color,
            au.name AS assignee_name, au.avatar_url AS assignee_avatar
     FROM project_tasks st
     LEFT JOIN project_task_statuses s ON s.id = st.status_id
     LEFT JOIN users au ON au.id = st.assigned_to
     WHERE st.parent_task_id = $1
     ORDER BY st.id DESC`,
    [taskIdParam(req)]
  );
  res.json(rows);
};

export const createSubTask = async (req: Request, res: Response): Promise<void> => {
  const parent = await ensureTask(taskIdParam(req));
  if (!parent) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  const title = String(req.body?.title || '').trim();
  if (!title) {
    res.status(400).json({ message: 'Title is required' });
    return;
  }

  let statusId = req.body?.status_id ? Number(req.body.status_id) : null;
  if (!statusId) {
    if (parent.project_id) {
      const { rows } = await query(
        `SELECT id FROM project_task_statuses WHERE project_id = $1 AND name = 'Incomplete' LIMIT 1`,
        [parent.project_id]
      );
      statusId = rows[0]?.id || null;
    } else {
      const { rows } = await query(
        `SELECT id FROM project_task_statuses WHERE project_id IS NULL AND name = 'Incomplete' LIMIT 1`
      );
      statusId = rows[0]?.id || null;
    }
  }

  const { rows } = await query(
    `INSERT INTO project_tasks (
      parent_task_id, project_id, status_id, title, description, start_date, due_date,
      assigned_to, created_by, priority
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Medium') RETURNING *`,
    [
      taskIdParam(req),
      parent.project_id,
      statusId,
      title,
      req.body?.description || null,
      req.body?.start_date || null,
      req.body?.due_date || null,
      req.body?.assigned_to || null,
      req.user?.id ?? null,
    ]
  );
  await addHistory(taskIdParam(req), req.user?.id, 'subtask_added', `Sub task "${title}" added`);
  await createNotification({
    userId: rows[0].assigned_to,
    actorId: req.user?.id,
    type: 'task_assigned',
    title: 'Subtask assigned to you',
    message: `Subtask "${title}" was assigned to you.`,
    link: `/work/tasks/${taskIdParam(req)}`,
    entityType: 'task',
    entityId: rows[0].id,
  });
  res.status(201).json(rows[0]);
};

export const deleteSubTask = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM project_tasks WHERE id = $1 AND parent_task_id = $2',
    [String(req.params.subTaskId), taskIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Sub task not found' });
    return;
  }
  await addHistory(taskIdParam(req), req.user?.id, 'subtask_deleted', 'A sub task was deleted');
  res.json({ message: 'Sub task deleted' });
};

// ---- Comments ----
export const getTaskComments = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT c.*, ${USER}
     FROM task_comments c LEFT JOIN users u ON u.id = c.user_id
     WHERE c.task_id = $1 ORDER BY c.created_at DESC, c.id DESC`,
    [taskIdParam(req)]
  );
  res.json(rows);
};

export const createTaskComment = async (req: Request, res: Response): Promise<void> => {
  const message = String(req.body?.message || '').trim();
  if (!message) {
    res.status(400).json({ message: 'Comment is required' });
    return;
  }
  if (!(await ensureTask(taskIdParam(req)))) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO task_comments (task_id, user_id, message) VALUES ($1,$2,$3) RETURNING id`,
    [taskIdParam(req), req.user?.id ?? null, message]
  );
  const { rows: full } = await query(
    `SELECT c.*, ${USER} FROM task_comments c LEFT JOIN users u ON u.id = c.user_id WHERE c.id = $1`,
    [rows[0].id]
  );
  await addHistory(taskIdParam(req), req.user?.id, 'comment_added', 'Comment added');
  const { rows: taskRows } = await query(
    'SELECT id, title, assigned_to, created_by FROM project_tasks WHERE id = $1',
    [taskIdParam(req)]
  );
  const task = taskRows[0];
  await notifyUsers([task?.assigned_to, task?.created_by], {
    actorId: req.user?.id,
    type: 'task_comment',
    title: 'New comment on task',
    message: `Comment on "${task?.title || 'task'}": ${message.slice(0, 120)}`,
    link: `/work/tasks/${taskIdParam(req)}`,
    entityType: 'task',
    entityId: taskIdParam(req),
  });
  res.status(201).json(full[0]);
};

export const deleteTaskComment = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM task_comments WHERE id = $1 AND task_id = $2',
    [String(req.params.commentId), taskIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Comment not found' });
    return;
  }
  res.json({ message: 'Comment deleted' });
};

// ---- Notes ----
export const getTaskNotes = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT n.*, ${USER}
     FROM task_notes n LEFT JOIN users u ON u.id = n.user_id
     WHERE n.task_id = $1 ORDER BY n.created_at DESC, n.id DESC`,
    [taskIdParam(req)]
  );
  res.json(rows);
};

export const createTaskNote = async (req: Request, res: Response): Promise<void> => {
  const note = String(req.body?.note || '').trim();
  if (!note) {
    res.status(400).json({ message: 'Note is required' });
    return;
  }
  if (!(await ensureTask(taskIdParam(req)))) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO task_notes (task_id, user_id, note) VALUES ($1,$2,$3) RETURNING id`,
    [taskIdParam(req), req.user?.id ?? null, note]
  );
  const { rows: full } = await query(
    `SELECT n.*, ${USER} FROM task_notes n LEFT JOIN users u ON u.id = n.user_id WHERE n.id = $1`,
    [rows[0].id]
  );
  await addHistory(taskIdParam(req), req.user?.id, 'note_added', 'Note added');
  res.status(201).json(full[0]);
};

export const deleteTaskNote = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM task_notes WHERE id = $1 AND task_id = $2',
    [String(req.params.noteId), taskIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Note not found' });
    return;
  }
  res.json({ message: 'Note deleted' });
};

// ---- Timesheet ----
export const getTaskTimesheets = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT ts.*, ${USER}
     FROM task_timesheets ts LEFT JOIN users u ON u.id = ts.user_id
     WHERE ts.task_id = $1
     ORDER BY ts.is_running DESC, ts.started_at DESC, ts.id DESC`,
    [taskIdParam(req)]
  );
  res.json(
    rows.map((row) => ({
      ...row,
      duration_label: formatShortDuration(Number(row.minutes || 0)),
    }))
  );
};

export const startTaskTimer = async (req: Request, res: Response): Promise<void> => {
  const task = await ensureTask(taskIdParam(req));
  if (!task) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  const { rows: running } = await query(
    `SELECT id FROM task_timesheets WHERE task_id = $1 AND is_running = true LIMIT 1`,
    [taskIdParam(req)]
  );
  if (running.length) {
    res.status(400).json({ message: 'Timer is already running for this task' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO task_timesheets (task_id, user_id, started_at, is_running, minutes)
     VALUES ($1,$2,now(),true,0) RETURNING *`,
    [taskIdParam(req), req.user?.id ?? null]
  );
  await query('UPDATE project_tasks SET timer_started_at = now() WHERE id = $1', [taskIdParam(req)]);
  await addHistory(taskIdParam(req), req.user?.id, 'timer_started', 'Timer started');
  res.status(201).json(rows[0]);
};

export const stopTaskTimer = async (req: Request, res: Response): Promise<void> => {
  const { rows: running } = await query(
    `SELECT * FROM task_timesheets WHERE task_id = $1 AND is_running = true ORDER BY id DESC LIMIT 1`,
    [taskIdParam(req)]
  );
  if (!running.length) {
    res.status(400).json({ message: 'No running timer found' });
    return;
  }
  const started = new Date(running[0].started_at).getTime();
  const minutes = Math.max(1, Math.round((Date.now() - started) / 60000));
  const { rows } = await query(
    `UPDATE task_timesheets
     SET ended_at = now(), minutes = $1, is_running = false, note = COALESCE($2, note)
     WHERE id = $3 RETURNING *`,
    [minutes, req.body?.note || null, running[0].id]
  );
  await query('UPDATE project_tasks SET timer_started_at = NULL WHERE id = $1', [taskIdParam(req)]);
  await refreshLoggedMinutes(taskIdParam(req));
  await addHistory(taskIdParam(req), req.user?.id, 'timer_stopped', `Logged ${formatShortDuration(minutes)}`);
  res.json({ ...rows[0], duration_label: formatShortDuration(minutes) });
};

export const createTaskTimesheet = async (req: Request, res: Response): Promise<void> => {
  if (!(await ensureTask(taskIdParam(req)))) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  const minutes = Number(req.body?.minutes) || 0;
  if (minutes <= 0) {
    res.status(400).json({ message: 'Minutes must be greater than 0' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO task_timesheets (task_id, user_id, started_at, ended_at, minutes, note, is_running)
     VALUES ($1,$2,COALESCE($3::timestamptz, now()), COALESCE($4::timestamptz, now()), $5, $6, false)
     RETURNING *`,
    [
      taskIdParam(req),
      req.user?.id ?? null,
      req.body?.started_at || null,
      req.body?.ended_at || null,
      minutes,
      req.body?.note || null,
    ]
  );
  await refreshLoggedMinutes(taskIdParam(req));
  await addHistory(taskIdParam(req), req.user?.id, 'time_logged', `Logged ${formatShortDuration(minutes)}`);
  res.status(201).json({ ...rows[0], duration_label: formatShortDuration(minutes) });
};

export const deleteTaskTimesheet = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM task_timesheets WHERE id = $1 AND task_id = $2',
    [String(req.params.timesheetId), taskIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Timesheet entry not found' });
    return;
  }
  await refreshLoggedMinutes(taskIdParam(req));
  res.json({ message: 'Timesheet entry deleted' });
};

// ---- History ----
export const getTaskHistory = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT h.*, ${USER}
     FROM task_history h LEFT JOIN users u ON u.id = h.user_id
     WHERE h.task_id = $1
     ORDER BY h.created_at DESC, h.id DESC`,
    [taskIdParam(req)]
  );
  res.json(rows);
};

// ---- Mark complete ----
export const markTaskComplete = async (req: Request, res: Response): Promise<void> => {
  const task = await ensureTask(taskIdParam(req));
  if (!task) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  const { rows: parent } = await query('SELECT project_id FROM project_tasks WHERE id = $1', [taskIdParam(req)]);
  const projectId = parent[0]?.project_id;
  let statusQuery;
  let params: unknown[];
  if (projectId) {
    statusQuery = `SELECT id FROM project_task_statuses WHERE project_id = $1 AND LOWER(name) = 'completed' LIMIT 1`;
    params = [projectId];
  } else {
    statusQuery = `SELECT id FROM project_task_statuses WHERE project_id IS NULL AND LOWER(name) = 'completed' LIMIT 1`;
    params = [];
  }
  const { rows: statuses } = await query(statusQuery, params);
  if (!statuses.length) {
    res.status(400).json({ message: 'Completed status not found' });
    return;
  }
  await query(
    `UPDATE project_tasks SET status_id = $1, completed_on = CURRENT_DATE WHERE id = $2`,
    [statuses[0].id, taskIdParam(req)]
  );
  // stop running timer if any
  const { rows: running } = await query(
    `SELECT id, started_at FROM task_timesheets WHERE task_id = $1 AND is_running = true`,
    [taskIdParam(req)]
  );
  for (const entry of running) {
    const minutes = Math.max(1, Math.round((Date.now() - new Date(entry.started_at).getTime()) / 60000));
    await query(
      `UPDATE task_timesheets SET ended_at = now(), minutes = $1, is_running = false WHERE id = $2`,
      [minutes, entry.id]
    );
  }
  if (running.length) {
    await query('UPDATE project_tasks SET timer_started_at = NULL WHERE id = $1', [taskIdParam(req)]);
    await refreshLoggedMinutes(taskIdParam(req));
  }
  await addHistory(taskIdParam(req), req.user?.id, 'completed', 'Task marked as complete');
  const { rows: full } = await query(
    `SELECT t.*, s.name AS status_name, s.color AS status_color,
            m.title AS milestone_title, tc.name AS category_name,
            au.name AS assignee_name, au.avatar_url AS assignee_avatar,
            p.name AS project_name, p.code AS project_code
     FROM project_tasks t
     LEFT JOIN project_task_statuses s ON s.id = t.status_id
     LEFT JOIN project_milestones m ON m.id = t.milestone_id
     LEFT JOIN task_categories tc ON tc.id = t.category_id
     LEFT JOIN users au ON au.id = t.assigned_to
     LEFT JOIN client_projects p ON p.id = t.project_id
     WHERE t.id = $1`,
    [taskIdParam(req)]
  );
  res.json({
    ...full[0],
    hours_logged_label: formatShortDuration(Number(full[0].logged_minutes || 0)),
    estimated_time_label: formatShortDuration(Number(full[0].estimated_minutes || 0)),
  });
};

export const markTaskIncomplete = async (req: Request, res: Response): Promise<void> => {
  const task = await ensureTask(taskIdParam(req));
  if (!task) {
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  const { rows: parent } = await query('SELECT project_id FROM project_tasks WHERE id = $1', [taskIdParam(req)]);
  const projectId = parent[0]?.project_id;
  let statusQuery: string;
  let params: unknown[];
  if (projectId) {
    statusQuery = `SELECT id FROM project_task_statuses WHERE project_id = $1 AND LOWER(name) = 'incomplete' LIMIT 1`;
    params = [projectId];
  } else {
    statusQuery = `SELECT id FROM project_task_statuses WHERE project_id IS NULL AND LOWER(name) = 'incomplete' LIMIT 1`;
    params = [];
  }
  const { rows: statuses } = await query(statusQuery, params);
  if (!statuses.length) {
    res.status(400).json({ message: 'Incomplete status not found' });
    return;
  }
  await query(
    `UPDATE project_tasks SET status_id = $1, completed_on = NULL WHERE id = $2`,
    [statuses[0].id, taskIdParam(req)]
  );
  await addHistory(taskIdParam(req), req.user?.id, 'incomplete', 'Task marked as incomplete');
  const { rows: full } = await query(
    `SELECT t.*, s.name AS status_name, s.color AS status_color,
            m.title AS milestone_title, tc.name AS category_name,
            au.name AS assignee_name, au.avatar_url AS assignee_avatar,
            p.name AS project_name, p.code AS project_code,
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
     WHERE t.id = $1`,
    [taskIdParam(req)]
  );
  res.json({
    ...full[0],
    hours_logged_label: formatShortDuration(Number(full[0].logged_minutes || 0)),
    estimated_time_label: formatShortDuration(Number(full[0].estimated_minutes || 0)),
  });
};
