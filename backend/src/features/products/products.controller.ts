import type { Request, Response } from 'express';
import { query } from '../../shared/config/db';

function parseOptionalId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

const PRODUCT_SELECT = `
  SELECT p.*,
         c.name AS category_name,
         sc.name AS sub_category_name,
         t.name AS tax_name,
         t.rate_percent AS tax_rate
  FROM products p
  LEFT JOIN product_categories c ON c.id = p.category_id
  LEFT JOIN product_sub_categories sc ON sc.id = p.sub_category_id
  LEFT JOIN taxes t ON t.id = p.tax_id
`;

async function getFullProduct(id: string | number) {
  const { rows } = await query(`${PRODUCT_SELECT} WHERE p.id = $1`, [id]);
  return rows[0] || null;
}

export const getProducts = async (req: Request, res: Response): Promise<void> => {
  const { search } = req.query;
  const params: unknown[] = [];
  let where = '';
  if (search) {
    params.push(`%${String(search)}%`);
    where = ` WHERE (p.name ILIKE $1 OR p.sku ILIKE $1 OR c.name ILIKE $1)`;
  }
  const { rows } = await query(`${PRODUCT_SELECT}${where} ORDER BY p.name`, params);
  res.json(rows);
};

export const getProduct = async (req: Request, res: Response): Promise<void> => {
  const product = await getFullProduct(String(req.params.id));
  if (!product) {
    res.status(404).json({ message: 'Product not found' });
    return;
  }
  res.json(product);
};

export const createProduct = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Product name is required' });
    return;
  }
  const price = Number(req.body?.price);
  if (!Number.isFinite(price) || price < 0) {
    res.status(400).json({ message: 'Valid price is required' });
    return;
  }

  const { rows } = await query(
    `INSERT INTO products (
      name, price, category_id, sub_category_id, tax_id, hsn_sac, unit_type,
      client_can_purchase, downloadable, sku, description, file_name, file_url, created_by
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
    RETURNING id`,
    [
      name,
      price,
      parseOptionalId(req.body?.category_id),
      parseOptionalId(req.body?.sub_category_id),
      parseOptionalId(req.body?.tax_id),
      req.body?.hsn_sac ? String(req.body.hsn_sac) : null,
      req.body?.unit_type ? String(req.body.unit_type) : 'Pcs',
      Boolean(req.body?.client_can_purchase),
      Boolean(req.body?.downloadable),
      req.body?.sku ? String(req.body.sku) : null,
      req.body?.description || null,
      req.body?.file_name || null,
      req.body?.file_url || null,
      req.user?.id ?? null,
    ]
  );
  res.status(201).json(await getFullProduct(rows[0].id));
};

export const updateProduct = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullProduct(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Product not found' });
    return;
  }
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Product name is required' });
    return;
  }
  const price = Number(req.body?.price);
  if (!Number.isFinite(price) || price < 0) {
    res.status(400).json({ message: 'Valid price is required' });
    return;
  }

  await query(
    `UPDATE products SET
      name=$1, price=$2, category_id=$3, sub_category_id=$4, tax_id=$5, hsn_sac=$6, unit_type=$7,
      client_can_purchase=$8, downloadable=$9, sku=$10, description=$11, file_name=$12, file_url=$13
     WHERE id=$14`,
    [
      name,
      price,
      parseOptionalId(req.body?.category_id),
      parseOptionalId(req.body?.sub_category_id),
      parseOptionalId(req.body?.tax_id),
      req.body?.hsn_sac ? String(req.body.hsn_sac) : null,
      req.body?.unit_type ? String(req.body.unit_type) : 'Pcs',
      Boolean(req.body?.client_can_purchase),
      Boolean(req.body?.downloadable),
      req.body?.sku ? String(req.body.sku) : null,
      req.body?.description || null,
      req.body?.file_name || null,
      req.body?.file_url || null,
      req.params.id,
    ]
  );
  res.json(await getFullProduct(String(req.params.id)));
};

export const deleteProduct = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query('DELETE FROM products WHERE id = $1', [req.params.id]);
  if (!rowCount) {
    res.status(404).json({ message: 'Product not found' });
    return;
  }
  res.json({ message: 'Product deleted' });
};

export const getProductCategories = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query('SELECT * FROM product_categories ORDER BY name');
  res.json(rows);
};

export const createProductCategory = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO product_categories (name) VALUES ($1)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING *`,
    [name]
  );
  res.status(201).json(rows[0]);
};

export const getProductSubCategories = async (req: Request, res: Response): Promise<void> => {
  const categoryId = parseOptionalId(req.query.category_id);
  if (categoryId) {
    const { rows } = await query(
      'SELECT * FROM product_sub_categories WHERE category_id = $1 ORDER BY name',
      [categoryId]
    );
    res.json(rows);
    return;
  }
  const { rows } = await query('SELECT * FROM product_sub_categories ORDER BY name');
  res.json(rows);
};

export const createProductSubCategory = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }
  const categoryId = parseOptionalId(req.body?.category_id);
  const { rows } = await query(
    `INSERT INTO product_sub_categories (category_id, name) VALUES ($1, $2)
     ON CONFLICT (category_id, name) DO UPDATE SET name = EXCLUDED.name RETURNING *`,
    [categoryId, name]
  );
  res.status(201).json(rows[0]);
};

export const getTaxes = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query('SELECT * FROM taxes ORDER BY rate_percent, name');
  res.json(rows);
};

export const createTax = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }
  const rate = Number(req.body?.rate_percent);
  if (!Number.isFinite(rate) || rate < 0) {
    res.status(400).json({ message: 'Valid tax rate is required' });
    return;
  }
  const { rows } = await query(
    `INSERT INTO taxes (name, rate_percent) VALUES ($1, $2)
     ON CONFLICT (name) DO UPDATE SET rate_percent = EXCLUDED.rate_percent RETURNING *`,
    [name, rate]
  );
  res.status(201).json(rows[0]);
};
