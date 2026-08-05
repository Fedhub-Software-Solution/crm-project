import { query } from '../../shared/config/db';
import { createNotification, notifyUsers } from '../../shared/notifications/notify';
import type { Request, Response } from 'express';

const SELECT = `
  SELECT l.*,
         ls.name AS lead_source_name,
         ab.name AS added_by_name,
         ab.designation AS added_by_designation,
         ab.avatar_url AS added_by_avatar,
         lo.name AS lead_owner_name,
         lo.designation AS lead_owner_designation,
         lo.avatar_url AS lead_owner_avatar
  FROM lead_contacts l
  LEFT JOIN lead_sources ls ON ls.id = l.lead_source_id
  LEFT JOIN users ab ON ab.id = l.added_by
  LEFT JOIN users lo ON lo.id = l.lead_owner_id
`;

const leadFields = (body: Record<string, unknown>) => [
  body.salutation ?? null,
  body.name,
  body.email ?? null,
  body.lead_source_id || null,
  body.added_by || null,
  body.lead_owner_id || null,
  body.company_name ?? null,
  body.website ?? null,
  body.mobile ?? null,
  body.office_phone ?? null,
  body.country ?? null,
  body.state ?? null,
  body.city ?? null,
  body.postal_code ?? null,
  body.address ?? null,
  Boolean(body.auto_convert_to_client),
];

export const getLeads = async (req: Request, res: Response): Promise<void> => {
  const { search, from, to, lead_source_id } = req.query;
  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    params.push(`%${String(search)}%`);
    where.push(`(
      l.name ILIKE $${params.length}
      OR l.email ILIKE $${params.length}
      OR l.company_name ILIKE $${params.length}
      OR l.mobile ILIKE $${params.length}
      OR lo.name ILIKE $${params.length}
      OR ab.name ILIKE $${params.length}
      OR ls.name ILIKE $${params.length}
    )`);
  }
  if (from) {
    params.push(String(from));
    where.push(`l.created_at >= $${params.length}::timestamptz`);
  }
  if (to) {
    params.push(String(to));
    where.push(`l.created_at < $${params.length}::timestamptz`);
  }
  if (lead_source_id && String(lead_source_id) !== 'all') {
    params.push(Number(lead_source_id));
    where.push(`l.lead_source_id = $${params.length}`);
  }

  const sql = `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY l.id DESC`;
  const { rows } = await query(sql, params);
  res.json(rows);
};

export const getLead = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(`${SELECT} WHERE l.id = $1`, [req.params.id]);
  if (!rows.length) {
    res.status(404).json({ message: 'Lead not found' });
    return;
  }
  res.json(rows[0]);
};

export const createLead = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }

  const { rows } = await query(
    `INSERT INTO lead_contacts (
       salutation, name, email, lead_source_id, added_by, lead_owner_id,
       company_name, website, mobile, office_phone, country, state, city, postal_code, address,
       auto_convert_to_client
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
    leadFields(req.body)
  );
  const lead = rows[0];
  await createNotification({
    userId: lead.lead_owner_id,
    actorId: req.user?.id,
    type: 'lead_assigned',
    title: 'Lead assigned to you',
    message: `${lead.name} was assigned as a new lead.`,
    link: `/leads/${lead.id}`,
    entityType: 'lead',
    entityId: lead.id,
  });
  res.status(201).json(lead);
};

export const updateLead = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }

  const values = leadFields({ ...req.body, name });
  const { rows } = await query(
    `UPDATE lead_contacts SET
       salutation=$1, name=$2, email=$3, lead_source_id=$4, added_by=$5, lead_owner_id=$6,
       company_name=$7, website=$8, mobile=$9, office_phone=$10, country=$11, state=$12,
       city=$13, postal_code=$14, address=$15, auto_convert_to_client=$16
     WHERE id=$17 RETURNING *`,
    [...values, req.params.id]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Lead not found' });
    return;
  }
  const lead = rows[0];
  await createNotification({
    userId: lead.lead_owner_id,
    actorId: req.user?.id,
    type: 'lead_updated',
    title: 'Lead updated',
    message: `${lead.name} was updated.`,
    link: `/leads/${lead.id}`,
    entityType: 'lead',
    entityId: lead.id,
  });
  res.json(lead);
};

export const deleteLead = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query('DELETE FROM lead_contacts WHERE id=$1', [req.params.id]);
  if (!rowCount) {
    res.status(404).json({ message: 'Lead not found' });
    return;
  }
  res.json({ message: 'Lead deleted' });
};

export const convertLeadToClient = async (req: Request, res: Response): Promise<void> => {
  const { rows: leads } = await query('SELECT * FROM lead_contacts WHERE id = $1', [req.params.id]);
  if (!leads.length) {
    res.status(404).json({ message: 'Lead not found' });
    return;
  }

  const lead = leads[0] as Record<string, unknown>;
  const { rows } = await query(
    `INSERT INTO clients (
       salutation, name, company_name, email, mobile, website, address, status, added_by
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,'active',$8) RETURNING *`,
    [
      lead.salutation ?? null,
      lead.name,
      lead.company_name ?? null,
      lead.email ?? null,
      lead.mobile ?? null,
      lead.website ?? null,
      lead.address ?? null,
      lead.added_by ?? req.user?.id ?? null,
    ]
  );

  const client = rows[0];
  await notifyUsers([lead.lead_owner_id as number | null, lead.added_by as number | null], {
    actorId: req.user?.id,
    type: 'lead_converted',
    title: 'Lead converted to client',
    message: `${String(lead.name)} was converted to client ${client.name}.`,
    link: `/clients/${client.id}`,
    entityType: 'client',
    entityId: client.id,
  });
  res.status(201).json(client);
};

export const getLeadNotes = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT n.*, u.name AS user_name, u.avatar_url AS user_avatar, u.designation AS user_designation
     FROM lead_notes n
     LEFT JOIN users u ON u.id = n.user_id
     WHERE n.lead_contact_id = $1
     ORDER BY n.created_at DESC, n.id DESC`,
    [req.params.id]
  );
  res.json(rows);
};

export const getLeadNote = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT n.*, u.name AS user_name, u.avatar_url AS user_avatar, u.designation AS user_designation
     FROM lead_notes n
     LEFT JOIN users u ON u.id = n.user_id
     WHERE n.id = $1 AND n.lead_contact_id = $2`,
    [req.params.noteId, req.params.id]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Note not found' });
    return;
  }
  res.json(rows[0]);
};

export const createLeadNote = async (req: Request, res: Response): Promise<void> => {
  const title = String(req.body?.title || '').trim();
  const details = String(req.body?.details ?? '');
  const noteType = String(req.body?.note_type || 'public').toLowerCase() === 'private' ? 'private' : 'public';

  if (!title) {
    res.status(400).json({ message: 'Note title is required' });
    return;
  }

  const { rows: leads } = await query(
    'SELECT id, name, lead_owner_id FROM lead_contacts WHERE id = $1',
    [req.params.id]
  );
  if (!leads.length) {
    res.status(404).json({ message: 'Lead not found' });
    return;
  }

  const { rows } = await query(
    `INSERT INTO lead_notes (lead_contact_id, user_id, title, note_type, details)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [req.params.id, req.user?.id ?? null, title, noteType, details]
  );
  if (noteType === 'public') {
    await createNotification({
      userId: leads[0].lead_owner_id,
      actorId: req.user?.id,
      type: 'lead_note',
      title: 'New note on lead',
      message: `Note "${title}" added on lead ${leads[0].name}.`,
      link: `/leads/${req.params.id}`,
      entityType: 'lead',
      entityId: req.params.id,
    });
  }
  res.status(201).json(rows[0]);
};

export const updateLeadNote = async (req: Request, res: Response): Promise<void> => {
  const title = String(req.body?.title || '').trim();
  const details = String(req.body?.details ?? '');
  const noteType = String(req.body?.note_type || 'public').toLowerCase() === 'private' ? 'private' : 'public';

  if (!title) {
    res.status(400).json({ message: 'Note title is required' });
    return;
  }

  const { rows } = await query(
    `UPDATE lead_notes SET title = $1, note_type = $2, details = $3
     WHERE id = $4 AND lead_contact_id = $5
     RETURNING *`,
    [title, noteType, details, req.params.noteId, req.params.id]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Note not found' });
    return;
  }
  res.json(rows[0]);
};

export const deleteLeadNote = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query(
    'DELETE FROM lead_notes WHERE id = $1 AND lead_contact_id = $2',
    [req.params.noteId, req.params.id]
  );
  if (!rowCount) {
    res.status(404).json({ message: 'Note not found' });
    return;
  }
  res.json({ message: 'Note deleted' });
};
