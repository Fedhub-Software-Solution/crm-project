-- Client module tables (safe to run on existing DB)
CREATE TABLE IF NOT EXISTS client_projects (
    id         SERIAL PRIMARY KEY,
    client_id  INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    code       VARCHAR(50),
    name       VARCHAR(255) NOT NULL,
    members    TEXT,
    start_date DATE,
    deadline   DATE,
    status     VARCHAR(50) NOT NULL DEFAULT 'in progress',
    progress   INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS client_invoices (
    id           SERIAL PRIMARY KEY,
    client_id    INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    code         VARCHAR(50),
    invoice_no   VARCHAR(100) NOT NULL,
    project_name VARCHAR(255),
    total        NUMERIC(14,2) NOT NULL DEFAULT 0,
    paid         NUMERIC(14,2) NOT NULL DEFAULT 0,
    invoice_date DATE,
    status       VARCHAR(30) NOT NULL DEFAULT 'unpaid',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS client_estimates (
    id           SERIAL PRIMARY KEY,
    client_id    INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    estimate_no  VARCHAR(100) NOT NULL,
    project_name VARCHAR(255),
    total        NUMERIC(14,2) NOT NULL DEFAULT 0,
    valid_till   DATE,
    status       VARCHAR(30) NOT NULL DEFAULT 'draft',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS client_credit_notes (
    id               SERIAL PRIMARY KEY,
    client_id        INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    credit_note_no   VARCHAR(100) NOT NULL,
    invoice_ref      VARCHAR(100),
    name             VARCHAR(255),
    total            NUMERIC(14,2) NOT NULL DEFAULT 0,
    credit_note_date DATE,
    status           VARCHAR(30) NOT NULL DEFAULT 'open',
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS client_payments (
    id              SERIAL PRIMARY KEY,
    client_id       INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    code            VARCHAR(50),
    project_name    VARCHAR(255),
    invoice_no      VARCHAR(100),
    order_no        VARCHAR(100),
    amount          NUMERIC(14,2) NOT NULL DEFAULT 0,
    paid_on         DATE,
    payment_gateway VARCHAR(100),
    status          VARCHAR(30) NOT NULL DEFAULT 'complete',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS client_contacts (
    id         SERIAL PRIMARY KEY,
    client_id  INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    title      VARCHAR(100),
    name       VARCHAR(150) NOT NULL,
    email      VARCHAR(150),
    phone      VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS client_documents (
    id         SERIAL PRIMARY KEY,
    client_id  INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    file_name  VARCHAR(255) NOT NULL,
    file_url   TEXT NOT NULL,
    file_size  INTEGER,
    mime_type  VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS client_notes (
    id         SERIAL PRIMARY KEY,
    client_id  INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title      VARCHAR(255) NOT NULL,
    note_type  VARCHAR(20) NOT NULL DEFAULT 'public',
    details    TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS client_tickets (
    id         SERIAL PRIMARY KEY,
    client_id  INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    subject    VARCHAR(255) NOT NULL,
    status     VARCHAR(30) NOT NULL DEFAULT 'open',
    priority   VARCHAR(20) NOT NULL DEFAULT 'medium',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS client_orders (
    id         SERIAL PRIMARY KEY,
    client_id  INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    order_no   VARCHAR(100) NOT NULL,
    total      NUMERIC(14,2) NOT NULL DEFAULT 0,
    status     VARCHAR(30) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_client_projects_client ON client_projects(client_id);
CREATE INDEX IF NOT EXISTS idx_client_invoices_client ON client_invoices(client_id);
CREATE INDEX IF NOT EXISTS idx_client_estimates_client ON client_estimates(client_id);
CREATE INDEX IF NOT EXISTS idx_client_credit_notes_client ON client_credit_notes(client_id);
CREATE INDEX IF NOT EXISTS idx_client_payments_client ON client_payments(client_id);
CREATE INDEX IF NOT EXISTS idx_client_contacts_client ON client_contacts(client_id);
CREATE INDEX IF NOT EXISTS idx_client_documents_client ON client_documents(client_id);
CREATE INDEX IF NOT EXISTS idx_client_notes_client ON client_notes(client_id);
CREATE INDEX IF NOT EXISTS idx_client_tickets_client ON client_tickets(client_id);
CREATE INDEX IF NOT EXISTS idx_client_orders_client ON client_orders(client_id);
