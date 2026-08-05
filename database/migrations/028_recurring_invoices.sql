-- Recurring invoices (Worksuite-style)
CREATE TABLE IF NOT EXISTS recurring_invoices (
    id                    SERIAL PRIMARY KEY,
    code                  VARCHAR(50) NOT NULL,
    client_id             INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    project_id            INTEGER REFERENCES client_projects(id) ON DELETE SET NULL,
    currency              VARCHAR(10) NOT NULL DEFAULT 'USD',
    calculate_tax         VARCHAR(30) NOT NULL DEFAULT 'after_discount',
    bank_account          VARCHAR(100),
    client_can_stop       BOOLEAN NOT NULL DEFAULT true,
    show_shipping_address BOOLEAN NOT NULL DEFAULT false,
    enable_auto_pay       BOOLEAN NOT NULL DEFAULT false,
    billing_frequency     VARCHAR(30) NOT NULL DEFAULT 'daily',
    start_date            DATE NOT NULL DEFAULT CURRENT_DATE,
    immediate_start       BOOLEAN NOT NULL DEFAULT false,
    total_count           INTEGER,
    next_invoice_date     DATE,
    status                VARCHAR(30) NOT NULL DEFAULT 'active',
    discount_value        NUMERIC(14,2) NOT NULL DEFAULT 0,
    discount_type         VARCHAR(10) NOT NULL DEFAULT 'percent',
    sub_total             NUMERIC(14,2) NOT NULL DEFAULT 0,
    tax_total             NUMERIC(14,2) NOT NULL DEFAULT 0,
    amount                NUMERIC(14,2) NOT NULL DEFAULT 0,
    billing_address       TEXT,
    shipping_address      TEXT,
    note_for_recipient    TEXT,
    terms                 TEXT DEFAULT 'Thank you for your business.',
    invoices_generated    INTEGER NOT NULL DEFAULT 0,
    created_by            INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS recurring_invoice_items (
    id              SERIAL PRIMARY KEY,
    recurring_invoice_id INTEGER NOT NULL REFERENCES recurring_invoices(id) ON DELETE CASCADE,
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

CREATE INDEX IF NOT EXISTS idx_recurring_invoices_client ON recurring_invoices(client_id);
CREATE INDEX IF NOT EXISTS idx_recurring_invoices_status ON recurring_invoices(status);
CREATE INDEX IF NOT EXISTS idx_recurring_invoices_start ON recurring_invoices(start_date);
CREATE INDEX IF NOT EXISTS idx_recurring_invoice_items_parent ON recurring_invoice_items(recurring_invoice_id);

DROP TRIGGER IF EXISTS trg_recurring_invoices_updated ON recurring_invoices;
CREATE TRIGGER trg_recurring_invoices_updated
  BEFORE UPDATE ON recurring_invoices
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
