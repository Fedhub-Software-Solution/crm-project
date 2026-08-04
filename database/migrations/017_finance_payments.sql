-- Finance payments (Worksuite-style), linked to invoices/projects

CREATE TABLE IF NOT EXISTS payments (
    id                SERIAL PRIMARY KEY,
    code              VARCHAR(50),
    client_id         INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    project_id        INTEGER REFERENCES client_projects(id) ON DELETE SET NULL,
    invoice_id        INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
    order_no          VARCHAR(100),
    amount            NUMERIC(14,2) NOT NULL DEFAULT 0,
    currency          VARCHAR(10) NOT NULL DEFAULT 'USD',
    exchange_rate     NUMERIC(14,6) NOT NULL DEFAULT 1,
    paid_on           DATE NOT NULL DEFAULT CURRENT_DATE,
    transaction_id    VARCHAR(255),
    payment_gateway   VARCHAR(100),
    bank_account      VARCHAR(150),
    receipt_name      VARCHAR(255),
    receipt_url       TEXT,
    remark            TEXT,
    status            VARCHAR(30) NOT NULL DEFAULT 'Complete',
    created_by        INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_client ON payments(client_id);
CREATE INDEX IF NOT EXISTS idx_payments_project ON payments(project_id);
CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_paid_on ON payments(paid_on);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_payments_updated') THEN
    CREATE TRIGGER trg_payments_updated
      BEFORE UPDATE ON payments
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;
