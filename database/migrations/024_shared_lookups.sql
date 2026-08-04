-- Shared master lookup tables (no hardcoded lists in frontend)

CREATE TABLE IF NOT EXISTS salutations (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(50) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS countries (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(120) NOT NULL UNIQUE,
    dial_code  VARCHAR(20),
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS genders (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(50) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS languages (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(80) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS currencies (
    id         SERIAL PRIMARY KEY,
    code       VARCHAR(10) NOT NULL UNIQUE,
    symbol     VARCHAR(10) NOT NULL DEFAULT '',
    name       VARCHAR(80) NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS unit_types (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(50) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payment_gateways (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(100) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS credit_note_reasons (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(150) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS task_priorities (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(50) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS project_statuses (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(50) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

-- Seed master data (idempotent)
INSERT INTO salutations (name, sort_order) VALUES
    ('Mr', 1), ('Mrs', 2), ('Miss', 3), ('Dr', 4), ('Sir', 5), ('Madam', 6)
ON CONFLICT (name) DO NOTHING;

INSERT INTO genders (name, sort_order) VALUES
    ('Male', 1), ('Female', 2), ('Other', 3)
ON CONFLICT (name) DO NOTHING;

INSERT INTO languages (name, sort_order) VALUES
    ('English', 1), ('Hindi', 2), ('Arabic', 3), ('Spanish', 4),
    ('French', 5), ('German', 6), ('Chinese', 7), ('Portuguese', 8)
ON CONFLICT (name) DO NOTHING;

INSERT INTO currencies (code, symbol, name, sort_order) VALUES
    ('USD', '$', 'US Dollar', 1),
    ('INR', '₹', 'Indian Rupee', 2),
    ('EUR', '€', 'Euro', 3),
    ('GBP', '£', 'British Pound', 4),
    ('AED', 'د.إ', 'UAE Dirham', 5),
    ('AUD', 'A$', 'Australian Dollar', 6),
    ('CAD', 'C$', 'Canadian Dollar', 7)
ON CONFLICT (code) DO NOTHING;

INSERT INTO unit_types (name, sort_order) VALUES
    ('Pcs', 1), ('Hour', 2), ('Day', 3), ('Month', 4),
    ('Year', 5), ('Kg', 6), ('Box', 7)
ON CONFLICT (name) DO NOTHING;

INSERT INTO payment_gateways (name, sort_order) VALUES
    ('Bank Transfer', 1), ('Cash', 2), ('Cheque', 3), ('Online', 4),
    ('Offline Payment', 5), ('Stripe', 6), ('PayPal', 7)
ON CONFLICT (name) DO NOTHING;

INSERT INTO credit_note_reasons (name, sort_order) VALUES
    ('Product Returned', 1), ('Order Cancelled', 2),
    ('Pricing Adjustment', 3), ('Other', 4)
ON CONFLICT (name) DO NOTHING;

INSERT INTO task_priorities (name, sort_order) VALUES
    ('Low', 1), ('Medium', 2), ('High', 3)
ON CONFLICT (name) DO NOTHING;

INSERT INTO project_statuses (name, sort_order) VALUES
    ('not started', 1), ('in progress', 2), ('on hold', 3),
    ('canceled', 4), ('finished', 5)
ON CONFLICT (name) DO NOTHING;

INSERT INTO countries (name, dial_code, sort_order) VALUES
    ('Afghanistan', '+93', 1),
    ('Australia', '+61', 2),
    ('Bangladesh', '+880', 3),
    ('Canada', '+1', 4),
    ('China', '+86', 5),
    ('France', '+33', 6),
    ('Germany', '+49', 7),
    ('India', '+91', 8),
    ('Indonesia', '+62', 9),
    ('Italy', '+39', 10),
    ('Japan', '+81', 11),
    ('Malaysia', '+60', 12),
    ('Netherlands', '+31', 13),
    ('New Zealand', '+64', 14),
    ('Pakistan', '+92', 15),
    ('Saudi Arabia', '+966', 16),
    ('Singapore', '+65', 17),
    ('South Africa', '+27', 18),
    ('Spain', '+34', 19),
    ('Sri Lanka', '+94', 20),
    ('Sweden', '+46', 21),
    ('Switzerland', '+41', 22),
    ('United Arab Emirates', '+971', 23),
    ('United Kingdom', '+44', 24),
    ('United States', '+1', 25)
ON CONFLICT (name) DO NOTHING;

-- Ensure common deal products exist in products catalog (if table present)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'products') THEN
    INSERT INTO products (name, price, unit_type)
    SELECT v.name, 0, 'Pcs'
    FROM (VALUES
      ('CRM License'),
      ('Support Plan'),
      ('Implementation'),
      ('Training'),
      ('Custom Development')
    ) AS v(name)
    WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.name = v.name);
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;
