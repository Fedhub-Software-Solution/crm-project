-- Finance estimates (for clients; proposals are for leads)

CREATE TABLE IF NOT EXISTS estimates (
    id                SERIAL PRIMARY KEY,
    estimate_no       VARCHAR(50) NOT NULL UNIQUE,
    title             VARCHAR(255),
    client_id         INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    project_id        INTEGER REFERENCES client_projects(id) ON DELETE SET NULL,
    amount            NUMERIC(14,2) NOT NULL DEFAULT 0,
    currency          VARCHAR(10) NOT NULL DEFAULT 'USD',
    estimate_date     DATE NOT NULL DEFAULT CURRENT_DATE,
    valid_till        DATE,
    status            VARCHAR(50) NOT NULL DEFAULT 'Waiting',
    description       TEXT,
    calculate_tax     VARCHAR(30) NOT NULL DEFAULT 'after_discount',
    discount_value    NUMERIC(14,2) NOT NULL DEFAULT 0,
    discount_type     VARCHAR(10) NOT NULL DEFAULT 'percent',
    sub_total         NUMERIC(14,2) NOT NULL DEFAULT 0,
    tax_total         NUMERIC(14,2) NOT NULL DEFAULT 0,
    note_for_recipient TEXT,
    terms             TEXT DEFAULT 'Thank you for your business.',
    is_sent           BOOLEAN NOT NULL DEFAULT false,
    sent_at           TIMESTAMPTZ,
    invoice_id        INTEGER,
    public_token      UUID NOT NULL DEFAULT uuid_generate_v4(),
    created_by        INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS estimate_items (
    id              SERIAL PRIMARY KEY,
    estimate_id     INTEGER NOT NULL REFERENCES estimates(id) ON DELETE CASCADE,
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
    item_selected   BOOLEAN NOT NULL DEFAULT true,
    sort_order      INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_estimates_client ON estimates(client_id);
CREATE INDEX IF NOT EXISTS idx_estimates_project ON estimates(project_id);
CREATE INDEX IF NOT EXISTS idx_estimates_status ON estimates(status);
CREATE INDEX IF NOT EXISTS idx_estimates_date ON estimates(estimate_date);
CREATE UNIQUE INDEX IF NOT EXISTS idx_estimates_public_token ON estimates(public_token);
CREATE INDEX IF NOT EXISTS idx_estimate_items_estimate ON estimate_items(estimate_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_estimates_updated') THEN
    CREATE TRIGGER trg_estimates_updated
      BEFORE UPDATE ON estimates
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;
