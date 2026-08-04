import { query } from '../../shared/config/db';
export const getUsers = async (_req, res) => {
    const { rows } = await query('SELECT id, name, email, role, designation, avatar_url FROM users ORDER BY name');
    res.json(rows);
};
export const getLeadSources = async (_req, res) => {
    const { rows } = await query('SELECT * FROM lead_sources ORDER BY name');
    res.json(rows);
};
export const createLeadSource = async (req, res) => {
    const name = (req.body?.name || '').trim();
    if (!name) {
        res.status(400).json({ message: 'Name is required' });
        return;
    }
    const { rows } = await query(`INSERT INTO lead_sources (name) VALUES ($1)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING *`, [name]);
    res.status(201).json(rows[0]);
};
export const getDealCategories = async (_req, res) => {
    const { rows } = await query('SELECT * FROM deal_categories ORDER BY name');
    res.json(rows);
};
export const createDealCategory = async (req, res) => {
    const name = (req.body?.name || '').trim();
    if (!name) {
        res.status(400).json({ message: 'Name is required' });
        return;
    }
    const { rows } = await query(`INSERT INTO deal_categories (name) VALUES ($1)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING *`, [name]);
    res.status(201).json(rows[0]);
};
export const getPipelines = async (_req, res) => {
    const { rows } = await query('SELECT * FROM pipelines ORDER BY id');
    res.json(rows);
};
export const getStages = async (req, res) => {
    const { pipeline_id } = req.query;
    const params = [];
    let where = '';
    if (pipeline_id) {
        params.push(pipeline_id);
        where = 'WHERE pipeline_id = $1';
    }
    const { rows } = await query(`SELECT * FROM deal_stages ${where} ORDER BY sort_order`, params);
    res.json(rows);
};
export const getClientCategories = async (_req, res) => {
    const { rows } = await query('SELECT * FROM client_categories ORDER BY name');
    res.json(rows);
};
export const createClientCategory = async (req, res) => {
    const name = (req.body?.name || '').trim();
    if (!name) {
        res.status(400).json({ message: 'Name is required' });
        return;
    }
    const { rows } = await query(`INSERT INTO client_categories (name) VALUES ($1)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING *`, [name]);
    res.status(201).json(rows[0]);
};
export const getClientSubCategories = async (req, res) => {
    const { category_id, category } = req.query;
    const params = [];
    const where = [];
    if (category_id) {
        params.push(category_id);
        where.push(`category_id = $${params.length}`);
    }
    else if (category) {
        params.push(category);
        where.push(`category_id = (SELECT id FROM client_categories WHERE name = $${params.length})`);
    }
    const sql = `SELECT * FROM client_sub_categories ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY name`;
    const { rows } = await query(sql, params);
    res.json(rows);
};
export const createClientSubCategory = async (req, res) => {
    const name = String(req.body?.name || '').trim();
    let categoryId = req.body?.category_id;
    const categoryName = String(req.body?.category || '').trim();
    if (!name) {
        res.status(400).json({ message: 'Name is required' });
        return;
    }
    if (!categoryId && categoryName) {
        const { rows: cats } = await query(`INSERT INTO client_categories (name) VALUES ($1)
       ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`, [categoryName]);
        categoryId = cats[0].id;
    }
    if (!categoryId) {
        res.status(400).json({ message: 'Category is required' });
        return;
    }
    const { rows } = await query(`INSERT INTO client_sub_categories (category_id, name) VALUES ($1, $2)
     ON CONFLICT (category_id, name) DO UPDATE SET name = EXCLUDED.name
     RETURNING *`, [categoryId, name]);
    res.status(201).json(rows[0]);
};
//# sourceMappingURL=lookups.controller.js.map