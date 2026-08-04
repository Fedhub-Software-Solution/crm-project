-- Add deal tab tables to an existing database (safe to run multiple times)
CREATE TABLE IF NOT EXISTS deal_files (
    id         SERIAL PRIMARY KEY,
    deal_id    INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    file_name  VARCHAR(255) NOT NULL,
    file_url   TEXT NOT NULL,
    file_size  INTEGER,
    mime_type  VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS deal_follow_ups (
    id              SERIAL PRIMARY KEY,
    deal_id         INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    user_id         INTEGER REFERENCES users(id) ON DELETE SET NULL,
    next_follow_up  DATE NOT NULL,
    remark          TEXT,
    status          VARCHAR(20) NOT NULL DEFAULT 'pending',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS deal_proposals (
    id         SERIAL PRIMARY KEY,
    deal_id    INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title      VARCHAR(255) NOT NULL,
    amount     NUMERIC(14,2) NOT NULL DEFAULT 0,
    valid_till DATE,
    status     VARCHAR(30) NOT NULL DEFAULT 'draft',
    details    TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS deal_notes (
    id         SERIAL PRIMARY KEY,
    deal_id    INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title      VARCHAR(255) NOT NULL,
    note_type  VARCHAR(20) NOT NULL DEFAULT 'public',
    details    TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS deal_history (
    id         SERIAL PRIMARY KEY,
    deal_id    INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action     VARCHAR(100) NOT NULL,
    details    TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_deal_files_deal ON deal_files(deal_id);
CREATE INDEX IF NOT EXISTS idx_deal_follow_ups_deal ON deal_follow_ups(deal_id);
CREATE INDEX IF NOT EXISTS idx_deal_proposals_deal ON deal_proposals(deal_id);
CREATE INDEX IF NOT EXISTS idx_deal_notes_deal ON deal_notes(deal_id);
CREATE INDEX IF NOT EXISTS idx_deal_history_deal ON deal_history(deal_id);

DO $$ BEGIN
  CREATE TRIGGER trg_deal_follow_ups_updated BEFORE UPDATE ON deal_follow_ups
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TRIGGER trg_deal_proposals_updated BEFORE UPDATE ON deal_proposals
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TRIGGER trg_deal_notes_updated BEFORE UPDATE ON deal_notes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
