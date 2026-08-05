import { query } from '../../shared/config/db';
import type { Request, Response } from 'express';

export const listNotifications = async (req: Request, res: Response): Promise<void> => {
  const unreadOnly = String(req.query.unread || '') === '1' || String(req.query.unread) === 'true';
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const offset = Math.max(Number(req.query.offset) || 0, 0);

  const params: unknown[] = [req.user!.id];
  let where = 'n.user_id = $1';
  if (unreadOnly) {
    where += ' AND n.is_read = false';
  }

  params.push(limit, offset);
  const { rows } = await query(
    `SELECT
       n.*,
       a.name AS actor_name,
       a.avatar_url AS actor_avatar
     FROM notifications n
     LEFT JOIN users a ON a.id = n.actor_id
     WHERE ${where}
     ORDER BY n.created_at DESC, n.id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  res.json(rows);
};

export const getUnreadCount = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS count
     FROM notifications
     WHERE user_id = $1 AND is_read = false`,
    [req.user!.id]
  );
  res.json({ count: rows[0]?.count ?? 0 });
};

export const markNotificationRead = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `UPDATE notifications
     SET is_read = true, read_at = COALESCE(read_at, now())
     WHERE id = $1 AND user_id = $2
     RETURNING *`,
    [req.params.id, req.user!.id]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Notification not found' });
    return;
  }
  res.json(rows[0]);
};

export const markAllNotificationsRead = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    `UPDATE notifications
     SET is_read = true, read_at = COALESCE(read_at, now())
     WHERE user_id = $1 AND is_read = false`,
    [req.user!.id]
  );
  res.json({ updated: rowCount ?? 0 });
};

export const deleteNotification = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    `DELETE FROM notifications WHERE id = $1 AND user_id = $2`,
    [req.params.id, req.user!.id]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Notification not found' });
    return;
  }
  res.json({ message: 'Notification deleted' });
};
