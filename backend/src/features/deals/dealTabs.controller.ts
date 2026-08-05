import type { Request, Response } from 'express';
import { logDealHistory, ensureDeal } from './dealHistory';
import { query } from '../../shared/config/db';
import { notifyUsers } from '../../shared/notifications/notify';

const dealIdParam = (req: Request) => String(req.params.id);
const USER_SELECT = `u.name AS user_name, u.avatar_url AS user_avatar, u.designation AS user_designation`;

// ---- Files ----
export const getDealFiles = async (req: Request, res: Response): Promise<void> => {
  const dealId = dealIdParam(req);
  const { rows } = await query(
    `SELECT f.*, ${USER_SELECT}
     FROM deal_files f
     LEFT JOIN users u ON u.id = f.user_id
     WHERE f.deal_id = $1
     ORDER BY f.created_at DESC, f.id DESC`,
    [dealIdParam(req)]
  );
  res.json(rows);
};

export const createDealFile = async (req: Request, res: Response): Promise<void> => {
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
  if (!(await ensureDeal(dealIdParam(req)))) {
    res.status(404).json({ message: 'Deal not found' });
    return;
  }

  const { rows } = await query(
    `INSERT INTO deal_files (deal_id, user_id, file_name, file_url, file_size, mime_type)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [dealIdParam(req), req.user?.id ?? null, fileName, fileUrl, fileSize, mimeType]
  );
  await logDealHistory(dealIdParam(req), req.user?.id, 'File Uploaded', fileName);
  res.status(201).json(rows[0]);
};

export const deleteDealFile = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'DELETE FROM deal_files WHERE id = $1 AND deal_id = $2 RETURNING file_name',
    [String(req.params.fileId), dealIdParam(req)]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'File not found' });
    return;
  }
  await logDealHistory(dealIdParam(req), req.user?.id, 'File Deleted', rows[0].file_name);
  res.json({ message: 'File deleted' });
};

// ---- Follow Ups ----
export const getDealFollowUps = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT f.*, ${USER_SELECT}
     FROM deal_follow_ups f
     LEFT JOIN users u ON u.id = f.user_id
     WHERE f.deal_id = $1
     ORDER BY f.next_follow_up DESC, f.id DESC`,
    [dealIdParam(req)]
  );
  res.json(rows);
};

export const getDealFollowUp = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT f.*, ${USER_SELECT}
     FROM deal_follow_ups f
     LEFT JOIN users u ON u.id = f.user_id
     WHERE f.id = $1 AND f.deal_id = $2`,
    [String(req.params.followUpId), dealIdParam(req)]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Follow up not found' });
    return;
  }
  res.json(rows[0]);
};

export const createDealFollowUp = async (req: Request, res: Response): Promise<void> => {
  const nextFollowUp = req.body?.next_follow_up;
  const remark = req.body?.remark ? String(req.body.remark) : null;
  const status = String(req.body?.status || 'pending').toLowerCase() === 'completed' ? 'completed' : 'pending';

  if (!nextFollowUp) {
    res.status(400).json({ message: 'Next follow up date is required' });
    return;
  }
  if (!(await ensureDeal(dealIdParam(req)))) {
    res.status(404).json({ message: 'Deal not found' });
    return;
  }

  const { rows } = await query(
    `INSERT INTO deal_follow_ups (deal_id, user_id, next_follow_up, remark, status)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [dealIdParam(req), req.user?.id ?? null, nextFollowUp, remark, status]
  );
  await query('UPDATE deals SET next_follow_up = $1 WHERE id = $2', [nextFollowUp, dealIdParam(req)]);
  await logDealHistory(dealIdParam(req), req.user?.id, 'Follow Up Added', `Scheduled for ${nextFollowUp}`);
  const { rows: dealRows } = await query(
    'SELECT id, name, agent_id, watcher_id FROM deals WHERE id = $1',
    [dealIdParam(req)]
  );
  const deal = dealRows[0];
  await notifyUsers([deal?.agent_id, deal?.watcher_id], {
    actorId: req.user?.id,
    type: 'deal_follow_up',
    title: 'Follow-up scheduled',
    message: `Follow-up on "${deal?.name || 'deal'}" scheduled for ${nextFollowUp}.`,
    link: `/deals/${dealIdParam(req)}`,
    entityType: 'deal',
    entityId: dealIdParam(req),
  });
  res.status(201).json(rows[0]);
};

export const updateDealFollowUp = async (req: Request, res: Response): Promise<void> => {
  const nextFollowUp = req.body?.next_follow_up;
  const remark = req.body?.remark != null ? String(req.body.remark) : null;
  const status = String(req.body?.status || 'pending').toLowerCase() === 'completed' ? 'completed' : 'pending';

  if (!nextFollowUp) {
    res.status(400).json({ message: 'Next follow up date is required' });
    return;
  }

  const { rows } = await query(
    `UPDATE deal_follow_ups SET next_follow_up = $1, remark = $2, status = $3
     WHERE id = $4 AND deal_id = $5 RETURNING *`,
    [nextFollowUp, remark, status, String(req.params.followUpId), dealIdParam(req)]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Follow up not found' });
    return;
  }
  await query('UPDATE deals SET next_follow_up = $1 WHERE id = $2', [nextFollowUp, dealIdParam(req)]);
  await logDealHistory(dealIdParam(req), req.user?.id, 'Follow Up Updated', `Scheduled for ${nextFollowUp}`);
  res.json(rows[0]);
};

export const deleteDealFollowUp = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM deal_follow_ups WHERE id = $1 AND deal_id = $2',
    [String(req.params.followUpId), dealIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Follow up not found' });
    return;
  }
  await logDealHistory(dealIdParam(req), req.user?.id, 'Follow Up Deleted');
  res.json({ message: 'Follow up deleted' });
};

// ---- Proposals ----
export const getDealProposals = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT p.*, ${USER_SELECT}
     FROM deal_proposals p
     LEFT JOIN users u ON u.id = p.user_id
     WHERE p.deal_id = $1
     ORDER BY p.created_at DESC, p.id DESC`,
    [dealIdParam(req)]
  );
  res.json(rows);
};

export const getDealProposal = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT p.*, ${USER_SELECT}
     FROM deal_proposals p
     LEFT JOIN users u ON u.id = p.user_id
     WHERE p.id = $1 AND p.deal_id = $2`,
    [String(req.params.proposalId), dealIdParam(req)]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Proposal not found' });
    return;
  }
  res.json(rows[0]);
};

export const createDealProposal = async (req: Request, res: Response): Promise<void> => {
  const title = String(req.body?.title || '').trim();
  const amount = Number(req.body?.amount) || 0;
  const validTill = req.body?.valid_till || null;
  const details = String(req.body?.details ?? '');
  const statusRaw = String(req.body?.status || 'draft').toLowerCase();
  const status = ['draft', 'sent', 'accepted', 'rejected'].includes(statusRaw) ? statusRaw : 'draft';

  if (!title) {
    res.status(400).json({ message: 'Proposal title is required' });
    return;
  }
  if (!(await ensureDeal(dealIdParam(req)))) {
    res.status(404).json({ message: 'Deal not found' });
    return;
  }

  const { rows } = await query(
    `INSERT INTO deal_proposals (deal_id, user_id, title, amount, valid_till, status, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [dealIdParam(req), req.user?.id ?? null, title, amount, validTill, status, details]
  );
  await logDealHistory(dealIdParam(req), req.user?.id, 'Proposal Added', title);
  res.status(201).json(rows[0]);
};

export const updateDealProposal = async (req: Request, res: Response): Promise<void> => {
  const title = String(req.body?.title || '').trim();
  const amount = Number(req.body?.amount) || 0;
  const validTill = req.body?.valid_till || null;
  const details = String(req.body?.details ?? '');
  const statusRaw = String(req.body?.status || 'draft').toLowerCase();
  const status = ['draft', 'sent', 'accepted', 'rejected'].includes(statusRaw) ? statusRaw : 'draft';

  if (!title) {
    res.status(400).json({ message: 'Proposal title is required' });
    return;
  }

  const { rows } = await query(
    `UPDATE deal_proposals SET title = $1, amount = $2, valid_till = $3, status = $4, details = $5
     WHERE id = $6 AND deal_id = $7 RETURNING *`,
    [title, amount, validTill, status, details, String(req.params.proposalId), dealIdParam(req)]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Proposal not found' });
    return;
  }
  await logDealHistory(dealIdParam(req), req.user?.id, 'Proposal Updated', title);
  res.json(rows[0]);
};

export const deleteDealProposal = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM deal_proposals WHERE id = $1 AND deal_id = $2',
    [String(req.params.proposalId), dealIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Proposal not found' });
    return;
  }
  await logDealHistory(dealIdParam(req), req.user?.id, 'Proposal Deleted');
  res.json({ message: 'Proposal deleted' });
};

// ---- Notes ----
export const getDealNotes = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT n.*, ${USER_SELECT}
     FROM deal_notes n
     LEFT JOIN users u ON u.id = n.user_id
     WHERE n.deal_id = $1
     ORDER BY n.created_at DESC, n.id DESC`,
    [dealIdParam(req)]
  );
  res.json(rows);
};

export const getDealNote = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT n.*, ${USER_SELECT}
     FROM deal_notes n
     LEFT JOIN users u ON u.id = n.user_id
     WHERE n.id = $1 AND n.deal_id = $2`,
    [String(req.params.noteId), dealIdParam(req)]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Note not found' });
    return;
  }
  res.json(rows[0]);
};

export const createDealNote = async (req: Request, res: Response): Promise<void> => {
  const title = String(req.body?.title || '').trim();
  const details = String(req.body?.details ?? '');
  const noteType = String(req.body?.note_type || 'public').toLowerCase() === 'private' ? 'private' : 'public';

  if (!title) {
    res.status(400).json({ message: 'Note title is required' });
    return;
  }
  if (!(await ensureDeal(dealIdParam(req)))) {
    res.status(404).json({ message: 'Deal not found' });
    return;
  }

  const { rows } = await query(
    `INSERT INTO deal_notes (deal_id, user_id, title, note_type, details)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [dealIdParam(req), req.user?.id ?? null, title, noteType, details]
  );
  await logDealHistory(dealIdParam(req), req.user?.id, 'Note Added', title);
  if (noteType === 'public') {
    const { rows: dealRows } = await query(
      'SELECT id, name, agent_id, watcher_id FROM deals WHERE id = $1',
      [dealIdParam(req)]
    );
    const deal = dealRows[0];
    await notifyUsers([deal?.agent_id, deal?.watcher_id], {
      actorId: req.user?.id,
      type: 'deal_note',
      title: 'New note on deal',
      message: `Note "${title}" added on "${deal?.name || 'deal'}".`,
      link: `/deals/${dealIdParam(req)}`,
      entityType: 'deal',
      entityId: dealIdParam(req),
    });
  }
  res.status(201).json(rows[0]);
};

export const updateDealNote = async (req: Request, res: Response): Promise<void> => {
  const title = String(req.body?.title || '').trim();
  const details = String(req.body?.details ?? '');
  const noteType = String(req.body?.note_type || 'public').toLowerCase() === 'private' ? 'private' : 'public';

  if (!title) {
    res.status(400).json({ message: 'Note title is required' });
    return;
  }

  const { rows } = await query(
    `UPDATE deal_notes SET title = $1, note_type = $2, details = $3
     WHERE id = $4 AND deal_id = $5 RETURNING *`,
    [title, noteType, details, String(req.params.noteId), dealIdParam(req)]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Note not found' });
    return;
  }
  await logDealHistory(dealIdParam(req), req.user?.id, 'Note Updated', title);
  res.json(rows[0]);
};

export const deleteDealNote = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM deal_notes WHERE id = $1 AND deal_id = $2',
    [String(req.params.noteId), dealIdParam(req)]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Note not found' });
    return;
  }
  await logDealHistory(dealIdParam(req), req.user?.id, 'Note Deleted');
  res.json({ message: 'Note deleted' });
};

// ---- History ----
export const getDealHistory = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT h.*, ${USER_SELECT}
     FROM deal_history h
     LEFT JOIN users u ON u.id = h.user_id
     WHERE h.deal_id = $1
     ORDER BY h.created_at DESC, h.id DESC`,
    [dealIdParam(req)]
  );
  res.json(rows);
};
