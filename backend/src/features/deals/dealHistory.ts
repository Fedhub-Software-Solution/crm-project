import { query } from '../../shared/config/db';

export async function logDealHistory(
  dealId: number | string,
  userId: number | null | undefined,
  action: string,
  details?: string | null
): Promise<void> {
  await query(
    `INSERT INTO deal_history (deal_id, user_id, action, details) VALUES ($1, $2, $3, $4)`,
    [dealId, userId ?? null, action, details ?? null]
  );
}

export async function ensureDeal(dealId: string): Promise<boolean> {
  const { rows } = await query('SELECT id FROM deals WHERE id = $1', [dealId]);
  return rows.length > 0;
}
