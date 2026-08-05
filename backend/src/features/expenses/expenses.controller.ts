import type { Request, Response } from 'express';
import { query } from '../../shared/config/db';
import { createNotification } from '../../shared/notifications/notify';
import { resolveExistingUserId } from '../../shared/utils/resolveUserId';
import { getAuthRole } from '../../shared/middleware/roles';

const SELECT = `
  SELECT e.*,
    emp.name AS employee_name, emp.designation AS employee_designation,
    emp.avatar_url AS employee_avatar,
    cp.name AS project_name, cp.code AS project_code,
    cat.name AS category_name,
    ab.name AS approved_by_name,
    cb.name AS created_by_name
  FROM expenses e
  LEFT JOIN users emp ON emp.id = e.employee_id
  LEFT JOIN client_projects cp ON cp.id = e.project_id
  LEFT JOIN expense_categories cat ON cat.id = e.category_id
  LEFT JOIN users ab ON ab.id = e.approved_by
  LEFT JOIN users cb ON cb.id = e.created_by
`;

function parseOptionalId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeStatus(value: unknown, fallback = 'Pending') {
  const s = String(value || fallback).trim();
  const lower = s.toLowerCase();
  if (lower === 'approved') return 'Approved';
  if (lower === 'rejected') return 'Rejected';
  if (lower === 'pending') return 'Pending';
  return s || fallback;
}

function pickBody(body: Record<string, unknown>) {
  return {
    item_name: String(body.item_name || '').trim(),
    currency: String(body.currency || 'USD'),
    exchange_rate: Math.max(0, num(body.exchange_rate, 1)) || 1,
    price: Math.max(0, num(body.price)),
    purchase_date: body.purchase_date
      ? String(body.purchase_date).slice(0, 10)
      : new Date().toISOString().slice(0, 10),
    employee_id: parseOptionalId(body.employee_id),
    project_id: parseOptionalId(body.project_id),
    category_id: parseOptionalId(body.category_id),
    purchased_from: body.purchased_from != null ? String(body.purchased_from).trim() || null : null,
    bank_account: body.bank_account != null ? String(body.bank_account).trim() || null : null,
    description: body.description != null ? String(body.description) : null,
    bill_name: body.bill_name != null ? String(body.bill_name) : null,
    bill_url: body.bill_url != null ? String(body.bill_url) : null,
    status: normalizeStatus(body.status, 'Pending'),
  };
}

async function getFullExpense(id: string | number) {
  const { rows } = await query(`${SELECT} WHERE e.id = $1`, [id]);
  return rows[0] || null;
}

export const getExpenseCategories = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query('SELECT * FROM expense_categories ORDER BY name');
  res.json(rows);
};

export const createExpenseCategory = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Category name is required' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO expense_categories (name) VALUES ($1)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING *`,
    [name]
  );
  res.status(201).json(rows[0]);
};

export const getExpenses = async (req: Request, res: Response): Promise<void> => {
  const { search, from, to, status } = req.query;
  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    params.push(`%${String(search)}%`);
    where.push(
      `(e.item_name ILIKE $${params.length} OR e.purchased_from ILIKE $${params.length} OR emp.name ILIKE $${params.length} OR cp.name ILIKE $${params.length} OR cat.name ILIKE $${params.length})`
    );
  }
  if (from) {
    params.push(String(from));
    where.push(`e.purchase_date >= $${params.length}::timestamptz::date`);
  }
  if (to) {
    params.push(String(to));
    where.push(`e.purchase_date < $${params.length}::timestamptz::date`);
  }
  if (status && status !== 'all') {
    params.push(normalizeStatus(status));
    where.push(`e.status = $${params.length}`);
  }
  if (getAuthRole(req.user) === 'employee' && req.user?.id) {
    params.push(req.user.id);
    where.push(`(e.employee_id = $${params.length} OR e.created_by = $${params.length})`);
  }

  const sql = `${SELECT}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY e.id DESC`;
  const { rows } = await query(sql, params);
  res.json(rows);
};

export const getExpense = async (req: Request, res: Response): Promise<void> => {
  const expense = await getFullExpense(String(req.params.id));
  if (!expense) {
    res.status(404).json({ message: 'Expense not found' });
    return;
  }
  if (getAuthRole(req.user) === 'employee' && req.user?.id) {
    const uid = req.user.id;
    const empId = expense.employee_id != null ? Number(expense.employee_id) : null;
    const created = expense.created_by != null ? Number(expense.created_by) : null;
    if (empId !== uid && created !== uid) {
      res.status(403).json({ message: 'You do not have permission to view this expense.' });
      return;
    }
  }
  res.json(expense);
};

export const createExpense = async (req: Request, res: Response): Promise<void> => {
  const data = pickBody(req.body || {});
  if (!data.item_name) {
    res.status(400).json({ message: 'Item name is required' });
    return;
  }
  if (data.price <= 0) {
    res.status(400).json({ message: 'Price is required' });
    return;
  }
  if (!data.purchase_date) {
    res.status(400).json({ message: 'Purchase date is required' });
    return;
  }

  const actorId = await resolveExistingUserId(req.user?.id);
  const approvedBy = data.status === 'Approved' ? actorId : null;

  const { rows } = await query(
    `INSERT INTO expenses (
      item_name, currency, exchange_rate, price, purchase_date, employee_id, project_id,
      category_id, purchased_from, bank_account, description, bill_name, bill_url,
      status, approved_by, created_by
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
    RETURNING id`,
    [
      data.item_name,
      data.currency,
      data.exchange_rate,
      data.price,
      data.purchase_date,
      data.employee_id,
      data.project_id,
      data.category_id,
      data.purchased_from,
      data.bank_account,
      data.description,
      data.bill_name,
      data.bill_url,
      data.status,
      approvedBy,
      actorId,
    ]
  );
  res.status(201).json(await getFullExpense(rows[0].id));
};

export const updateExpense = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullExpense(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Expense not found' });
    return;
  }

  const data = pickBody(req.body || {});
  if (!data.item_name) {
    res.status(400).json({ message: 'Item name is required' });
    return;
  }
  if (data.price <= 0) {
    res.status(400).json({ message: 'Price is required' });
    return;
  }

  const status = data.status || existing.status;
  const approvedBy =
    status === 'Approved'
      ? (existing.approved_by || req.user?.id || null)
      : null;

  await query(
    `UPDATE expenses SET
      item_name=$1, currency=$2, exchange_rate=$3, price=$4, purchase_date=$5,
      employee_id=$6, project_id=$7, category_id=$8, purchased_from=$9, bank_account=$10,
      description=$11, bill_name=$12, bill_url=$13, status=$14, approved_by=$15
     WHERE id=$16`,
    [
      data.item_name,
      data.currency,
      data.exchange_rate,
      data.price,
      data.purchase_date,
      data.employee_id,
      data.project_id,
      data.category_id,
      data.purchased_from,
      data.bank_account,
      data.description,
      data.bill_name,
      data.bill_url,
      status,
      approvedBy,
      req.params.id,
    ]
  );
  res.json(await getFullExpense(String(req.params.id)));
};

export const updateExpenseStatus = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullExpense(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Expense not found' });
    return;
  }
  const status = normalizeStatus(req.body?.status, existing.status);
  const approvedBy = status === 'Approved' ? (req.user?.id ?? existing.approved_by ?? null) : null;
  await query(
    `UPDATE expenses SET status = $1, approved_by = $2 WHERE id = $3`,
    [status, approvedBy, req.params.id]
  );
  const expense = await getFullExpense(String(req.params.id));
  await createNotification({
    userId: expense?.employee_id as number | null | undefined,
    actorId: req.user?.id,
    type: 'expense_status',
    title: `Expense ${status.toLowerCase()}`,
    message: `Your expense "${expense?.item_name || expense?.name || '#' + req.params.id}" was marked ${status}.`,
    link: `/finance/expenses/${req.params.id}`,
    entityType: 'expense',
    entityId: req.params.id,
  });
  res.json(expense);
};

export const deleteExpense = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query('DELETE FROM expenses WHERE id = $1', [req.params.id]);
  if (!rowCount) {
    res.status(404).json({ message: 'Expense not found' });
    return;
  }
  res.json({ message: 'Expense deleted' });
};
