-- Company settings & business addresses

CREATE TABLE IF NOT EXISTS company_settings (
    id              SERIAL PRIMARY KEY,
    company_name    VARCHAR(255) NOT NULL DEFAULT '',
    company_email   VARCHAR(255) NOT NULL DEFAULT '',
    company_phone   VARCHAR(50) NOT NULL DEFAULT '',
    company_website VARCHAR(500),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO company_settings (company_name, company_email, company_phone, company_website)
SELECT 'FedHub', 'info@fedhubsoftware.com', '', 'https://fedhubsoftware.com'
WHERE NOT EXISTS (SELECT 1 FROM company_settings);

CREATE TABLE IF NOT EXISTS business_addresses (
    id              SERIAL PRIMARY KEY,
    location        VARCHAR(255) NOT NULL,
    address         TEXT NOT NULL,
    country         VARCHAR(100),
    tax_name        VARCHAR(150),
    tax_number      VARCHAR(150),
    latitude        VARCHAR(50),
    longitude       VARCHAR(50),
    is_default      BOOLEAN NOT NULL DEFAULT false,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_business_addresses_default ON business_addresses(is_default);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_company_settings_updated') THEN
    CREATE TRIGGER trg_company_settings_updated
      BEFORE UPDATE ON company_settings
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_business_addresses_updated') THEN
    CREATE TRIGGER trg_business_addresses_updated
      BEFORE UPDATE ON business_addresses
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;
