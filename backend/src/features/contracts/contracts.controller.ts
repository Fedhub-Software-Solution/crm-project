import { query } from '../../shared/config/db';
import { createNotification } from '../../shared/notifications/notify';
import type { Request, Response } from 'express';

const SELECT = `
  SELECT c.*,
         cl.name         AS client_name,
         cl.company_name AS client_company,
         cl.avatar_url   AS client_avatar,
         cp.name         AS linked_project_name,
         u.name          AS created_by_name
  FROM contracts c
  LEFT JOIN clients cl ON cl.id = c.client_id
  LEFT JOIN client_projects cp ON cp.id = c.project_id
  LEFT JOIN users u    ON u.id = c.created_by
`;

async function nextContractNo(): Promise<string> {
  const { rows } = await query(
    `SELECT COALESCE(MAX(CAST(NULLIF(regexp_replace(contract_no, '\\D', '', 'g'), '') AS INTEGER)), 0) + 1 AS n
     FROM contracts`
  );
  const n = Number(rows[0]?.n || 1);
  return `CONT#${String(n).padStart(3, '0')}`;
}

function normalizeContractNo(value?: string): string {
  const raw = String(value || '').trim().toUpperCase();
  if (!raw) return '';
  if (raw.startsWith('CONT#')) return raw;
  const digits = raw.replace(/\D/g, '');
  return digits ? `CONT#${digits.padStart(3, '0')}` : '';
}

function parseOptionalId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

async function assertClientExists(clientId: number): Promise<boolean> {
  const { rows } = await query('SELECT id FROM clients WHERE id = $1', [clientId]);
  return rows.length > 0;
}

async function assertProjectForClient(projectId: number, clientId: number): Promise<boolean> {
  const { rows } = await query(
    'SELECT id FROM client_projects WHERE id = $1 AND client_id = $2',
    [projectId, clientId]
  );
  return rows.length > 0;
}

function handleDbError(err: unknown, res: Response): boolean {
  const pg = err as { code?: string; constraint?: string };
  if (pg.code !== '23503') return false;

  if (pg.constraint === 'contracts_client_id_fkey') {
    res.status(400).json({ message: 'Selected client does not exist. Please choose a valid client.' });
    return true;
  }
  if (pg.constraint === 'contracts_project_id_fkey') {
    res.status(400).json({ message: 'Selected project does not exist for this client.' });
    return true;
  }
  if (pg.constraint === 'contracts_created_by_fkey') {
    res.status(400).json({ message: 'Your user account could not be linked to this contract.' });
    return true;
  }
  res.status(400).json({ message: 'A related record was not found. Please review your selections.' });
  return true;
}

function pickContractFields(body: Record<string, unknown>) {
  return {
    contract_no: body.contract_no as string | undefined,
    subject: body.subject as string | undefined,
    client_id: body.client_id as number | string | null | undefined,
    project_id: body.project_id as number | string | null | undefined,
    project_name: body.project_name as string | undefined,
    amount: body.amount as number | string | undefined,
    currency: body.currency as string | undefined,
    contract_type: body.contract_type as string | undefined,
    start_date: body.start_date as string | undefined,
    end_date: body.end_date as string | undefined,
    without_due_date: Boolean(body.without_due_date),
    content: body.content as string | undefined,
    client_mobile: body.client_mobile as string | undefined,
    client_office_phone: body.client_office_phone as string | undefined,
    client_city: body.client_city as string | undefined,
    client_state: body.client_state as string | undefined,
    client_country: body.client_country as string | undefined,
    client_postal_code: body.client_postal_code as string | undefined,
    client_alternate_address: body.client_alternate_address as string | undefined,
    notes: body.notes as string | undefined,
  };
}

export const getNextContractNumber = async (_req: Request, res: Response): Promise<void> => {
  const full = await nextContractNo();
  const suffix = full.replace(/^CONT#/, '');
  res.json({ prefix: 'CONT#', suffix, full });
};

export const getContracts = async (req: Request, res: Response): Promise<void> => {
  const { search, from, to, client_id, contract_type } = req.query;
  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    params.push(`%${search}%`);
    where.push(
      `(c.subject ILIKE $${params.length} OR c.contract_no ILIKE $${params.length} OR cl.name ILIKE $${params.length} OR c.project_name ILIKE $${params.length})`
    );
  }
  if (from) {
    params.push(from);
    where.push(`c.created_at >= $${params.length}::timestamptz`);
  }
  if (to) {
    params.push(to);
    where.push(`c.created_at < $${params.length}::timestamptz`);
  }
  if (client_id && client_id !== 'all') {
    params.push(client_id);
    where.push(`c.client_id = $${params.length}`);
  }
  if (contract_type && contract_type !== 'all') {
    params.push(contract_type);
    where.push(`c.contract_type = $${params.length}`);
  }

  const sql = `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY c.id DESC`;
  const { rows } = await query(sql, params);
  res.json(rows);
};

export const getContract = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(`${SELECT} WHERE c.id = $1`, [req.params.id]);
  if (!rows.length) {
    res.status(404).json({ message: 'Contract not found' });
    return;
  }
  res.json(rows[0]);
};

export const createContract = async (req: Request, res: Response): Promise<void> => {
  const fields = pickContractFields(req.body);
  const {
    contract_no,
    subject,
    client_id,
    project_id,
    project_name,
    amount = 0,
    currency = 'USD',
    contract_type,
    start_date,
    end_date,
    without_due_date,
    content,
    client_mobile,
    client_office_phone,
    client_city,
    client_state,
    client_country,
    client_postal_code,
    client_alternate_address,
    notes,
  } = fields;

  if (!subject?.trim()) {
    res.status(400).json({ message: 'Subject is required' });
    return;
  }
  if (!start_date) {
    res.status(400).json({ message: 'Start date is required' });
    return;
  }
  if (!contract_type?.trim()) {
    res.status(400).json({ message: 'Contract type is required' });
    return;
  }

  const resolvedClientId = parseOptionalId(client_id);
  if (!resolvedClientId) {
    res.status(400).json({ message: 'Client is required' });
    return;
  }
  if (!(await assertClientExists(resolvedClientId))) {
    res.status(400).json({ message: 'Selected client does not exist. Please choose a valid client.' });
    return;
  }

  const resolvedProjectId = parseOptionalId(project_id);
  if (resolvedProjectId && !(await assertProjectForClient(resolvedProjectId, resolvedClientId))) {
    res.status(400).json({ message: 'Selected project does not exist for this client.' });
    return;
  }

  const resolvedNo = normalizeContractNo(contract_no) || (await nextContractNo());
  const { rows: existingNo } = await query('SELECT id FROM contracts WHERE contract_no = $1', [resolvedNo]);
  if (existingNo.length) {
    res.status(400).json({ message: 'Contract number already exists' });
    return;
  }

  let resolvedProjectName = project_name || null;
  if (resolvedProjectId) {
    const { rows: projectRows } = await query('SELECT name FROM client_projects WHERE id = $1', [resolvedProjectId]);
    resolvedProjectName = projectRows[0]?.name || resolvedProjectName;
  }

  try {
    const { rows } = await query(
      `INSERT INTO contracts
        (contract_no, subject, client_id, project_id, project_name, amount, currency, contract_type,
         start_date, end_date, without_due_date, content,
         client_mobile, client_office_phone, client_city, client_state, client_country,
         client_postal_code, client_alternate_address, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21) RETURNING *`,
      [
        resolvedNo,
        subject.trim(),
        resolvedClientId,
        resolvedProjectId,
        resolvedProjectName,
        amount,
        currency,
        contract_type || null,
        start_date || null,
        without_due_date ? null : (end_date || null),
        without_due_date,
        content || null,
        client_mobile || null,
        client_office_phone || null,
        client_city || null,
        client_state || null,
        client_country || null,
        client_postal_code || null,
        client_alternate_address || null,
        notes || null,
        req.user?.id || null,
      ]
    );
    const { rows: full } = await query(`${SELECT} WHERE c.id = $1`, [rows[0].id]);
    res.status(201).json(full[0]);
  } catch (err) {
    if (handleDbError(err, res)) return;
    throw err;
  }
};

export const updateContract = async (req: Request, res: Response): Promise<void> => {
  const fields = pickContractFields(req.body);
  const {
    contract_no,
    subject,
    client_id,
    project_id,
    project_name,
    amount,
    currency,
    contract_type,
    start_date,
    end_date,
    without_due_date,
    content,
    client_mobile,
    client_office_phone,
    client_city,
    client_state,
    client_country,
    client_postal_code,
    client_alternate_address,
    notes,
  } = fields;

  if (!subject?.trim()) {
    res.status(400).json({ message: 'Subject is required' });
    return;
  }
  if (!start_date) {
    res.status(400).json({ message: 'Start date is required' });
    return;
  }
  if (!contract_type?.trim()) {
    res.status(400).json({ message: 'Contract type is required' });
    return;
  }

  const resolvedClientId = parseOptionalId(client_id);
  if (!resolvedClientId) {
    res.status(400).json({ message: 'Client is required' });
    return;
  }
  if (!(await assertClientExists(resolvedClientId))) {
    res.status(400).json({ message: 'Selected client does not exist. Please choose a valid client.' });
    return;
  }

  const resolvedProjectId = parseOptionalId(project_id);
  if (resolvedProjectId && !(await assertProjectForClient(resolvedProjectId, resolvedClientId))) {
    res.status(400).json({ message: 'Selected project does not exist for this client.' });
    return;
  }

  const resolvedNo = normalizeContractNo(contract_no);
  if (resolvedNo) {
    const { rows: existingNo } = await query(
      'SELECT id FROM contracts WHERE contract_no = $1 AND id <> $2',
      [resolvedNo, req.params.id]
    );
    if (existingNo.length) {
      res.status(400).json({ message: 'Contract number already exists' });
      return;
    }
  }

  let resolvedProjectName = project_name || null;
  if (resolvedProjectId) {
    const { rows: projectRows } = await query('SELECT name FROM client_projects WHERE id = $1', [resolvedProjectId]);
    resolvedProjectName = projectRows[0]?.name || resolvedProjectName;
  }

  try {
    const { rows } = await query(
      `UPDATE contracts SET
         contract_no = COALESCE($1, contract_no),
         subject=$2, client_id=$3, project_id=$4, project_name=$5, amount=$6, currency=$7,
         contract_type=$8, start_date=$9, end_date=$10, without_due_date=$11, content=$12,
         client_mobile=$13, client_office_phone=$14, client_city=$15, client_state=$16,
         client_country=$17, client_postal_code=$18, client_alternate_address=$19, notes=$20
       WHERE id=$21 RETURNING *`,
      [
        resolvedNo || null,
        subject,
        resolvedClientId,
        resolvedProjectId,
        resolvedProjectName,
        amount,
        currency,
        contract_type || null,
        start_date || null,
        without_due_date ? null : (end_date || null),
        without_due_date,
        content || null,
        client_mobile || null,
        client_office_phone || null,
        client_city || null,
        client_state || null,
        client_country || null,
        client_postal_code || null,
        client_alternate_address || null,
        notes || null,
        req.params.id,
      ]
    );
    if (!rows.length) {
      res.status(404).json({ message: 'Contract not found' });
      return;
    }
    const { rows: full } = await query(`${SELECT} WHERE c.id = $1`, [req.params.id]);
    res.json(full[0]);
  } catch (err) {
    if (handleDbError(err, res)) return;
    throw err;
  }
};

export const deleteContract = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query('DELETE FROM contracts WHERE id=$1', [req.params.id]);
  if (!rowCount) {
    res.status(404).json({ message: 'Contract not found' });
    return;
  }
  res.json({ message: 'Contract deleted' });
};

export const copyContract = async (req: Request, res: Response): Promise<void> => {
  const { rows: existing } = await query('SELECT * FROM contracts WHERE id = $1', [req.params.id]);
  if (!existing.length) {
    res.status(404).json({ message: 'Contract not found' });
    return;
  }
  const src = existing[0];
  const contract_no = await nextContractNo();
  const { rows } = await query(
    `INSERT INTO contracts
      (contract_no, subject, client_id, project_id, project_name, amount, currency, contract_type,
       start_date, end_date, without_due_date, content,
       client_mobile, client_office_phone, client_city, client_state, client_country,
       client_postal_code, client_alternate_address, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21) RETURNING id`,
    [
      contract_no,
      `Copy of ${src.subject}`,
      src.client_id,
      src.project_id,
      src.project_name,
      src.amount,
      src.currency,
      src.contract_type,
      src.start_date,
      src.without_due_date ? null : src.end_date,
      src.without_due_date,
      src.content,
      src.client_mobile,
      src.client_office_phone,
      src.client_city,
      src.client_state,
      src.client_country,
      src.client_postal_code,
      src.client_alternate_address,
      src.notes,
      req.user?.id || null,
    ]
  );
  const { rows: full } = await query(`${SELECT} WHERE c.id = $1`, [rows[0].id]);
  res.status(201).json(full[0]);
};

export const signContract = async (req: Request, res: Response): Promise<void> => {
  const signatureUrl = String(req.body?.signature_url || '').trim();
  if (!signatureUrl) {
    res.status(400).json({ message: 'Signature is required' });
    return;
  }
  if (!signatureUrl.startsWith('data:image/')) {
    res.status(400).json({ message: 'Invalid signature format' });
    return;
  }
  if (signatureUrl.length > 8_000_000) {
    res.status(400).json({ message: 'Signature image is too large' });
    return;
  }

  const { rows } = await query(
    `UPDATE contracts SET company_signed = true, company_signed_at = now(), company_signature_url = $2
     WHERE id = $1 RETURNING *`,
    [req.params.id, signatureUrl]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Contract not found' });
    return;
  }
  const { rows: full } = await query(`${SELECT} WHERE c.id = $1`, [req.params.id]);
  const contract = full[0];
  await createNotification({
    userId: contract?.created_by,
    actorId: req.user?.id,
    type: 'contract_signed',
    title: 'Contract signed',
    message: `Contract ${contract?.contract_no || ''} was signed by the company.`,
    link: `/work/contracts/${req.params.id}`,
    entityType: 'contract',
    entityId: req.params.id,
  });
  res.json(contract);
};

export const getContractTypes = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query('SELECT * FROM contract_types ORDER BY name');
  res.json(rows);
};

export const createContractType = async (req: Request, res: Response): Promise<void> => {
  const name = (req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO contract_types (name) VALUES ($1)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING *`,
    [name]
  );
  res.status(201).json(rows[0]);
};
