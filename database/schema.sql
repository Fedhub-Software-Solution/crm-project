-- ============================================================
-- FedHub CRM - PostgreSQL Schema
-- ============================================================
-- Run with:  psql -U postgres -d fhs_crm -f schema.sql
-- ============================================================

-- Extensions --------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Clean slate (order matters for FKs) ------------------------
DROP TABLE IF EXISTS deal_history CASCADE;
DROP TABLE IF EXISTS deal_notes CASCADE;
DROP TABLE IF EXISTS deal_proposals CASCADE;
DROP TABLE IF EXISTS deal_follow_ups CASCADE;
DROP TABLE IF EXISTS deal_files CASCADE;
DROP TABLE IF EXISTS proposals CASCADE;
DROP TABLE IF EXISTS deals CASCADE;
DROP TABLE IF EXISTS lead_notes CASCADE;
DROP TABLE IF EXISTS lead_contacts CASCADE;
DROP TABLE IF EXISTS deal_stages CASCADE;
DROP TABLE IF EXISTS pipelines CASCADE;
DROP TABLE IF EXISTS deal_categories CASCADE;
DROP TABLE IF EXISTS lead_sources CASCADE;
DROP TABLE IF EXISTS contract_renewals CASCADE;
DROP TABLE IF EXISTS contract_discussions CASCADE;
DROP TABLE IF EXISTS contract_files CASCADE;
DROP TABLE IF EXISTS contracts CASCADE;
DROP TABLE IF EXISTS contract_types CASCADE;
DROP TABLE IF EXISTS project_label_links CASCADE;
DROP TABLE IF EXISTS project_members CASCADE;
DROP TABLE IF EXISTS task_history CASCADE;
DROP TABLE IF EXISTS task_timesheets CASCADE;
DROP TABLE IF EXISTS task_notes CASCADE;
DROP TABLE IF EXISTS task_comments CASCADE;
DROP TABLE IF EXISTS task_files CASCADE;
DROP TABLE IF EXISTS project_tasks CASCADE;
DROP TABLE IF EXISTS project_task_statuses CASCADE;
DROP TABLE IF EXISTS project_milestones CASCADE;
DROP TABLE IF EXISTS project_files CASCADE;
DROP TABLE IF EXISTS task_categories CASCADE;
DROP TABLE IF EXISTS project_labels CASCADE;
DROP TABLE IF EXISTS project_departments CASCADE;
DROP TABLE IF EXISTS project_categories CASCADE;
DROP TABLE IF EXISTS client_orders CASCADE;
DROP TABLE IF EXISTS client_tickets CASCADE;
DROP TABLE IF EXISTS client_notes CASCADE;
DROP TABLE IF EXISTS client_documents CASCADE;
DROP TABLE IF EXISTS client_contacts CASCADE;
DROP TABLE IF EXISTS client_payments CASCADE;
DROP TABLE IF EXISTS client_credit_notes CASCADE;
DROP TABLE IF EXISTS client_estimates CASCADE;
DROP TABLE IF EXISTS client_invoices CASCADE;
DROP TABLE IF EXISTS client_projects CASCADE;
DROP TABLE IF EXISTS client_sub_categories CASCADE;
DROP TABLE IF EXISTS client_categories CASCADE;
DROP TABLE IF EXISTS clients CASCADE;
DROP TABLE IF EXISTS sticky_notes CASCADE;
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- ============================================================
-- USERS (employees / agents / owners)
-- ============================================================
CREATE TABLE users (
    id                   SERIAL PRIMARY KEY,
    name                 VARCHAR(150) NOT NULL,
    email                VARCHAR(150) UNIQUE NOT NULL,
    password_hash        VARCHAR(255),
    role                 VARCHAR(50)  NOT NULL DEFAULT 'employee', -- admin | manager | employee
    designation          VARCHAR(100),
    avatar_url           TEXT,
    salutation           VARCHAR(20),
    mobile               VARCHAR(50),
    country              VARCHAR(100),
    gender               VARCHAR(20),
    language             VARCHAR(50) DEFAULT 'English',
    email_notifications  BOOLEAN NOT NULL DEFAULT true,
    google_calendar      BOOLEAN NOT NULL DEFAULT false,
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE user_emergency_contacts (
    id             SERIAL PRIMARY KEY,
    user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name           VARCHAR(150) NOT NULL,
    email          VARCHAR(150),
    mobile         VARCHAR(50) NOT NULL,
    relationship   VARCHAR(100) NOT NULL,
    address        TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE user_documents (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    file_name   VARCHAR(255) NOT NULL,
    file_url    TEXT NOT NULL,
    file_size   INTEGER,
    mime_type   VARCHAR(100),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Shared master lookups (dropdown lists)
CREATE TABLE salutations (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE countries (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL UNIQUE,
    dial_code VARCHAR(20),
    sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE genders (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE languages (
    id SERIAL PRIMARY KEY,
    name VARCHAR(80) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE currencies (
    id SERIAL PRIMARY KEY,
    code VARCHAR(10) NOT NULL UNIQUE,
    symbol VARCHAR(10) NOT NULL DEFAULT '',
    name VARCHAR(80) NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE unit_types (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE payment_gateways (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE credit_note_reasons (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE task_priorities (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE project_statuses (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

-- ============================================================
-- STICKY NOTES
-- ============================================================
CREATE TABLE sticky_notes (
    id         SERIAL PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    note       TEXT NOT NULL,
    color      VARCHAR(20) NOT NULL DEFAULT '#3b82f6',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
    id            SERIAL PRIMARY KEY,
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    actor_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
    type          VARCHAR(80) NOT NULL,
    title         VARCHAR(255) NOT NULL,
    message       TEXT NOT NULL DEFAULT '',
    link          VARCHAR(500),
    entity_type   VARCHAR(80),
    entity_id     INTEGER,
    is_read       BOOLEAN NOT NULL DEFAULT false,
    read_at       TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_created ON notifications(user_id, created_at DESC);
CREATE INDEX idx_notifications_user_unread ON notifications(user_id) WHERE is_read = false;

-- ============================================================
-- CLIENT CATEGORIES / SUB CATEGORIES
-- ============================================================
CREATE TABLE client_categories (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE client_sub_categories (
    id          SERIAL PRIMARY KEY,
    category_id INTEGER REFERENCES client_categories(id) ON DELETE CASCADE,
    name        VARCHAR(100) NOT NULL,
    UNIQUE (category_id, name)
);

-- ============================================================
-- CLIENTS
-- ============================================================
CREATE TABLE clients (
    id                  SERIAL PRIMARY KEY,
    salutation          VARCHAR(20),
    name                VARCHAR(150) NOT NULL,
    email               VARCHAR(150),
    password_hash       VARCHAR(255),
    country             VARCHAR(100),
    mobile              VARCHAR(50),
    mobile_country_code VARCHAR(10),
    gender              VARCHAR(20),
    language            VARCHAR(50) DEFAULT 'English',
    category            VARCHAR(100),
    sub_category        VARCHAR(100),
    login_allowed       BOOLEAN NOT NULL DEFAULT false,
    email_notifications BOOLEAN NOT NULL DEFAULT true,
    -- Company details
    company_name        VARCHAR(150),
    website             VARCHAR(255),
    tax_name            VARCHAR(150),
    gst_number          VARCHAR(100),
    office_phone        VARCHAR(50),
    city                VARCHAR(100),
    state               VARCHAR(100),
    postal_code         VARCHAR(30),
    address             TEXT,
    shipping_address    TEXT,
    note                TEXT,
    status              VARCHAR(20) NOT NULL DEFAULT 'active', -- active | inactive
    avatar_url          TEXT,
    company_logo_url    TEXT,
    added_by            INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- CONTRACT TYPES / CONTRACTS (Work module)
-- ============================================================
CREATE TABLE contract_types (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

-- ============================================================
-- CLIENT MODULES (projects, invoices, payments, etc.)
-- ============================================================
CREATE TABLE project_categories (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE project_labels (
    id    SERIAL PRIMARY KEY,
    name  VARCHAR(100) NOT NULL UNIQUE,
    color VARCHAR(20) NOT NULL DEFAULT '#3b82f6'
);

CREATE TABLE project_departments (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE client_projects (
    id         SERIAL PRIMARY KEY,
    client_id  INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    category_id INTEGER REFERENCES project_categories(id) ON DELETE SET NULL,
    code       VARCHAR(50),
    name       VARCHAR(255) NOT NULL,
    members    TEXT,
    start_date DATE,
    deadline   DATE,
    without_deadline BOOLEAN NOT NULL DEFAULT false,
    status     VARCHAR(50) NOT NULL DEFAULT 'in progress',
    progress   INTEGER NOT NULL DEFAULT 0,
    department VARCHAR(100),
    summary    TEXT,
    notes      TEXT,
    public_gantt BOOLEAN NOT NULL DEFAULT true,
    public_task_board BOOLEAN NOT NULL DEFAULT true,
    task_approval BOOLEAN NOT NULL DEFAULT false,
    is_public  BOOLEAN NOT NULL DEFAULT false,
    currency   VARCHAR(10) NOT NULL DEFAULT 'USD',
    budget     NUMERIC(14,2) NOT NULL DEFAULT 0,
    hours_estimate NUMERIC(10,2),
    progress_calc VARCHAR(50),
    allow_manual_time BOOLEAN NOT NULL DEFAULT false,
    enable_miroboard BOOLEAN NOT NULL DEFAULT false,
    notify_client BOOLEAN NOT NULL DEFAULT false,
    file_url   TEXT,
    file_name  VARCHAR(255),
    is_pinned  BOOLEAN NOT NULL DEFAULT false,
    is_archived BOOLEAN NOT NULL DEFAULT false,
    public_token UUID NOT NULL DEFAULT uuid_generate_v4(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE project_members (
    project_id INTEGER NOT NULL REFERENCES client_projects(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    hourly_rate NUMERIC(12,2) NOT NULL DEFAULT 0,
    is_admin   BOOLEAN NOT NULL DEFAULT false,
    PRIMARY KEY (project_id, user_id)
);

CREATE TABLE project_label_links (
    project_id INTEGER NOT NULL REFERENCES client_projects(id) ON DELETE CASCADE,
    label_id   INTEGER NOT NULL REFERENCES project_labels(id) ON DELETE CASCADE,
    PRIMARY KEY (project_id, label_id)
);

CREATE TABLE project_files (
    id          SERIAL PRIMARY KEY,
    project_id  INTEGER NOT NULL REFERENCES client_projects(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    file_name   VARCHAR(255) NOT NULL,
    file_url    TEXT NOT NULL,
    file_size   INTEGER,
    mime_type   VARCHAR(100),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE project_milestones (
    id          SERIAL PRIMARY KEY,
    project_id  INTEGER NOT NULL REFERENCES client_projects(id) ON DELETE CASCADE,
    title       VARCHAR(255) NOT NULL,
    due_date    DATE,
    status      VARCHAR(50) NOT NULL DEFAULT 'incomplete',
    cost        NUMERIC(14,2) NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE task_categories (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE project_task_statuses (
    id          SERIAL PRIMARY KEY,
    project_id  INTEGER REFERENCES client_projects(id) ON DELETE CASCADE,
    name        VARCHAR(100) NOT NULL,
    color       VARCHAR(20) NOT NULL DEFAULT '#3b82f6',
    sort_order  INTEGER NOT NULL DEFAULT 0,
    is_system   BOOLEAN NOT NULL DEFAULT false,
    UNIQUE (project_id, name)
);

CREATE TABLE project_tasks (
    id              SERIAL PRIMARY KEY,
    project_id      INTEGER REFERENCES client_projects(id) ON DELETE CASCADE,
    parent_task_id  INTEGER REFERENCES project_tasks(id) ON DELETE CASCADE,
    milestone_id    INTEGER REFERENCES project_milestones(id) ON DELETE SET NULL,
    status_id       INTEGER REFERENCES project_task_statuses(id) ON DELETE SET NULL,
    category_id     INTEGER REFERENCES task_categories(id) ON DELETE SET NULL,
    code            VARCHAR(50),
    title           VARCHAR(500) NOT NULL,
    description     TEXT,
    priority        VARCHAR(30) NOT NULL DEFAULT 'Medium',
    start_date      DATE,
    due_date        DATE,
    without_due_date BOOLEAN NOT NULL DEFAULT false,
    completed_on    DATE,
    estimated_minutes INTEGER NOT NULL DEFAULT 0,
    logged_minutes  INTEGER NOT NULL DEFAULT 0,
    assigned_to     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
    is_pinned       BOOLEAN NOT NULL DEFAULT false,
    timer_started_at TIMESTAMPTZ,
    is_private      BOOLEAN NOT NULL DEFAULT false,
    is_billable     BOOLEAN NOT NULL DEFAULT false,
    has_time_estimate BOOLEAN NOT NULL DEFAULT false,
    is_dependent    BOOLEAN NOT NULL DEFAULT false,
    depends_on_task_id INTEGER REFERENCES project_tasks(id) ON DELETE SET NULL,
    is_recurring    BOOLEAN NOT NULL DEFAULT false,
    repeat_interval INTEGER NOT NULL DEFAULT 1,
    repeat_unit     VARCHAR(20) NOT NULL DEFAULT 'day',
    repeat_cycles   INTEGER,
    label           VARCHAR(100),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE task_files (
    id          SERIAL PRIMARY KEY,
    task_id     INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    file_name   VARCHAR(255) NOT NULL,
    file_url    TEXT NOT NULL,
    file_size   INTEGER,
    mime_type   VARCHAR(100),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE task_comments (
    id          SERIAL PRIMARY KEY,
    task_id     INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    message     TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE task_notes (
    id          SERIAL PRIMARY KEY,
    task_id     INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    note        TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE task_timesheets (
    id          SERIAL PRIMARY KEY,
    task_id     INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at    TIMESTAMPTZ,
    minutes     INTEGER NOT NULL DEFAULT 0,
    note        TEXT,
    is_running  BOOLEAN NOT NULL DEFAULT false,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE task_history (
    id          SERIAL PRIMARY KEY,
    task_id     INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action      VARCHAR(100) NOT NULL,
    details     TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE contracts (
    id              SERIAL PRIMARY KEY,
    contract_no     VARCHAR(50) NOT NULL UNIQUE,
    subject         TEXT NOT NULL,
    client_id       INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    project_id      INTEGER REFERENCES client_projects(id) ON DELETE SET NULL,
    project_name    VARCHAR(255),
    amount          NUMERIC(14,2) NOT NULL DEFAULT 0,
    currency        VARCHAR(10) NOT NULL DEFAULT 'USD',
    contract_type   VARCHAR(100),
    start_date      DATE,
    end_date        DATE,
    without_due_date BOOLEAN NOT NULL DEFAULT false,
    content         TEXT,
    client_mobile   VARCHAR(50),
    client_office_phone VARCHAR(50),
    client_city     VARCHAR(100),
    client_state    VARCHAR(100),
    client_country  VARCHAR(100),
    client_postal_code VARCHAR(30),
    client_alternate_address TEXT,
    notes           TEXT,
    public_token    UUID NOT NULL DEFAULT uuid_generate_v4(),
    company_signed  BOOLEAN NOT NULL DEFAULT false,
    company_signed_at TIMESTAMPTZ,
    company_signature_url TEXT,
    created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE contract_discussions (
    id          SERIAL PRIMARY KEY,
    contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    message     TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE contract_files (
    id          SERIAL PRIMARY KEY,
    contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    file_name   VARCHAR(255) NOT NULL,
    file_url    TEXT NOT NULL,
    file_size   INTEGER,
    mime_type   VARCHAR(100),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE contract_renewals (
    id          SERIAL PRIMARY KEY,
    contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    start_date  DATE NOT NULL,
    end_date    DATE,
    amount      NUMERIC(14,2) NOT NULL DEFAULT 0,
    currency    VARCHAR(10) NOT NULL DEFAULT 'USD',
    renew_date  DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE client_invoices (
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

CREATE TABLE client_estimates (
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

CREATE TABLE client_credit_notes (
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

CREATE TABLE client_payments (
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

CREATE TABLE client_contacts (
    id                   SERIAL PRIMARY KEY,
    client_id            INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    title                VARCHAR(100),
    salutation           VARCHAR(50),
    name                 VARCHAR(150) NOT NULL,
    email                VARCHAR(150),
    phone                VARCHAR(50),
    password_hash        TEXT,
    country              VARCHAR(100),
    mobile               VARCHAR(50),
    mobile_country_code  VARCHAR(20),
    address              TEXT,
    gender               VARCHAR(30),
    language             VARCHAR(50) DEFAULT 'English',
    login_allowed        BOOLEAN NOT NULL DEFAULT false,
    avatar_url           TEXT,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE client_documents (
    id         SERIAL PRIMARY KEY,
    client_id  INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    file_name  VARCHAR(255) NOT NULL,
    file_url   TEXT NOT NULL,
    file_size  INTEGER,
    mime_type  VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE client_notes (
    id         SERIAL PRIMARY KEY,
    client_id  INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title      VARCHAR(255) NOT NULL,
    note_type  VARCHAR(20) NOT NULL DEFAULT 'public',
    details    TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE client_tickets (
    id         SERIAL PRIMARY KEY,
    client_id  INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    subject    VARCHAR(255) NOT NULL,
    status     VARCHAR(30) NOT NULL DEFAULT 'open',
    priority   VARCHAR(20) NOT NULL DEFAULT 'medium',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE client_orders (
    id         SERIAL PRIMARY KEY,
    client_id  INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    order_no   VARCHAR(100) NOT NULL,
    total      NUMERIC(14,2) NOT NULL DEFAULT 0,
    status     VARCHAR(30) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- LEAD SOURCES  (dropdown lookup)
-- ============================================================
CREATE TABLE lead_sources (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

-- ============================================================
-- DEAL CATEGORIES  (dropdown lookup)
-- ============================================================
CREATE TABLE deal_categories (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

-- ============================================================
-- PIPELINES + DEAL STAGES
-- ============================================================
CREATE TABLE pipelines (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(100) NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE deal_stages (
    id           SERIAL PRIMARY KEY,
    pipeline_id  INTEGER NOT NULL REFERENCES pipelines(id) ON DELETE CASCADE,
    name         VARCHAR(100) NOT NULL,
    color        VARCHAR(20)  NOT NULL DEFAULT '#facc15',
    sort_order   INTEGER NOT NULL DEFAULT 0
);

-- ============================================================
-- LEAD CONTACTS
-- ============================================================
CREATE TABLE lead_contacts (
    id           SERIAL PRIMARY KEY,
    salutation   VARCHAR(20),
    name         VARCHAR(150) NOT NULL,
    email        VARCHAR(150),
    lead_source_id INTEGER REFERENCES lead_sources(id) ON DELETE SET NULL,
    added_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    lead_owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    -- Company details
    company_name VARCHAR(150),
    website      VARCHAR(255),
    mobile       VARCHAR(50),
    office_phone VARCHAR(50),
    country      VARCHAR(100),
    state        VARCHAR(100),
    city         VARCHAR(100),
    postal_code  VARCHAR(30),
    address      TEXT,
    auto_convert_to_client BOOLEAN NOT NULL DEFAULT false,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- LEAD NOTES
-- ============================================================
CREATE TABLE lead_notes (
    id              SERIAL PRIMARY KEY,
    lead_contact_id INTEGER NOT NULL REFERENCES lead_contacts(id) ON DELETE CASCADE,
    user_id         INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title           VARCHAR(255) NOT NULL,
    note_type       VARCHAR(20) NOT NULL DEFAULT 'public', -- public | private
    details         TEXT NOT NULL DEFAULT '',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- DEALS
-- ============================================================
CREATE TABLE deals (
    id             SERIAL PRIMARY KEY,
    name           VARCHAR(150) NOT NULL,
    lead_contact_id INTEGER REFERENCES lead_contacts(id) ON DELETE SET NULL,
    pipeline_id    INTEGER NOT NULL REFERENCES pipelines(id) ON DELETE RESTRICT,
    stage_id       INTEGER NOT NULL REFERENCES deal_stages(id) ON DELETE RESTRICT,
    category       VARCHAR(100),
    agent_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    watcher_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    value          NUMERIC(14,2) NOT NULL DEFAULT 0,
    currency       VARCHAR(10) NOT NULL DEFAULT 'USD',
    products       TEXT,
    close_date     DATE,
    next_follow_up DATE,
    contact_details VARCHAR(150),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- DEAL FILES / FOLLOW UPS / PROPOSALS / NOTES / HISTORY
-- ============================================================
CREATE TABLE deal_files (
    id         SERIAL PRIMARY KEY,
    deal_id    INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    file_name  VARCHAR(255) NOT NULL,
    file_url   TEXT NOT NULL,
    file_size  INTEGER,
    mime_type  VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE deal_follow_ups (
    id              SERIAL PRIMARY KEY,
    deal_id         INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    user_id         INTEGER REFERENCES users(id) ON DELETE SET NULL,
    next_follow_up  DATE NOT NULL,
    remark          TEXT,
    status          VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | completed
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE deal_proposals (
    id         SERIAL PRIMARY KEY,
    deal_id    INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title      VARCHAR(255) NOT NULL,
    amount     NUMERIC(14,2) NOT NULL DEFAULT 0,
    valid_till DATE,
    status     VARCHAR(30) NOT NULL DEFAULT 'draft', -- draft | sent | accepted | rejected
    details    TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE proposals (
    id              SERIAL PRIMARY KEY,
    proposal_no     VARCHAR(50) NOT NULL UNIQUE,
    title           VARCHAR(255) NOT NULL,
    lead_id         INTEGER REFERENCES lead_contacts(id) ON DELETE SET NULL,
    deal_id         INTEGER REFERENCES deals(id) ON DELETE SET NULL,
    amount          NUMERIC(14,2) NOT NULL DEFAULT 0,
    currency        VARCHAR(10) NOT NULL DEFAULT 'USD',
    proposal_date   DATE NOT NULL DEFAULT CURRENT_DATE,
    valid_till      DATE,
    status          VARCHAR(50) NOT NULL DEFAULT 'Waiting',
    description     TEXT,
    created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE deal_notes (
    id         SERIAL PRIMARY KEY,
    deal_id    INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title      VARCHAR(255) NOT NULL,
    note_type  VARCHAR(20) NOT NULL DEFAULT 'public', -- public | private
    details    TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE deal_history (
    id         SERIAL PRIMARY KEY,
    deal_id    INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action     VARCHAR(100) NOT NULL,
    details    TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes -----------------------------------------------------
CREATE INDEX idx_deals_pipeline ON deals(pipeline_id);
CREATE INDEX idx_deals_stage    ON deals(stage_id);
CREATE INDEX idx_deals_lead     ON deals(lead_contact_id);
CREATE INDEX idx_deal_files_deal ON deal_files(deal_id);
CREATE INDEX idx_deal_follow_ups_deal ON deal_follow_ups(deal_id);
CREATE INDEX idx_deal_proposals_deal ON deal_proposals(deal_id);
CREATE INDEX idx_proposals_lead ON proposals(lead_id);
CREATE INDEX idx_proposals_deal ON proposals(deal_id);
CREATE INDEX idx_proposals_date ON proposals(proposal_date);
CREATE INDEX idx_deal_notes_deal ON deal_notes(deal_id);
CREATE INDEX idx_deal_history_deal ON deal_history(deal_id);
CREATE INDEX idx_leads_owner     ON lead_contacts(lead_owner_id);
CREATE INDEX idx_lead_notes_lead ON lead_notes(lead_contact_id);
CREATE INDEX idx_clients_status  ON clients(status);
CREATE INDEX idx_client_projects_client ON client_projects(client_id);
CREATE INDEX idx_client_projects_status ON client_projects(status);
CREATE INDEX idx_client_projects_archived ON client_projects(is_archived);
CREATE INDEX idx_project_members_project ON project_members(project_id);
CREATE INDEX idx_project_label_links_project ON project_label_links(project_id);
CREATE INDEX idx_project_files_project ON project_files(project_id);
CREATE INDEX idx_project_milestones_project ON project_milestones(project_id);
CREATE INDEX idx_project_tasks_project ON project_tasks(project_id);
CREATE INDEX idx_project_tasks_parent ON project_tasks(parent_task_id);
CREATE INDEX idx_task_files_task ON task_files(task_id);
CREATE INDEX idx_task_comments_task ON task_comments(task_id);
CREATE INDEX idx_task_notes_task ON task_notes(task_id);
CREATE INDEX idx_task_timesheets_task ON task_timesheets(task_id);
CREATE INDEX idx_task_history_task ON task_history(task_id);
CREATE INDEX idx_project_tasks_status ON project_tasks(status_id);
CREATE INDEX idx_project_task_statuses_project ON project_task_statuses(project_id);
CREATE INDEX idx_client_invoices_client ON client_invoices(client_id);
CREATE INDEX idx_client_estimates_client ON client_estimates(client_id);
CREATE INDEX idx_client_credit_notes_client ON client_credit_notes(client_id);
CREATE INDEX idx_client_payments_client ON client_payments(client_id);
CREATE INDEX idx_client_contacts_client ON client_contacts(client_id);
CREATE INDEX idx_client_documents_client ON client_documents(client_id);
CREATE INDEX idx_client_notes_client ON client_notes(client_id);
CREATE INDEX idx_client_tickets_client ON client_tickets(client_id);
CREATE INDEX idx_client_orders_client ON client_orders(client_id);
CREATE INDEX idx_contracts_client ON contracts(client_id);
CREATE INDEX idx_contracts_type ON contracts(contract_type);
CREATE INDEX idx_contract_discussions_contract ON contract_discussions(contract_id);
CREATE INDEX idx_contract_files_contract ON contract_files(contract_id);
CREATE INDEX idx_contract_renewals_contract ON contract_renewals(contract_id);
CREATE INDEX idx_sticky_notes_user ON sticky_notes(user_id);

-- ============================================================
-- updated_at trigger helper
-- ============================================================
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_contract_discussions_updated BEFORE UPDATE ON contract_discussions FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_contracts_updated BEFORE UPDATE ON contracts       FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_clients_updated  BEFORE UPDATE ON clients       FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_client_projects_updated BEFORE UPDATE ON client_projects FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_client_invoices_updated BEFORE UPDATE ON client_invoices FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_client_estimates_updated BEFORE UPDATE ON client_estimates FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_client_contacts_updated BEFORE UPDATE ON client_contacts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_client_notes_updated BEFORE UPDATE ON client_notes FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_leads_updated    BEFORE UPDATE ON lead_contacts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_lead_notes_updated BEFORE UPDATE ON lead_notes  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_deals_updated    BEFORE UPDATE ON deals         FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_deal_follow_ups_updated BEFORE UPDATE ON deal_follow_ups FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_deal_proposals_updated BEFORE UPDATE ON deal_proposals FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_proposals_updated BEFORE UPDATE ON proposals FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_deal_notes_updated BEFORE UPDATE ON deal_notes FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_users_updated    BEFORE UPDATE ON users         FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_user_emergency_contacts_updated BEFORE UPDATE ON user_emergency_contacts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_notes_updated    BEFORE UPDATE ON sticky_notes  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
