import { query } from '../../shared/config/db';
import type { Request, Response } from 'express';

export const getNotes = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT * FROM sticky_notes WHERE user_id = $1 ORDER BY updated_at DESC, id DESC`,
    [req.user!.id]
  );
  res.json(rows);
};

export const getNote = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT * FROM sticky_notes WHERE id = $1 AND user_id = $2`,
    [req.params.id, req.user!.id]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Note not found' });
    return;
  }
  res.json(rows[0]);
};

export const createNote = async (req: Request, res: Response): Promise<void> => {
  const note = (req.body?.note || '').trim();
  const color = req.body?.color || '#3b82f6';
  if (!note) {
    res.status(400).json({ message: 'Note content is required' });
    return;
  }

  const { rows } = await query(
    `INSERT INTO sticky_notes (user_id, note, color) VALUES ($1, $2, $3) RETURNING *`,
    [req.user!.id, note, color]
  );
  res.status(201).json(rows[0]);
};

export const updateNote = async (req: Request, res: Response): Promise<void> => {
  const note = (req.body?.note || '').trim();
  const color = req.body?.color || '#3b82f6';
  if (!note) {
    res.status(400).json({ message: 'Note content is required' });
    return;
  }

  const { rows } = await query(
    `UPDATE sticky_notes SET note = $1, color = $2
     WHERE id = $3 AND user_id = $4 RETURNING *`,
    [note, color, req.params.id, req.user!.id]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Note not found' });
    return;
  }
  res.json(rows[0]);
};

export const deleteNote = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    `DELETE FROM sticky_notes WHERE id = $1 AND user_id = $2`,
    [req.params.id, req.user!.id]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Note not found' });
    return;
  }
  res.json({ message: 'Note deleted' });
};
