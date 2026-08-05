import type { Request, Response } from 'express';
import { query } from '../../shared/config/db';
import { notifyUsers } from '../../shared/notifications/notify';
import { resolveExistingUserId } from '../../shared/utils/resolveUserId';
import { getAuthRole } from '../../shared/middleware/roles';

const SELECT = `
  SELECT e.*,
    d.name AS department_name,
    emp.name AS employee_name, emp.avatar_url AS employee_avatar,
    cl.name AS client_name, cl.company_name AS client_company, cl.avatar_url AS client_avatar,
    host.name AS host_name,
    u.name AS created_by_name
  FROM events e
  LEFT JOIN project_departments d ON d.id = e.department_id
  LEFT JOIN users emp ON emp.id = e.employee_id
  LEFT JOIN clients cl ON cl.id = e.client_id
  LEFT JOIN users host ON host.id = e.host_id
  LEFT JOIN users u ON u.id = e.created_by
`;

function parseOptionalId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

function normalizeStatus(value: unknown, fallback = 'Pending') {
  const s = String(value || fallback).trim();
  const lower = s.toLowerCase();
  if (lower === 'completed') return 'Completed';
  if (lower === 'cancelled' || lower === 'canceled') return 'Cancelled';
  if (lower === 'pending') return 'Pending';
  return s || fallback;
}

function normalizeColor(value: unknown) {
  const raw = String(value || '#FF0000').trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(raw)) return raw.toUpperCase();
  if (/^#[0-9A-Fa-f]{3}$/.test(raw)) {
    const [, a, b, c] = raw;
    return `#${a}${a}${b}${b}${c}${c}`.toUpperCase();
  }
  return '#FF0000';
}

function toIso(value: unknown): string | null {
  if (value == null || value === '') return null;
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

async function getFull(id: string | number) {
  const { rows } = await query(`${SELECT} WHERE e.id = $1`, [id]);
  return rows[0] || null;
}

function pickBody(body: Record<string, unknown>) {
  return {
    name: body.name != null ? String(body.name).trim() : '',
    label_color: normalizeColor(body.label_color),
    location: body.location != null ? String(body.location).trim() || null : null,
    description: body.description != null ? String(body.description) : null,
    starts_at: toIso(body.starts_at),
    ends_at: toIso(body.ends_at),
    department_id: parseOptionalId(body.department_id),
    employee_id: parseOptionalId(body.employee_id),
    client_id: parseOptionalId(body.client_id),
    host_id: parseOptionalId(body.host_id),
    status: normalizeStatus(body.status, 'Pending'),
    send_reminder: Boolean(body.send_reminder),
    event_link: body.event_link != null ? String(body.event_link).trim() || null : null,
    file_name: body.file_name != null ? String(body.file_name).trim() || null : null,
    file_url: body.file_url != null ? String(body.file_url) || null : null,
    is_recurring: Boolean(body.is_recurring),
    status_note:
      body.status_note != null && String(body.status_note).trim() !== ''
        ? String(body.status_note).trim()
        : null,
  };
}

export const getEvents = async (req: Request, res: Response): Promise<void> => {
  const { search, from, to, employee_id, client_id, status, mine } = req.query;
  const where: string[] = [];
  const params: unknown[] = [];

  if (mine === '1' || mine === 'true' || getAuthRole(req.user) === 'employee') {
    const uid = Number(req.user?.id);
    if (!Number.isInteger(uid) || uid <= 0) {
      res.json([]);
      return;
    }
    params.push(uid);
    where.push(
      `(e.employee_id = $${params.length} OR e.host_id = $${params.length} OR e.created_by = $${params.length})`
    );
  }

  if (search) {
    params.push(`%${String(search)}%`);
    where.push(
      `(e.name ILIKE $${params.length} OR e.location ILIKE $${params.length} OR cl.name ILIKE $${params.length} OR emp.name ILIKE $${params.length})`
    );
  }
  if (from) {
    params.push(String(from));
    where.push(`e.ends_at >= $${params.length}::timestamptz`);
  }
  if (to) {
    params.push(String(to));
    where.push(`e.starts_at < $${params.length}::timestamptz`);
  }
  if (employee_id && employee_id !== 'all' && getAuthRole(req.user) !== 'employee') {
    params.push(Number(employee_id));
    where.push(`e.employee_id = $${params.length}`);
  }
  if (client_id && client_id !== 'all') {
    params.push(Number(client_id));
    where.push(`e.client_id = $${params.length}`);
  }
  if (status && status !== 'all') {
    params.push(normalizeStatus(status));
    where.push(`e.status = $${params.length}`);
  }

  const sql = `${SELECT}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY e.starts_at ASC`;
  const { rows } = await query(sql, params);
  res.json(rows);
};

export const getEvent = async (req: Request, res: Response): Promise<void> => {
  const row = await getFull(String(req.params.id));
  if (!row) {
    res.status(404).json({ message: 'Event not found' });
    return;
  }
  if (getAuthRole(req.user) === 'employee' && req.user?.id) {
    const uid = req.user.id;
    const empId = row.employee_id != null ? Number(row.employee_id) : null;
    const hostId = row.host_id != null ? Number(row.host_id) : null;
    const created = row.created_by != null ? Number(row.created_by) : null;
    if (empId !== uid && hostId !== uid && created !== uid) {
      res.status(403).json({ message: 'You do not have permission to view this event.' });
      return;
    }
  }
  res.json(row);
};

export const createEvent = async (req: Request, res: Response): Promise<void> => {
  const data = pickBody(req.body || {});
  if (!data.name) {
    res.status(400).json({ message: 'Event name is required' });
    return;
  }
  if (!data.location) {
    res.status(400).json({ message: 'Location (Where) is required' });
    return;
  }
  if (!data.starts_at || !data.ends_at) {
    res.status(400).json({ message: 'Start and end date/time are required' });
    return;
  }
  if (new Date(data.ends_at).getTime() < new Date(data.starts_at).getTime()) {
    res.status(400).json({ message: 'End must be after start' });
    return;
  }
  if (!data.employee_id) {
    res.status(400).json({ message: 'Employee is required' });
    return;
  }
  if (!data.client_id) {
    res.status(400).json({ message: 'Client is required' });
    return;
  }

  const createdBy = await resolveExistingUserId(req.user?.id);
  const { rows } = await query(
    `INSERT INTO events (
      name, label_color, location, description, starts_at, ends_at,
      department_id, employee_id, client_id, host_id, status,
      send_reminder, event_link, file_name, file_url, is_recurring, status_note, created_by
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18
    ) RETURNING id`,
    [
      data.name,
      data.label_color,
      data.location,
      data.description,
      data.starts_at,
      data.ends_at,
      data.department_id,
      data.employee_id,
      data.client_id,
      data.host_id,
      data.status,
      data.send_reminder,
      data.event_link,
      data.file_name,
      data.file_url,
      data.is_recurring,
      data.status_note,
      createdBy,
    ]
  );

  const full = await getFull(rows[0].id);
  await notifyUsers([data.employee_id, data.host_id], {
    actorId: createdBy ?? undefined,
    type: 'event_assigned',
    title: 'Event scheduled',
    message: `Event "${data.name}" was scheduled.`,
    link: `/events`,
    entityType: 'event',
    entityId: rows[0].id,
  });
  res.status(201).json(full);
};

export const updateEvent = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFull(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Event not found' });
    return;
  }

  const data = pickBody({ ...existing, ...(req.body || {}) });
  if (!data.name) {
    res.status(400).json({ message: 'Event name is required' });
    return;
  }
  if (!data.location) {
    res.status(400).json({ message: 'Location (Where) is required' });
    return;
  }
  if (!data.starts_at || !data.ends_at) {
    res.status(400).json({ message: 'Start and end date/time are required' });
    return;
  }
  if (new Date(data.ends_at).getTime() < new Date(data.starts_at).getTime()) {
    res.status(400).json({ message: 'End must be after start' });
    return;
  }
  if (!data.employee_id) {
    res.status(400).json({ message: 'Employee is required' });
    return;
  }
  if (!data.client_id) {
    res.status(400).json({ message: 'Client is required' });
    return;
  }

  await query(
    `UPDATE events SET
      name = $1, label_color = $2, location = $3, description = $4,
      starts_at = $5, ends_at = $6, department_id = $7, employee_id = $8,
      client_id = $9, host_id = $10, status = $11, send_reminder = $12,
      event_link = $13, file_name = $14, file_url = $15, is_recurring = $16,
      status_note = $17
     WHERE id = $18`,
    [
      data.name,
      data.label_color,
      data.location,
      data.description,
      data.starts_at,
      data.ends_at,
      data.department_id,
      data.employee_id,
      data.client_id,
      data.host_id,
      data.status,
      data.send_reminder,
      data.event_link,
      data.file_name,
      data.file_url,
      data.is_recurring,
      data.status_note,
      req.params.id,
    ]
  );

  const full = await getFull(String(req.params.id));
  await notifyUsers([data.employee_id, data.host_id], {
    actorId: req.user?.id,
    type: 'event_updated',
    title: 'Event updated',
    message: `Event "${data.name}" was updated.`,
    link: `/events`,
    entityType: 'event',
    entityId: req.params.id,
  });
  res.json(full);
};

export const deleteEvent = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query('DELETE FROM events WHERE id = $1', [req.params.id]);
  if (!rowCount) {
    res.status(404).json({ message: 'Event not found' });
    return;
  }
  res.json({ message: 'Event deleted' });
};
