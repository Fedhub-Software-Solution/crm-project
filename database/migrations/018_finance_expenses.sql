-- Finance expenses (Worksuite-style)

CREATE TABLE IF NOT EXISTS expense_categories (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(150) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO expense_categories (name)
SELECT x FROM (VALUES
  ('Travel'),
  ('Meals'),
  ('Office Supplies'),
  ('Software'),
  ('Utilities'),
  ('Miscellaneous')
) AS v(x)
WHERE NOT EXISTS (SELECT 1 FROM expense_categories ec WHERE ec.name = v.x);

CREATE TABLE IF NOT EXISTS expenses (
    id                SERIAL PRIMARY KEY,
    item_name         VARCHAR(255) NOT NULL,
    currency          VARCHAR(10) NOT NULL DEFAULT 'USD',
    exchange_rate     NUMERIC(14,6) NOT NULL DEFAULT 1,
    price             NUMERIC(14,2) NOT NULL DEFAULT 0,
    purchase_date     DATE NOT NULL DEFAULT CURRENT_DATE,
    employee_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    project_id        INTEGER REFERENCES client_projects(id) ON DELETE SET NULL,
    category_id       INTEGER REFERENCES expense_categories(id) ON DELETE SET NULL,
    purchased_from    VARCHAR(255),
    bank_account      VARCHAR(150),
    description       TEXT,
    bill_name         VARCHAR(255),
    bill_url          TEXT,
    status            VARCHAR(30) NOT NULL DEFAULT 'Pending',
    approved_by       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_by        INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_expenses_status ON expenses(status);
CREATE INDEX IF NOT EXISTS idx_expenses_employee ON expenses(employee_id);
CREATE INDEX IF NOT EXISTS idx_expenses_project ON expenses(project_id);
CREATE INDEX IF NOT EXISTS idx_expenses_purchase_date ON expenses(purchase_date);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_expenses_updated') THEN
    CREATE TRIGGER trg_expenses_updated
      BEFORE UPDATE ON expenses
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;
