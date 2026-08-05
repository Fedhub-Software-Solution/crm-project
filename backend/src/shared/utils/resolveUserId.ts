import { query } from '../config/db';

/** Returns the user id only if it exists in `users`; otherwise null (avoids FK errors from stale JWTs). */
export async function resolveExistingUserId(
  userId: number | string | null | undefined
): Promise<number | null> {
  if (userId === null || userId === undefined || userId === '') return null;
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const { rows } = await query('SELECT id FROM users WHERE id = $1', [id]);
  return rows.length ? id : null;
}
