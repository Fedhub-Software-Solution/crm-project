-- Expand finance invoices for Worksuite-style list/create/view

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS code VARCHAR(50),
  ADD COLUMN IF NOT EXISTS title VARCHAR(255),
  ADD COLUMN IF NOT EXISTS project_id INTEGER REFERENCES client_projects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS estimate_id INTEGER REFERENCES estimates(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS due_date DATE,
  ADD COLUMN IF NOT EXISTS paid NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS calculate_tax VARCHAR(30) NOT NULL DEFAULT 'after_discount',
  ADD COLUMN IF NOT EXISTS discount_value NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_type VARCHAR(10) NOT NULL DEFAULT 'percent',
  ADD COLUMN IF NOT EXISTS sub_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(14,6) NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS bank_account VARCHAR(100),
  ADD COLUMN IF NOT EXISTS payment_details VARCHAR(255),
  ADD COLUMN IF NOT EXISTS billing_address TEXT,
  ADD COLUMN IF NOT EXISTS shipping_address TEXT,
  ADD COLUMN IF NOT EXISTS generated_by VARCHAR(100) DEFAULT 'FedHub CRM',
  ADD COLUMN IF NOT EXISTS note_for_recipient TEXT,
  ADD COLUMN IF NOT EXISTS terms TEXT DEFAULT 'Thank you for your business.',
  ADD COLUMN IF NOT EXISTS payment_received BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS use_custom_reminder BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reminders_sent INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS attachment_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS attachment_url TEXT,
  ADD COLUMN IF NOT EXISTS is_sent BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS public_token UUID NOT NULL DEFAULT uuid_generate_v4();

-- Align default status with Worksuite unpaid/paid vocabulary for new rows
ALTER TABLE invoices ALTER COLUMN status SET DEFAULT 'Unpaid';

UPDATE invoices SET status = 'Unpaid' WHERE lower(status) = 'draft' AND COALESCE(paid, 0) = 0;
UPDATE invoices SET status = 'Paid' WHERE lower(status) IN ('paid', 'complete');
UPDATE invoices SET due_date = invoice_date + INTERVAL '14 days' WHERE due_date IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_public_token ON invoices(public_token);
CREATE INDEX IF NOT EXISTS idx_invoices_client ON invoices(client_id);
CREATE INDEX IF NOT EXISTS idx_invoices_project ON invoices(project_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(invoice_date);

CREATE TABLE IF NOT EXISTS invoice_items (
    id              SERIAL PRIMARY KEY,
    invoice_id      INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    product_id      INTEGER REFERENCES products(id) ON DELETE SET NULL,
    item_name       VARCHAR(255) NOT NULL DEFAULT '',
    description     TEXT,
    quantity        NUMERIC(14,3) NOT NULL DEFAULT 1,
    unit_type       VARCHAR(50) NOT NULL DEFAULT 'Pcs',
    unit_price      NUMERIC(14,2) NOT NULL DEFAULT 0,
    tax_id          INTEGER REFERENCES taxes(id) ON DELETE SET NULL,
    tax_percent     NUMERIC(8,3) NOT NULL DEFAULT 0,
    amount          NUMERIC(14,2) NOT NULL DEFAULT 0,
    file_name       VARCHAR(255),
    file_url        TEXT,
    sort_order      INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);
