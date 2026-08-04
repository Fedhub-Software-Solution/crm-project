import { query } from '../../shared/config/db';
import type { Request, Response } from 'express';

type LookupKind =
  | 'salutations'
  | 'genders'
  | 'languages'
  | 'unit_types'
  | 'payment_gateways'
  | 'credit_note_reasons'
  | 'task_priorities'
  | 'project_statuses';

const NAME_TABLES: LookupKind[] = [
  'salutations',
  'genders',
  'languages',
  'unit_types',
  'payment_gateways',
  'credit_note_reasons',
  'task_priorities',
  'project_statuses',
];

function assertTable(table: string): table is LookupKind {
  return (NAME_TABLES as string[]).includes(table);
}

async function listByName(table: LookupKind) {
  return query(`SELECT * FROM ${table} ORDER BY sort_order ASC, name ASC`);
}

async function createByName(table: LookupKind, name: string) {
  return query(
    `INSERT INTO ${table} (name, sort_order)
     VALUES ($1, COALESCE((SELECT MAX(sort_order) + 1 FROM ${table}), 1))
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING *`,
    [name]
  );
}

export const getUsers = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query('SELECT id, name, email, role, designation, avatar_url FROM users ORDER BY name');
  res.json(rows);
};

export const getLeadSources = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query('SELECT * FROM lead_sources ORDER BY name');
  res.json(rows);
};

export const createLeadSource = async (req: Request, res: Response): Promise<void> => {
  const name = (req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }

  const { rows } = await query(
    `INSERT INTO lead_sources (name) VALUES ($1)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING *`,
    [name]
  );
  res.status(201).json(rows[0]);
};

export const getDealCategories = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query('SELECT * FROM deal_categories ORDER BY name');
  res.json(rows);
};

export const createDealCategory = async (req: Request, res: Response): Promise<void> => {
  const name = (req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }

  const { rows } = await query(
    `INSERT INTO deal_categories (name) VALUES ($1)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING *`,
    [name]
  );
  res.status(201).json(rows[0]);
};

export const getPipelines = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query('SELECT * FROM pipelines ORDER BY id');
  res.json(rows);
};

export const getStages = async (req: Request, res: Response): Promise<void> => {
  const { pipeline_id } = req.query;
  const params: unknown[] = [];
  let where = '';
  if (pipeline_id) {
    params.push(pipeline_id);
    where = 'WHERE pipeline_id = $1';
  }
  const { rows } = await query(`SELECT * FROM deal_stages ${where} ORDER BY sort_order`, params);
  res.json(rows);
};

export const getClientCategories = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query('SELECT * FROM client_categories ORDER BY name');
  res.json(rows);
};

export const createClientCategory = async (req: Request, res: Response): Promise<void> => {
  const name = (req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO client_categories (name) VALUES ($1)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING *`,
    [name]
  );
  res.status(201).json(rows[0]);
};

export const getClientSubCategories = async (req: Request, res: Response): Promise<void> => {
  const { category_id, category } = req.query;
  const params: unknown[] = [];
  const where: string[] = [];

  if (category_id) {
    params.push(category_id);
    where.push(`category_id = $${params.length}`);
  } else if (category) {
    params.push(category);
    where.push(`category_id = (SELECT id FROM client_categories WHERE name = $${params.length})`);
  }

  const sql = `SELECT * FROM client_sub_categories ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY name`;
  const { rows } = await query(sql, params);
  res.json(rows);
};

export const createClientSubCategory = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  let categoryId = req.body?.category_id;
  const categoryName = String(req.body?.category || '').trim();

  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }

  if (!categoryId && categoryName) {
    const { rows: cats } = await query(
      `INSERT INTO client_categories (name) VALUES ($1)
       ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [categoryName]
    );
    categoryId = cats[0].id;
  }

  if (!categoryId) {
    res.status(400).json({ message: 'Category is required' });
    return;
  }

  const { rows } = await query(
    `INSERT INTO client_sub_categories (category_id, name) VALUES ($1, $2)
     ON CONFLICT (category_id, name) DO UPDATE SET name = EXCLUDED.name
     RETURNING *`,
    [categoryId, name]
  );
  res.status(201).json(rows[0]);
};

export const getNamedLookups = async (req: Request, res: Response): Promise<void> => {
  const table = String(req.params.table || '');
  if (!assertTable(table)) {
    res.status(404).json({ message: 'Lookup not found' });
    return;
  }
  const { rows } = await listByName(table);
  res.json(rows);
};

export const createNamedLookup = async (req: Request, res: Response): Promise<void> => {
  const table = String(req.params.table || '');
  if (!assertTable(table)) {
    res.status(404).json({ message: 'Lookup not found' });
    return;
  }
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }
  const { rows } = await createByName(table, name);
  res.status(201).json(rows[0]);
};

export const getCountries = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'SELECT * FROM countries ORDER BY sort_order ASC, name ASC'
  );
  res.json(rows);
};

export const createCountry = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  const dialCode = req.body?.dial_code != null ? String(req.body.dial_code).trim() || null : null;
  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO countries (name, dial_code, sort_order)
     VALUES ($1, $2, COALESCE((SELECT MAX(sort_order) + 1 FROM countries), 1))
     ON CONFLICT (name) DO UPDATE SET
       dial_code = COALESCE(EXCLUDED.dial_code, countries.dial_code)
     RETURNING *`,
    [name, dialCode]
  );
  res.status(201).json(rows[0]);
};

export const getCurrencies = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'SELECT * FROM currencies ORDER BY sort_order ASC, code ASC'
  );
  res.json(rows);
};

export const createCurrency = async (req: Request, res: Response): Promise<void> => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  const symbol = String(req.body?.symbol || '').trim();
  const name = String(req.body?.name || code).trim();
  if (!code) {
    res.status(400).json({ message: 'Currency code is required' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO currencies (code, symbol, name, sort_order)
     VALUES ($1, $2, $3, COALESCE((SELECT MAX(sort_order) + 1 FROM currencies), 1))
     ON CONFLICT (code) DO UPDATE SET
       symbol = COALESCE(NULLIF(EXCLUDED.symbol, ''), currencies.symbol),
       name = COALESCE(NULLIF(EXCLUDED.name, ''), currencies.name)
     RETURNING *`,
    [code, symbol, name]
  );
  res.status(201).json(rows[0]);
};
