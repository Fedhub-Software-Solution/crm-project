import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../../shared/config/db';
import { resolveExistingUserId } from '../../shared/utils/resolveUserId';

const clientIdParam = (req: Request) => String(req.params.id);
const itemIdParam = (req: Request) => String(req.params.itemId);

async function ensureClient(clientId: string): Promise<boolean> {
  const { rows } = await query('SELECT id FROM clients WHERE id = $1', [clientId]);
  return rows.length > 0;
}

export const getClientStats = async (req: Request, res: Response): Promise<void> => {
  const clientId = clientIdParam(req);
  const { rows: p } = await query(
    'SELECT COUNT(*)::int AS total_projects FROM client_projects WHERE client_id = $1',
    [clientId]
  );
  const { rows: e } = await query(
    `SELECT COALESCE(SUM(amount), 0)::float AS total_earnings
     FROM client_payments WHERE client_id = $1 AND status = 'complete'`,
    [clientId]
  );
  const { rows: d } = await query(
    `SELECT COUNT(*)::int AS due_invoices FROM client_invoices
     WHERE client_id = $1 AND status = 'unpaid'`,
    [clientId]
  );
  res.json({
    total_projects: p[0]?.total_projects ?? 0,
    total_earnings: e[0]?.total_earnings ?? 0,
    due_invoices: d[0]?.due_invoices ?? 0,
  });
};

function parseMemberIds(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .map((v) => Number(v))
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  );
}

async function syncProjectMembers(projectId: number, memberIds: number[]): Promise<string | null> {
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
  if (!unique.length) {
    await query('UPDATE client_projects SET members = NULL WHERE id = $1', [projectId]);
    return null;
  }
  const { rows } = await query(
    'SELECT name FROM users WHERE id = ANY($1::int[]) ORDER BY name',
    [unique]
  );
  const names = rows.map((r) => r.name).join(', ');
  await query('UPDATE client_projects SET members = $1 WHERE id = $2', [names, projectId]);
  return names;
}

async function seedProjectTaskStatuses(projectId: number): Promise<void> {
  await query(
    `INSERT INTO project_task_statuses (project_id, name, color, sort_order, is_system)
     SELECT $1, name, color, sort_order, true
     FROM project_task_statuses
     WHERE project_id IS NULL
     ON CONFLICT (project_id, name) DO NOTHING`,
    [projectId]
  );
}

async function getClientProjectRow(clientId: string, projectId: string | number) {
  const { rows } = await query(
    `SELECT p.*,
            COALESCE(
              (SELECT array_agg(pm.user_id ORDER BY pm.user_id)
               FROM project_members pm WHERE pm.project_id = p.id),
              '{}'::int[]
            ) AS member_ids
     FROM client_projects p
     WHERE p.id = $1 AND p.client_id = $2`,
    [projectId, clientId]
  );
  return rows[0] || null;
}

// ---- Projects ----
export const getClientProjects = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT p.*,
            COALESCE(
              (SELECT array_agg(pm.user_id ORDER BY pm.user_id)
               FROM project_members pm WHERE pm.project_id = p.id),
              '{}'::int[]
            ) AS member_ids
     FROM client_projects p
     WHERE p.client_id = $1
     ORDER BY p.id DESC`,
    [clientIdParam(req)]
  );
  res.json(rows);
};

export const createClientProject = async (req: Request, res: Response): Promise<void> => {
  const clientId = clientIdParam(req);
  const { code, name, start_date, deadline, status, progress, member_ids } = req.body;
  const memberIds = parseMemberIds(member_ids);
  if (!String(name || '').trim()) {
    res.status(400).json({ message: 'Project name is required' });
    return;
  }
  if (!memberIds.length) {
    res.status(400).json({ message: 'At least one project member is required' });
    return;
  }
  if (!(await ensureClient(clientId))) {
    res.status(404).json({ message: 'Client not found' });
    return;
  }
  const { rows: userCheck } = await query(
    'SELECT id FROM users WHERE id = ANY($1::int[])',
    [memberIds]
  );
  if (userCheck.length !== memberIds.length) {
    res.status(400).json({ message: 'One or more selected members do not exist' });
    return;
  }

  const progressValue = Math.min(100, Math.max(0, Number(progress) || 0));
  const actorId = await resolveExistingUserId(req.user?.id);
  const { rows } = await query(
    `INSERT INTO client_projects
      (client_id, user_id, created_by, code, name, start_date, deadline, status, progress)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [
      clientId,
      actorId,
      actorId,
      code ?? null,
      String(name).trim(),
      start_date || null,
      deadline || null,
      status || 'in progress',
      progressValue,
    ]
  );
  const projectId = rows[0].id as number;
  await syncProjectMembers(projectId, memberIds);
  await seedProjectTaskStatuses(projectId);
  const project = await getClientProjectRow(clientId, projectId);
  res.status(201).json(project);
};

export const updateClientProject = async (req: Request, res: Response): Promise<void> => {
  const clientId = clientIdParam(req);
  const itemId = itemIdParam(req);
  const { code, name, start_date, deadline, status, progress, member_ids } = req.body;
  const memberIds = parseMemberIds(member_ids);
  if (!String(name || '').trim()) {
    res.status(400).json({ message: 'Project name is required' });
    return;
  }
  if (!memberIds.length) {
    res.status(400).json({ message: 'At least one project member is required' });
    return;
  }
  const { rows: userCheck } = await query(
    'SELECT id FROM users WHERE id = ANY($1::int[])',
    [memberIds]
  );
  if (userCheck.length !== memberIds.length) {
    res.status(400).json({ message: 'One or more selected members do not exist' });
    return;
  }

  const progressValue = Math.min(100, Math.max(0, Number(progress) || 0));
  const { rows } = await query(
    `UPDATE client_projects SET
       code=$1, name=$2, start_date=$3, deadline=$4, status=$5, progress=$6
     WHERE id=$7 AND client_id=$8 RETURNING id`,
    [
      code ?? null,
      String(name).trim(),
      start_date || null,
      deadline || null,
      status || 'in progress',
      progressValue,
      itemId,
      clientId,
    ]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  await syncProjectMembers(Number(rows[0].id), memberIds);
  const project = await getClientProjectRow(clientId, itemId);
  res.json(project);
};

export const deleteClientProject = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM client_projects WHERE id=$1 AND client_id=$2',
    [itemIdParam(req), clientIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  res.json({ message: 'Project deleted' });
};

// ---- Invoices ----
const INVOICE_SELECT = `
  SELECT *, (total - paid) AS unpaid FROM client_invoices
`;

export const getClientInvoices = async (req: Request, res: Response): Promise<void> => {
  const { status, search } = req.query;
  const where: string[] = ['client_id = $1'];
  const params: unknown[] = [clientIdParam(req)];
  if (status && status !== 'all') {
    params.push(status);
    where.push(`status = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    where.push(`(invoice_no ILIKE $${params.length} OR project_name ILIKE $${params.length})`);
  }
  const { rows } = await query(
    `${INVOICE_SELECT} WHERE ${where.join(' AND ')} ORDER BY id DESC`,
    params
  );
  res.json(rows);
};

export const createClientInvoice = async (req: Request, res: Response): Promise<void> => {
  const clientId = clientIdParam(req);
  const { code, invoice_no, project_name, total, paid, invoice_date, status } = req.body;
  if (!String(invoice_no || '').trim()) {
    res.status(400).json({ message: 'Invoice number is required' });
    return;
  }
  if (!(await ensureClient(clientId))) {
    res.status(404).json({ message: 'Client not found' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO client_invoices
      (client_id, code, invoice_no, project_name, total, paid, invoice_date, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [
      clientId, code ?? null, String(invoice_no).trim(), project_name ?? null,
      Number(total) || 0, Number(paid) || 0, invoice_date ?? null, status || 'unpaid',
    ]
  );
  const row = { ...rows[0], unpaid: Number(rows[0].total) - Number(rows[0].paid) };
  res.status(201).json(row);
};

export const deleteClientInvoice = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM client_invoices WHERE id=$1 AND client_id=$2',
    [itemIdParam(req), clientIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Invoice not found' });
    return;
  }
  res.json({ message: 'Invoice deleted' });
};

// ---- Estimates ----
export const getClientEstimates = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'SELECT * FROM client_estimates WHERE client_id = $1 ORDER BY id DESC',
    [clientIdParam(req)]
  );
  res.json(rows);
};

export const createClientEstimate = async (req: Request, res: Response): Promise<void> => {
  const clientId = clientIdParam(req);
  const { estimate_no, project_name, total, valid_till, status } = req.body;
  if (!String(estimate_no || '').trim()) {
    res.status(400).json({ message: 'Estimate number is required' });
    return;
  }
  if (!(await ensureClient(clientId))) {
    res.status(404).json({ message: 'Client not found' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO client_estimates
      (client_id, estimate_no, project_name, total, valid_till, status)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [
      clientId, String(estimate_no).trim(), project_name ?? null,
      Number(total) || 0, valid_till ?? null, status || 'draft',
    ]
  );
  res.status(201).json(rows[0]);
};

export const deleteClientEstimate = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM client_estimates WHERE id=$1 AND client_id=$2',
    [itemIdParam(req), clientIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Estimate not found' });
    return;
  }
  res.json({ message: 'Estimate deleted' });
};

// ---- Credit Notes ----
export const getClientCreditNotes = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'SELECT * FROM client_credit_notes WHERE client_id = $1 ORDER BY id DESC',
    [clientIdParam(req)]
  );
  res.json(rows);
};

export const createClientCreditNote = async (req: Request, res: Response): Promise<void> => {
  const clientId = clientIdParam(req);
  const { credit_note_no, invoice_ref, name, total, credit_note_date, status } = req.body;
  if (!String(credit_note_no || '').trim()) {
    res.status(400).json({ message: 'Credit note number is required' });
    return;
  }
  if (!(await ensureClient(clientId))) {
    res.status(404).json({ message: 'Client not found' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO client_credit_notes
      (client_id, credit_note_no, invoice_ref, name, total, credit_note_date, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [
      clientId, String(credit_note_no).trim(), invoice_ref ?? null, name ?? null,
      Number(total) || 0, credit_note_date ?? null, status || 'open',
    ]
  );
  res.status(201).json(rows[0]);
};

export const deleteClientCreditNote = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM client_credit_notes WHERE id=$1 AND client_id=$2',
    [itemIdParam(req), clientIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Credit note not found' });
    return;
  }
  res.json({ message: 'Credit note deleted' });
};

// ---- Payments ----
export const getClientPayments = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'SELECT * FROM client_payments WHERE client_id = $1 ORDER BY id DESC',
    [clientIdParam(req)]
  );
  res.json(rows);
};

export const createClientPayment = async (req: Request, res: Response): Promise<void> => {
  const clientId = clientIdParam(req);
  const { code, project_name, invoice_no, order_no, amount, paid_on, payment_gateway, status } = req.body;
  if (!(await ensureClient(clientId))) {
    res.status(404).json({ message: 'Client not found' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO client_payments
      (client_id, code, project_name, invoice_no, order_no, amount, paid_on, payment_gateway, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [
      clientId, code ?? null, project_name ?? null, invoice_no ?? null, order_no ?? null,
      Number(amount) || 0, paid_on ?? null, payment_gateway ?? null, status || 'complete',
    ]
  );
  res.status(201).json(rows[0]);
};

export const deleteClientPayment = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM client_payments WHERE id=$1 AND client_id=$2',
    [itemIdParam(req), clientIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Payment not found' });
    return;
  }
  res.json({ message: 'Payment deleted' });
};

// ---- Contacts ----
function stripContactSecrets<T extends Record<string, unknown>>(row: T): Omit<T, 'password_hash'> {
  const next = { ...row };
  delete next.password_hash;
  return next;
}

async function resolveContactPasswordHash(
  body: Record<string, unknown>,
  existingHash?: string | null
): Promise<string | null> {
  let passwordHash: string | null = existingHash ?? null;
  const password = String(body.password || '').trim();
  if (password) {
    if (password.length < 8) {
      const err = new Error('Password must have at least 8 characters') as Error & { status?: number };
      err.status = 400;
      throw err;
    }
    passwordHash = await bcrypt.hash(password, 10);
  }
  return passwordHash;
}

function contactFieldValues(body: Record<string, unknown>, passwordHash: string | null) {
  const name = String(body.name || '').trim();
  const mobile = String(body.mobile || body.phone || '').trim() || null;
  return [
    body.title != null && String(body.title).trim() ? String(body.title).trim() : null,
    body.salutation != null && String(body.salutation).trim() ? String(body.salutation).trim() : null,
    name,
    body.email != null && String(body.email).trim() ? String(body.email).trim() : null,
    mobile,
    passwordHash,
    body.country != null && String(body.country).trim() ? String(body.country).trim() : null,
    mobile,
    body.mobile_country_code != null && String(body.mobile_country_code).trim()
      ? String(body.mobile_country_code).trim()
      : null,
    body.address != null && String(body.address).trim() ? String(body.address).trim() : null,
    body.gender != null && String(body.gender).trim() ? String(body.gender).trim() : null,
    body.language != null && String(body.language).trim() ? String(body.language).trim() : 'English',
    Boolean(body.login_allowed),
    body.avatar_url != null && String(body.avatar_url).trim() ? String(body.avatar_url).trim() : null,
  ];
}

export const getClientContacts = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'SELECT * FROM client_contacts WHERE client_id = $1 ORDER BY id DESC',
    [clientIdParam(req)]
  );
  res.json(rows.map((row) => stripContactSecrets(row as Record<string, unknown>)));
};

export const createClientContact = async (req: Request, res: Response): Promise<void> => {
  const clientId = clientIdParam(req);
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Contact name is required' });
    return;
  }
  if (!(await ensureClient(clientId))) {
    res.status(404).json({ message: 'Client not found' });
    return;
  }
  try {
    const passwordHash = await resolveContactPasswordHash(req.body || {});
    const values = contactFieldValues({ ...req.body, name }, passwordHash);
    const { rows } = await query(
      `INSERT INTO client_contacts (
         client_id, title, salutation, name, email, phone, password_hash, country,
         mobile, mobile_country_code, address, gender, language, login_allowed, avatar_url
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       RETURNING *`,
      [clientId, ...values]
    );
    res.status(201).json(stripContactSecrets(rows[0] as Record<string, unknown>));
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    if (e.status === 400) {
      res.status(400).json({ message: e.message });
      return;
    }
    throw err;
  }
};

export const updateClientContact = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Contact name is required' });
    return;
  }
  const { rows: existingRows } = await query(
    'SELECT password_hash FROM client_contacts WHERE id = $1 AND client_id = $2',
    [itemIdParam(req), clientIdParam(req)]
  );
  if (!existingRows.length) {
    res.status(404).json({ message: 'Contact not found' });
    return;
  }
  try {
    const existingHash = (existingRows[0] as { password_hash?: string | null }).password_hash;
    const passwordHash = await resolveContactPasswordHash(req.body || {}, existingHash);
    const values = contactFieldValues({ ...req.body, name }, passwordHash);
    const { rows } = await query(
      `UPDATE client_contacts SET
         title=$1, salutation=$2, name=$3, email=$4, phone=$5, password_hash=$6, country=$7,
         mobile=$8, mobile_country_code=$9, address=$10, gender=$11, language=$12,
         login_allowed=$13, avatar_url=$14, updated_at=now()
       WHERE id=$15 AND client_id=$16
       RETURNING *`,
      [...values, itemIdParam(req), clientIdParam(req)]
    );
    res.json(stripContactSecrets(rows[0] as Record<string, unknown>));
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    if (e.status === 400) {
      res.status(400).json({ message: e.message });
      return;
    }
    throw err;
  }
};

export const deleteClientContact = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM client_contacts WHERE id=$1 AND client_id=$2',
    [itemIdParam(req), clientIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Contact not found' });
    return;
  }
  res.json({ message: 'Contact deleted' });
};

// ---- Documents ----
export const getClientDocuments = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'SELECT * FROM client_documents WHERE client_id = $1 ORDER BY id DESC',
    [clientIdParam(req)]
  );
  res.json(rows);
};

export const createClientDocument = async (req: Request, res: Response): Promise<void> => {
  const clientId = clientIdParam(req);
  const fileName = String(req.body?.file_name || '').trim();
  const fileUrl = String(req.body?.file_url || '').trim();
  if (!fileName || !fileUrl) {
    res.status(400).json({ message: 'File name and data are required' });
    return;
  }
  if (fileUrl.length > 8_000_000) {
    res.status(400).json({ message: 'File is too large (max ~5MB)' });
    return;
  }
  if (!(await ensureClient(clientId))) {
    res.status(404).json({ message: 'Client not found' });
    return;
  }
  const userId = await resolveExistingUserId(req.user?.id);
  const { rows } = await query(
    `INSERT INTO client_documents (client_id, user_id, file_name, file_url, file_size, mime_type)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [
      clientId, userId, fileName, fileUrl,
      req.body?.file_size != null ? Number(req.body.file_size) : null,
      req.body?.mime_type ? String(req.body.mime_type) : null,
    ]
  );
  res.status(201).json(rows[0]);
};

export const deleteClientDocument = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM client_documents WHERE id=$1 AND client_id=$2',
    [itemIdParam(req), clientIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Document not found' });
    return;
  }
  res.json({ message: 'Document deleted' });
};

// ---- Notes ----
export const getClientNotes = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'SELECT * FROM client_notes WHERE client_id = $1 ORDER BY id DESC',
    [clientIdParam(req)]
  );
  res.json(rows);
};

export const createClientNote = async (req: Request, res: Response): Promise<void> => {
  const clientId = clientIdParam(req);
  const title = String(req.body?.title || '').trim();
  const details = String(req.body?.details ?? '');
  const noteType = String(req.body?.note_type || 'public').toLowerCase() === 'private' ? 'private' : 'public';
  if (!title) {
    res.status(400).json({ message: 'Note title is required' });
    return;
  }
  if (!(await ensureClient(clientId))) {
    res.status(404).json({ message: 'Client not found' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO client_notes (client_id, user_id, title, note_type, details)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [clientId, await resolveExistingUserId(req.user?.id), title, noteType, details]
  );
  res.status(201).json(rows[0]);
};

export const updateClientNote = async (req: Request, res: Response): Promise<void> => {
  const title = String(req.body?.title || '').trim();
  const details = String(req.body?.details ?? '');
  const noteType = String(req.body?.note_type || 'public').toLowerCase() === 'private' ? 'private' : 'public';
  if (!title) {
    res.status(400).json({ message: 'Note title is required' });
    return;
  }
  const { rows } = await query(
    `UPDATE client_notes SET title=$1, note_type=$2, details=$3
     WHERE id=$4 AND client_id=$5 RETURNING *`,
    [title, noteType, details, itemIdParam(req), clientIdParam(req)]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Note not found' });
    return;
  }
  res.json(rows[0]);
};

export const deleteClientNote = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM client_notes WHERE id=$1 AND client_id=$2',
    [itemIdParam(req), clientIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Note not found' });
    return;
  }
  res.json({ message: 'Note deleted' });
};

// ---- Tickets ----
export const getClientTickets = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'SELECT * FROM client_tickets WHERE client_id = $1 ORDER BY id DESC',
    [clientIdParam(req)]
  );
  res.json(rows);
};

export const createClientTicket = async (req: Request, res: Response): Promise<void> => {
  const clientId = clientIdParam(req);
  const subject = String(req.body?.subject || '').trim();
  const { status, priority } = req.body;
  if (!subject) {
    res.status(400).json({ message: 'Subject is required' });
    return;
  }
  if (!(await ensureClient(clientId))) {
    res.status(404).json({ message: 'Client not found' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO client_tickets (client_id, subject, status, priority)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [clientId, subject, status || 'open', priority || 'medium']
  );
  res.status(201).json(rows[0]);
};

export const deleteClientTicket = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM client_tickets WHERE id=$1 AND client_id=$2',
    [itemIdParam(req), clientIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Ticket not found' });
    return;
  }
  res.json({ message: 'Ticket deleted' });
};

// ---- Orders ----
export const getClientOrders = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'SELECT * FROM client_orders WHERE client_id = $1 ORDER BY id DESC',
    [clientIdParam(req)]
  );
  res.json(rows);
};

export const createClientOrder = async (req: Request, res: Response): Promise<void> => {
  const clientId = clientIdParam(req);
  const orderNo = String(req.body?.order_no || '').trim();
  const { total, status } = req.body;
  if (!orderNo) {
    res.status(400).json({ message: 'Order number is required' });
    return;
  }
  if (!(await ensureClient(clientId))) {
    res.status(404).json({ message: 'Client not found' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO client_orders (client_id, order_no, total, status)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [clientId, orderNo, Number(total) || 0, status || 'pending']
  );
  res.status(201).json(rows[0]);
};

export const deleteClientOrder = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM client_orders WHERE id=$1 AND client_id=$2',
    [itemIdParam(req), clientIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Order not found' });
    return;
  }
  res.json({ message: 'Order deleted' });
};

// Profile chart summaries
export const getClientChartSummary = async (req: Request, res: Response): Promise<void> => {
  const clientId = clientIdParam(req);
  const { rows: projects } = await query(
    `SELECT status, COUNT(*)::int AS count FROM client_projects
     WHERE client_id = $1 GROUP BY status`,
    [clientId]
  );
  const { rows: invoices } = await query(
    `SELECT status, COUNT(*)::int AS count FROM client_invoices
     WHERE client_id = $1 GROUP BY status`,
    [clientId]
  );
  res.json({ projects, invoices });
};
