import type { Request, Response } from 'express';
import { query } from '../../shared/config/db';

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

// ---- Projects ----
export const getClientProjects = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'SELECT * FROM client_projects WHERE client_id = $1 ORDER BY id DESC',
    [clientIdParam(req)]
  );
  res.json(rows);
};

export const createClientProject = async (req: Request, res: Response): Promise<void> => {
  const clientId = clientIdParam(req);
  const { code, name, members, start_date, deadline, status, progress } = req.body;
  if (!String(name || '').trim()) {
    res.status(400).json({ message: 'Project name is required' });
    return;
  }
  if (!(await ensureClient(clientId))) {
    res.status(404).json({ message: 'Client not found' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO client_projects
      (client_id, user_id, code, name, members, start_date, deadline, status, progress)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [
      clientId, req.user?.id ?? null, code ?? null, String(name).trim(),
      members ?? null, start_date ?? null, deadline ?? null,
      status || 'in progress', Number(progress) || 0,
    ]
  );
  res.status(201).json(rows[0]);
};

export const updateClientProject = async (req: Request, res: Response): Promise<void> => {
  const { code, name, members, start_date, deadline, status, progress } = req.body;
  if (!String(name || '').trim()) {
    res.status(400).json({ message: 'Project name is required' });
    return;
  }
  const { rows } = await query(
    `UPDATE client_projects SET
       code=$1, name=$2, members=$3, start_date=$4, deadline=$5, status=$6, progress=$7
     WHERE id=$8 AND client_id=$9 RETURNING *`,
    [
      code ?? null, String(name).trim(), members ?? null,
      start_date ?? null, deadline ?? null, status || 'in progress',
      Number(progress) || 0, itemIdParam(req), clientIdParam(req),
    ]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  res.json(rows[0]);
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
export const getClientContacts = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'SELECT * FROM client_contacts WHERE client_id = $1 ORDER BY id DESC',
    [clientIdParam(req)]
  );
  res.json(rows);
};

export const createClientContact = async (req: Request, res: Response): Promise<void> => {
  const clientId = clientIdParam(req);
  const { title, name, email, phone } = req.body;
  if (!String(name || '').trim()) {
    res.status(400).json({ message: 'Contact name is required' });
    return;
  }
  if (!(await ensureClient(clientId))) {
    res.status(404).json({ message: 'Client not found' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO client_contacts (client_id, title, name, email, phone)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [clientId, title ?? null, String(name).trim(), email ?? null, phone ?? null]
  );
  res.status(201).json(rows[0]);
};

export const updateClientContact = async (req: Request, res: Response): Promise<void> => {
  const { title, name, email, phone } = req.body;
  if (!String(name || '').trim()) {
    res.status(400).json({ message: 'Contact name is required' });
    return;
  }
  const { rows } = await query(
    `UPDATE client_contacts SET title=$1, name=$2, email=$3, phone=$4
     WHERE id=$5 AND client_id=$6 RETURNING *`,
    [title ?? null, String(name).trim(), email ?? null, phone ?? null, itemIdParam(req), clientIdParam(req)]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Contact not found' });
    return;
  }
  res.json(rows[0]);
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
  const { rows } = await query(
    `INSERT INTO client_documents (client_id, user_id, file_name, file_url, file_size, mime_type)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [
      clientId, req.user?.id ?? null, fileName, fileUrl,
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
    [clientId, req.user?.id ?? null, title, noteType, details]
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
