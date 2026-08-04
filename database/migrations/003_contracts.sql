-- Contracts module (safe to run on existing DB)
CREATE TABLE IF NOT EXISTS contract_types (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS contracts (
    id              SERIAL PRIMARY KEY,
    contract_no     VARCHAR(50) NOT NULL UNIQUE,
    subject         TEXT NOT NULL,
    client_id       INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    project_name    VARCHAR(255),
    amount          NUMERIC(14,2) NOT NULL DEFAULT 0,
    currency        VARCHAR(10) NOT NULL DEFAULT 'USD',
    contract_type   VARCHAR(100),
    start_date      DATE,
    end_date        DATE,
    content         TEXT,
    public_token    UUID NOT NULL DEFAULT uuid_generate_v4(),
    company_signed  BOOLEAN NOT NULL DEFAULT false,
    company_signed_at TIMESTAMPTZ,
    created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contracts_client ON contracts(client_id);
CREATE INDEX IF NOT EXISTS idx_contracts_type ON contracts(contract_type);

INSERT INTO contract_types (name) VALUES
    ('Service Agreement'),
    ('NDA'),
    ('Maintenance'),
    ('License Agreement'),
    ('Partnership')
ON CONFLICT (name) DO NOTHING;
