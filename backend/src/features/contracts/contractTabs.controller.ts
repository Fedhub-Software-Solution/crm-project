import type { Request, Response } from 'express';
import { query } from '../../shared/config/db';
import { createNotification } from '../../shared/notifications/notify';

const contractIdParam = (req: Request) => String(req.params.id);
const USER_SELECT = `u.name AS user_name, u.avatar_url AS user_avatar, u.designation AS user_designation`;

async function ensureContract(contractId: string): Promise<boolean> {
  const { rows } = await query('SELECT id FROM contracts WHERE id = $1', [contractId]);
  return rows.length > 0;
}

// ---- Discussions ----
export const getContractDiscussions = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT d.*, ${USER_SELECT}
     FROM contract_discussions d
     LEFT JOIN users u ON u.id = d.user_id
     WHERE d.contract_id = $1
     ORDER BY d.created_at DESC, d.id DESC`,
    [contractIdParam(req)]
  );
  res.json(rows);
};

export const createContractDiscussion = async (req: Request, res: Response): Promise<void> => {
  const message = String(req.body?.message || '').trim();
  if (!message) {
    res.status(400).json({ message: 'Message is required' });
    return;
  }
  if (!(await ensureContract(contractIdParam(req)))) {
    res.status(404).json({ message: 'Contract not found' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO contract_discussions (contract_id, user_id, message)
     VALUES ($1, $2, $3) RETURNING *`,
    [contractIdParam(req), req.user?.id ?? null, message]
  );
  const { rows: full } = await query(
    `SELECT d.*, ${USER_SELECT}
     FROM contract_discussions d
     LEFT JOIN users u ON u.id = d.user_id
     WHERE d.id = $1`,
    [rows[0].id]
  );
  const { rows: contractRows } = await query(
    'SELECT id, contract_no, created_by FROM contracts WHERE id = $1',
    [contractIdParam(req)]
  );
  await createNotification({
    userId: contractRows[0]?.created_by,
    actorId: req.user?.id,
    type: 'contract_discussion',
    title: 'New contract discussion',
    message: `New comment on contract ${contractRows[0]?.contract_no || ''}: ${message.slice(0, 120)}`,
    link: `/work/contracts/${contractIdParam(req)}`,
    entityType: 'contract',
    entityId: contractIdParam(req),
  });
  res.status(201).json(full[0]);
};

export const updateContractDiscussion = async (req: Request, res: Response): Promise<void> => {
  const message = String(req.body?.message || '').trim();
  if (!message) {
    res.status(400).json({ message: 'Message is required' });
    return;
  }
  const { rows } = await query(
    `UPDATE contract_discussions SET message = $1
     WHERE id = $2 AND contract_id = $3 RETURNING *`,
    [message, String(req.params.discussionId), contractIdParam(req)]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Comment not found' });
    return;
  }
  const { rows: full } = await query(
    `SELECT d.*, ${USER_SELECT}
     FROM contract_discussions d
     LEFT JOIN users u ON u.id = d.user_id
     WHERE d.id = $1`,
    [rows[0].id]
  );
  res.json(full[0]);
};

export const deleteContractDiscussion = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM contract_discussions WHERE id = $1 AND contract_id = $2',
    [String(req.params.discussionId), contractIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Comment not found' });
    return;
  }
  res.json({ message: 'Comment deleted' });
};

// ---- Files ----
export const getContractFiles = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT f.*, ${USER_SELECT}
     FROM contract_files f
     LEFT JOIN users u ON u.id = f.user_id
     WHERE f.contract_id = $1
     ORDER BY f.created_at DESC, f.id DESC`,
    [contractIdParam(req)]
  );
  res.json(rows);
};

export const createContractFile = async (req: Request, res: Response): Promise<void> => {
  const fileName = String(req.body?.file_name || '').trim();
  const fileUrl = String(req.body?.file_url || '').trim();
  const mimeType = req.body?.mime_type ? String(req.body.mime_type) : null;
  const fileSize = req.body?.file_size != null ? Number(req.body.file_size) : null;

  if (!fileName || !fileUrl) {
    res.status(400).json({ message: 'File name and file data are required' });
    return;
  }
  if (fileUrl.length > 8_000_000) {
    res.status(400).json({ message: 'File is too large (max ~5MB)' });
    return;
  }
  if (!(await ensureContract(contractIdParam(req)))) {
    res.status(404).json({ message: 'Contract not found' });
    return;
  }

  const { rows } = await query(
    `INSERT INTO contract_files (contract_id, user_id, file_name, file_url, file_size, mime_type)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [contractIdParam(req), req.user?.id ?? null, fileName, fileUrl, fileSize, mimeType]
  );
  res.status(201).json(rows[0]);
};

export const deleteContractFile = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM contract_files WHERE id = $1 AND contract_id = $2',
    [String(req.params.fileId), contractIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'File not found' });
    return;
  }
  res.json({ message: 'File deleted' });
};

// ---- Renewals ----
export const getContractRenewals = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT r.*, ${USER_SELECT}
     FROM contract_renewals r
     LEFT JOIN users u ON u.id = r.user_id
     WHERE r.contract_id = $1
     ORDER BY r.renew_date DESC, r.id DESC`,
    [contractIdParam(req)]
  );
  res.json(rows);
};

export const createContractRenewal = async (req: Request, res: Response): Promise<void> => {
  const { start_date, end_date, amount, currency } = req.body;
  if (!start_date) {
    res.status(400).json({ message: 'Start date is required' });
    return;
  }
  if (amount == null || amount === '') {
    res.status(400).json({ message: 'Contract value is required' });
    return;
  }
  const contractId = contractIdParam(req);
  if (!(await ensureContract(contractId))) {
    res.status(404).json({ message: 'Contract not found' });
    return;
  }

  const { rows: contracts } = await query('SELECT currency FROM contracts WHERE id = $1', [contractId]);
  const resolvedCurrency = currency || contracts[0]?.currency || 'USD';
  const resolvedAmount = Number(amount) || 0;

  const { rows } = await query(
    `INSERT INTO contract_renewals
      (contract_id, user_id, start_date, end_date, amount, currency, renew_date)
     VALUES ($1, $2, $3, $4, $5, $6, CURRENT_DATE) RETURNING *`,
    [contractId, req.user?.id ?? null, start_date, end_date || null, resolvedAmount, resolvedCurrency]
  );

  await query(
    `UPDATE contracts SET start_date = $1, end_date = $2, amount = $3, currency = $4, without_due_date = $5
     WHERE id = $6`,
    [start_date, end_date || null, resolvedAmount, resolvedCurrency, !end_date, contractId]
  );

  const { rows: full } = await query(
    `SELECT r.*, ${USER_SELECT}
     FROM contract_renewals r
     LEFT JOIN users u ON u.id = r.user_id
     WHERE r.id = $1`,
    [rows[0].id]
  );
  res.status(201).json(full[0]);
};

export const deleteContractRenewal = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM contract_renewals WHERE id = $1 AND contract_id = $2',
    [String(req.params.renewalId), contractIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Renewal record not found' });
    return;
  }
  res.json({ message: 'Renewal record deleted' });
};
