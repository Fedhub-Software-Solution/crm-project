import { query } from '../../shared/config/db';

async function resolveHistoryUserId(userId: number | null | undefined): Promise<number | null> {
  if (userId === null || userId === undefined) return null;
  const id = Number(userId);
  if (!Number.isFinite(id) || id <= 0) return null;
  const { rows } = await query('SELECT id FROM users WHERE id = $1', [id]);
  return rows.length ? id : null;
}

export async function logDealHistory(
  dealId: number | string,
  userId: number | null | undefined,
  action: string,
  details?: string | null
): Promise<void> {
  const safeUserId = await resolveHistoryUserId(userId);
  try {
    await query(
      `INSERT INTO deal_history (deal_id, user_id, action, details) VALUES ($1, $2, $3, $4)`,
      [dealId, safeUserId, action, details ?? null]
    );
  } catch (err) {
    // Never block deal create/update because activity log failed.
    console.error('Failed to write deal history:', (err as Error).message);
  }
}

export async function ensureDeal(dealId: string): Promise<boolean> {
  const { rows } = await query('SELECT id FROM deals WHERE id = $1', [dealId]);
  return rows.length > 0;
}
