import type { Request, Response } from 'express';
import { pool, query } from '../../shared/config/db';
import { resolveExistingUserId } from '../../shared/utils/resolveUserId';

const SELECT = `
  SELECT ba.*,
    u.name AS created_by_name
  FROM bank_accounts ba
  LEFT JOIN users u ON u.id = ba.created_by
`;

function parseOptionalId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeType(value: unknown) {
  return String(value || 'bank').toLowerCase() === 'cash' ? 'cash' : 'bank';
}

function normalizeStatus(value: unknown, fallback = 'Active') {
  const s = String(value || fallback).trim();
  const lower = s.toLowerCase();
  if (lower === 'inactive') return 'Inactive';
  if (lower === 'active') return 'Active';
  return s || fallback;
}

function pickBody(body: Record<string, unknown>) {
  const type = normalizeType(body.type);
  return {
    type,
    bank_name: String(body.bank_name || '').trim(),
    sort_code: body.sort_code != null ? String(body.sort_code).trim() || null : null,
    account_holder_name: String(body.account_holder_name || '').trim(),
    account_number: body.account_number != null ? String(body.account_number).trim() || null : null,
    account_type: body.account_type != null ? String(body.account_type).trim() || null : null,
    currency: String(body.currency || 'USD'),
    contact_number: body.contact_number != null ? String(body.contact_number).trim() || null : null,
    opening_balance: Math.max(0, num(body.opening_balance)),
    status: normalizeStatus(body.status, 'Active'),
    logo_name: body.logo_name != null ? String(body.logo_name) : null,
    logo_url: body.logo_url != null ? String(body.logo_url) : null,
  };
}

async function getFullAccount(id: string | number) {
  const { rows } = await query(`${SELECT} WHERE ba.id = $1`, [id]);
  return rows[0] || null;
}

async function getTransactions(accountId: string | number) {
  const { rows } = await query(
    `SELECT t.*,
       ra.bank_name AS related_account_name,
       ra.account_holder_name AS related_holder_name
     FROM bank_transactions t
     LEFT JOIN bank_accounts ra ON ra.id = t.related_account_id
     WHERE t.bank_account_id = $1
     ORDER BY t.transaction_date DESC, t.id DESC`,
    [accountId]
  );
  return rows;
}

async function monthlySeries(accountId: string | number) {
  const { rows } = await query(
    `WITH months AS (
       SELECT date_trunc('month', d)::date AS month_start
       FROM generate_series(
         date_trunc('month', CURRENT_DATE) - INTERVAL '3 months',
         date_trunc('month', CURRENT_DATE),
         INTERVAL '1 month'
       ) AS d
     )
     SELECT to_char(m.month_start, 'FMMonth') AS month_label,
            m.month_start,
            COALESCE(SUM(CASE WHEN t.txn_type = 'credit' THEN t.amount ELSE 0 END), 0)::float AS credit,
            COALESCE(SUM(CASE WHEN t.txn_type = 'debit' THEN t.amount ELSE 0 END), 0)::float AS debit
     FROM months m
     LEFT JOIN bank_transactions t
       ON t.bank_account_id = $1
      AND date_trunc('month', t.transaction_date)::date = m.month_start
     GROUP BY m.month_start
     ORDER BY m.month_start`,
    [accountId]
  );
  return rows.map((r) => ({
    ...r,
    month_label: String(r.month_label || '').slice(0, 3),
  }));
}

export const getBankAccounts = async (req: Request, res: Response): Promise<void> => {
  const { search, type, status } = req.query;
  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    params.push(`%${String(search)}%`);
    where.push(
      `(ba.bank_name ILIKE $${params.length} OR ba.account_holder_name ILIKE $${params.length} OR ba.account_number ILIKE $${params.length} OR ba.sort_code ILIKE $${params.length})`
    );
  }
  if (type && type !== 'all') {
    params.push(normalizeType(type));
    where.push(`ba.type = $${params.length}`);
  }
  if (status && status !== 'all') {
    params.push(normalizeStatus(status));
    where.push(`ba.status = $${params.length}`);
  }

  const sql = `${SELECT}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY ba.id DESC`;
  const { rows } = await query(sql, params);
  res.json(rows);
};

export const getBankAccount = async (req: Request, res: Response): Promise<void> => {
  const account = await getFullAccount(String(req.params.id));
  if (!account) {
    res.status(404).json({ message: 'Bank account not found' });
    return;
  }
  const [transactions, chart] = await Promise.all([
    getTransactions(account.id),
    monthlySeries(account.id),
  ]);
  res.json({ ...account, transactions, chart });
};

export const createBankAccount = async (req: Request, res: Response): Promise<void> => {
  const data = pickBody(req.body || {});
  if (!data.bank_name) {
    res.status(400).json({ message: data.type === 'cash' ? 'Account name is required' : 'Bank name is required' });
    return;
  }
  if (!data.account_holder_name) {
    res.status(400).json({ message: 'Account holder name is required' });
    return;
  }
  if (!data.contact_number) {
    res.status(400).json({ message: 'Contact number is required' });
    return;
  }
  if (data.type === 'bank' && !data.account_number) {
    res.status(400).json({ message: 'Account number is required' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const actorId = await resolveExistingUserId(req.user?.id);
    const { rows } = await client.query(
      `INSERT INTO bank_accounts (
        type, bank_name, sort_code, account_holder_name, account_number, account_type,
        currency, contact_number, opening_balance, balance, status, logo_name, logo_url, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10,$11,$12,$13)
      RETURNING id`,
      [
        data.type,
        data.bank_name,
        data.sort_code,
        data.account_holder_name,
        data.account_number,
        data.type === 'cash' ? null : (data.account_type || 'Saving'),
        data.currency,
        data.contact_number,
        data.opening_balance,
        data.status,
        data.logo_name,
        data.logo_url,
        actorId,
      ]
    );
    const id = rows[0].id;
    if (data.opening_balance > 0) {
      await client.query(
        `INSERT INTO bank_transactions (
          bank_account_id, txn_type, txn_kind, amount, balance_after, title, memo, transaction_date, created_by
        ) VALUES ($1,'credit','opening_balance',$2,$2,'Opening Balance',$3,CURRENT_DATE,$4)`,
        [id, data.opening_balance, 'Opening balance', actorId]
      );
    }
    await client.query('COMMIT');
    const account = await getFullAccount(id);
    const transactions = await getTransactions(id);
    const chart = await monthlySeries(id);
    res.status(201).json({ ...account, transactions, chart });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateBankAccount = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullAccount(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Bank account not found' });
    return;
  }
  const data = pickBody(req.body || {});
  if (!data.bank_name) {
    res.status(400).json({ message: data.type === 'cash' ? 'Account name is required' : 'Bank name is required' });
    return;
  }
  if (!data.account_holder_name) {
    res.status(400).json({ message: 'Account holder name is required' });
    return;
  }
  if (!data.contact_number) {
    res.status(400).json({ message: 'Contact number is required' });
    return;
  }
  if (data.type === 'bank' && !data.account_number) {
    res.status(400).json({ message: 'Account number is required' });
    return;
  }

  await query(
    `UPDATE bank_accounts SET
      type=$1, bank_name=$2, sort_code=$3, account_holder_name=$4, account_number=$5,
      account_type=$6, currency=$7, contact_number=$8, status=$9, logo_name=$10, logo_url=$11
     WHERE id=$12`,
    [
      data.type,
      data.bank_name,
      data.sort_code,
      data.account_holder_name,
      data.account_number,
      data.type === 'cash' ? null : (data.account_type || existing.account_type || 'Saving'),
      data.currency,
      data.contact_number,
      data.status || existing.status,
      data.logo_name,
      data.logo_url,
      req.params.id,
    ]
  );

  const account = await getFullAccount(String(req.params.id));
  const transactions = await getTransactions(String(req.params.id));
  const chart = await monthlySeries(String(req.params.id));
  res.json({ ...account, transactions, chart });
};

export const updateBankAccountStatus = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullAccount(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Bank account not found' });
    return;
  }
  const status = normalizeStatus(req.body?.status, existing.status);
  await query(`UPDATE bank_accounts SET status = $1 WHERE id = $2`, [status, req.params.id]);
  res.json(await getFullAccount(String(req.params.id)));
};

export const deleteBankAccount = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query('DELETE FROM bank_accounts WHERE id = $1', [req.params.id]);
  if (!rowCount) {
    res.status(404).json({ message: 'Bank account not found' });
    return;
  }
  res.json({ message: 'Bank account deleted' });
};

export const depositToAccount = async (req: Request, res: Response): Promise<void> => {
  const account = await getFullAccount(String(req.params.id));
  if (!account) {
    res.status(404).json({ message: 'Bank account not found' });
    return;
  }
  const amount = Math.max(0, num(req.body?.amount));
  if (amount <= 0) {
    res.status(400).json({ message: 'Amount is required' });
    return;
  }
  const memo = req.body?.memo != null ? String(req.body.memo) : null;
  const transactionDate = req.body?.transaction_date
    ? String(req.body.transaction_date).slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const nextBalance = Number(account.balance || 0) + amount;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`UPDATE bank_accounts SET balance = $1 WHERE id = $2`, [nextBalance, account.id]);
    await client.query(
      `INSERT INTO bank_transactions (
        bank_account_id, txn_type, txn_kind, amount, balance_after, title, memo, transaction_date, created_by
      ) VALUES ($1,'credit','deposit',$2,$3,'Deposit',$4,$5,$6)`,
      [account.id, amount, nextBalance, memo, transactionDate, req.user?.id ?? null]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const full = await getFullAccount(account.id);
  const transactions = await getTransactions(account.id);
  const chart = await monthlySeries(account.id);
  res.status(201).json({ ...full, transactions, chart });
};

export const withdrawFromAccount = async (req: Request, res: Response): Promise<void> => {
  const account = await getFullAccount(String(req.params.id));
  if (!account) {
    res.status(404).json({ message: 'Bank account not found' });
    return;
  }
  const amount = Math.max(0, num(req.body?.amount));
  if (amount <= 0) {
    res.status(400).json({ message: 'Amount is required' });
    return;
  }
  const balance = Number(account.balance || 0);
  if (amount > balance) {
    res.status(400).json({ message: 'Insufficient balance' });
    return;
  }
  const memo = req.body?.memo != null ? String(req.body.memo) : null;
  const transactionDate = req.body?.transaction_date
    ? String(req.body.transaction_date).slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const nextBalance = balance - amount;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`UPDATE bank_accounts SET balance = $1 WHERE id = $2`, [nextBalance, account.id]);
    await client.query(
      `INSERT INTO bank_transactions (
        bank_account_id, txn_type, txn_kind, amount, balance_after, title, memo, transaction_date, created_by
      ) VALUES ($1,'debit','withdraw',$2,$3,'Withdraw',$4,$5,$6)`,
      [account.id, amount, nextBalance, memo, transactionDate, req.user?.id ?? null]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const full = await getFullAccount(account.id);
  const transactions = await getTransactions(account.id);
  const chart = await monthlySeries(account.id);
  res.status(201).json({ ...full, transactions, chart });
};

export const transferBetweenAccounts = async (req: Request, res: Response): Promise<void> => {
  const from = await getFullAccount(String(req.params.id));
  if (!from) {
    res.status(404).json({ message: 'Source bank account not found' });
    return;
  }
  const toId = parseOptionalId(req.body?.to_account_id);
  if (!toId) {
    res.status(400).json({ message: 'Destination bank account is required' });
    return;
  }
  if (toId === Number(from.id)) {
    res.status(400).json({ message: 'Cannot transfer to the same account' });
    return;
  }
  const to = await getFullAccount(toId);
  if (!to) {
    res.status(400).json({ message: 'Destination bank account does not exist' });
    return;
  }

  const amount = Math.max(0, num(req.body?.amount));
  if (amount <= 0) {
    res.status(400).json({ message: 'Amount is required' });
    return;
  }
  const fromBalance = Number(from.balance || 0);
  if (amount > fromBalance) {
    res.status(400).json({ message: 'Insufficient balance' });
    return;
  }

  const exchangeRate = Math.max(0, num(req.body?.exchange_rate, 1)) || 1;
  const creditAmount = Math.round(amount * exchangeRate * 100) / 100;
  const memo = req.body?.memo != null ? String(req.body.memo) : null;
  const transactionDate = req.body?.transaction_date
    ? String(req.body.transaction_date).slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const nextFrom = fromBalance - amount;
  const nextTo = Number(to.balance || 0) + creditAmount;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`UPDATE bank_accounts SET balance = $1 WHERE id = $2`, [nextFrom, from.id]);
    await client.query(`UPDATE bank_accounts SET balance = $1 WHERE id = $2`, [nextTo, to.id]);
    await client.query(
      `INSERT INTO bank_transactions (
        bank_account_id, related_account_id, txn_type, txn_kind, amount, balance_after,
        title, memo, exchange_rate, transaction_date, created_by
      ) VALUES ($1,$2,'debit','transfer_out',$3,$4,$5,$6,$7,$8,$9)`,
      [
        from.id,
        to.id,
        amount,
        nextFrom,
        `Transfer to ${to.bank_name}`,
        memo,
        exchangeRate,
        transactionDate,
        req.user?.id ?? null,
      ]
    );
    await client.query(
      `INSERT INTO bank_transactions (
        bank_account_id, related_account_id, txn_type, txn_kind, amount, balance_after,
        title, memo, exchange_rate, transaction_date, created_by
      ) VALUES ($1,$2,'credit','transfer_in',$3,$4,$5,$6,$7,$8,$9)`,
      [
        to.id,
        from.id,
        creditAmount,
        nextTo,
        `Transfer from ${from.bank_name}`,
        memo,
        exchangeRate,
        transactionDate,
        req.user?.id ?? null,
      ]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const full = await getFullAccount(from.id);
  const transactions = await getTransactions(from.id);
  const chart = await monthlySeries(from.id);
  res.status(201).json({ ...full, transactions, chart });
};

export const deleteBankTransaction = async (req: Request, res: Response): Promise<void> => {
  const accountId = String(req.params.id);
  const txnId = String(req.params.txnId);
  const account = await getFullAccount(accountId);
  if (!account) {
    res.status(404).json({ message: 'Bank account not found' });
    return;
  }
  const { rows } = await query(
    `SELECT * FROM bank_transactions WHERE id = $1 AND bank_account_id = $2`,
    [txnId, accountId]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Transaction not found' });
    return;
  }
  const txn = rows[0];
  if (txn.txn_kind === 'opening_balance') {
    res.status(400).json({ message: 'Opening balance cannot be deleted' });
    return;
  }

  // Keep simple: only allow deleting latest non-opening txn to avoid complex rebuild
  const { rows: latest } = await query(
    `SELECT id FROM bank_transactions
     WHERE bank_account_id = $1 AND txn_kind <> 'opening_balance'
     ORDER BY transaction_date DESC, id DESC LIMIT 1`,
    [accountId]
  );
  if (!latest.length || Number(latest[0].id) !== Number(txnId)) {
    res.status(400).json({ message: 'Only the latest transaction can be deleted' });
    return;
  }

  const amount = Number(txn.amount || 0);
  let nextBalance = Number(account.balance || 0);
  if (txn.txn_type === 'credit') nextBalance -= amount;
  else nextBalance += amount;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`DELETE FROM bank_transactions WHERE id = $1`, [txnId]);
    await client.query(`UPDATE bank_accounts SET balance = $1 WHERE id = $2`, [nextBalance, accountId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  res.json({ message: 'Transaction deleted', account: await getFullAccount(accountId) });
};
