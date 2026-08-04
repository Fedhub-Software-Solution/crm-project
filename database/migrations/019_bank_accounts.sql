-- Finance bank accounts + ledger transactions

CREATE TABLE IF NOT EXISTS bank_accounts (
    id                  SERIAL PRIMARY KEY,
    type                VARCHAR(20) NOT NULL DEFAULT 'bank', -- bank | cash
    bank_name           VARCHAR(150) NOT NULL,
    sort_code           VARCHAR(50),
    account_holder_name VARCHAR(150) NOT NULL,
    account_number      VARCHAR(100),
    account_type        VARCHAR(50), -- Saving | Current
    currency            VARCHAR(10) NOT NULL DEFAULT 'USD',
    contact_number      VARCHAR(50),
    opening_balance     NUMERIC(14,2) NOT NULL DEFAULT 0,
    balance             NUMERIC(14,2) NOT NULL DEFAULT 0,
    status              VARCHAR(30) NOT NULL DEFAULT 'Active',
    logo_name           VARCHAR(255),
    logo_url            TEXT,
    created_by          INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bank_accounts_type ON bank_accounts(type);
CREATE INDEX IF NOT EXISTS idx_bank_accounts_status ON bank_accounts(status);

CREATE TABLE IF NOT EXISTS bank_transactions (
    id                  SERIAL PRIMARY KEY,
    bank_account_id     INTEGER NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
    related_account_id  INTEGER REFERENCES bank_accounts(id) ON DELETE SET NULL,
    txn_type            VARCHAR(20) NOT NULL, -- credit | debit
    txn_kind            VARCHAR(40) NOT NULL, -- opening_balance | deposit | withdraw | transfer_in | transfer_out
    amount              NUMERIC(14,2) NOT NULL DEFAULT 0,
    balance_after       NUMERIC(14,2) NOT NULL DEFAULT 0,
    title               VARCHAR(255),
    memo                TEXT,
    exchange_rate       NUMERIC(14,6) NOT NULL DEFAULT 1,
    transaction_date    DATE NOT NULL DEFAULT CURRENT_DATE,
    created_by          INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bank_txn_account ON bank_transactions(bank_account_id);
CREATE INDEX IF NOT EXISTS idx_bank_txn_date ON bank_transactions(transaction_date);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_bank_accounts_updated') THEN
    CREATE TRIGGER trg_bank_accounts_updated
      BEFORE UPDATE ON bank_accounts
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;
