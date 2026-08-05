import { query } from '../config/db';

export type NotifyInput = {
  userId: number | string | string[] | null | undefined;
  actorId?: number | string | null;
  type: string;
  title: string;
  message?: string;
  link?: string | null;
  entityType?: string | null;
  entityId?: number | string | string[] | null;
};

const toInt = (value: number | string | string[] | null | undefined): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const raw = Array.isArray(value) ? value[0] : value;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};

/** Create a single in-app notification. Skips self-notifications and invalid recipients. */
export async function createNotification(input: NotifyInput): Promise<void> {
  const userId = toInt(input.userId);
  if (!userId) return;

  const actorId = toInt(input.actorId);
  if (actorId && actorId === userId) return;

  const entityId = toInt(input.entityId);

  try {
    await query(
      `INSERT INTO notifications
         (user_id, actor_id, type, title, message, link, entity_type, entity_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        userId,
        actorId,
        input.type,
        input.title,
        input.message || '',
        input.link || null,
        input.entityType || null,
        entityId,
      ]
    );
  } catch (err) {
    console.error('Failed to create notification:', (err as Error).message);
  }
}

/** Notify multiple recipients (deduped). */
export async function notifyUsers(
  userIds: Array<number | string | null | undefined>,
  input: Omit<NotifyInput, 'userId'>
): Promise<void> {
  const seen = new Set<number>();
  for (const raw of userIds) {
    const id = toInt(raw);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    await createNotification({ ...input, userId: id });
  }
}
