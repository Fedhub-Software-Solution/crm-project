-- Extend finance proposals + products catalog + line items

ALTER TABLE proposals
  ADD COLUMN IF NOT EXISTS calculate_tax VARCHAR(30) NOT NULL DEFAULT 'after_discount',
  ADD COLUMN IF NOT EXISTS require_signature BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS discount_value NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_type VARCHAR(10) NOT NULL DEFAULT 'percent',
  ADD COLUMN IF NOT EXISTS sub_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS note_for_recipient TEXT,
  ADD COLUMN IF NOT EXISTS terms TEXT DEFAULT 'Thank you for your business.';

CREATE TABLE IF NOT EXISTS product_categories (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(150) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS product_sub_categories (
    id          SERIAL PRIMARY KEY,
    category_id INTEGER REFERENCES product_categories(id) ON DELETE SET NULL,
    name        VARCHAR(150) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (category_id, name)
);

CREATE TABLE IF NOT EXISTS taxes (
    id           SERIAL PRIMARY KEY,
    name         VARCHAR(150) NOT NULL UNIQUE,
    rate_percent NUMERIC(8,3) NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
    id                   SERIAL PRIMARY KEY,
    name                 VARCHAR(255) NOT NULL,
    price                NUMERIC(14,2) NOT NULL DEFAULT 0,
    category_id          INTEGER REFERENCES product_categories(id) ON DELETE SET NULL,
    sub_category_id      INTEGER REFERENCES product_sub_categories(id) ON DELETE SET NULL,
    tax_id               INTEGER REFERENCES taxes(id) ON DELETE SET NULL,
    hsn_sac              VARCHAR(50),
    unit_type            VARCHAR(50) NOT NULL DEFAULT 'Pcs',
    client_can_purchase  BOOLEAN NOT NULL DEFAULT false,
    downloadable         BOOLEAN NOT NULL DEFAULT false,
    sku                  VARCHAR(100),
    description          TEXT,
    file_name            VARCHAR(255),
    file_url             TEXT,
    created_by           INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS proposal_items (
    id              SERIAL PRIMARY KEY,
    proposal_id     INTEGER NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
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

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
CREATE INDEX IF NOT EXISTS idx_proposal_items_proposal ON proposal_items(proposal_id);
CREATE INDEX IF NOT EXISTS idx_product_sub_categories_cat ON product_sub_categories(category_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_products_updated') THEN
    CREATE TRIGGER trg_products_updated
      BEFORE UPDATE ON products
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;

INSERT INTO taxes (name, rate_percent)
VALUES
  ('GST 5%', 5),
  ('GST 12%', 12),
  ('GST 18%', 18),
  ('No Tax', 0)
ON CONFLICT (name) DO NOTHING;
