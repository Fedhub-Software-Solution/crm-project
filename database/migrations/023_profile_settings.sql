-- Profile settings: extend users + emergency contacts + documents

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS salutation VARCHAR(20),
  ADD COLUMN IF NOT EXISTS mobile VARCHAR(50),
  ADD COLUMN IF NOT EXISTS country VARCHAR(100),
  ADD COLUMN IF NOT EXISTS gender VARCHAR(20),
  ADD COLUMN IF NOT EXISTS language VARCHAR(50) DEFAULT 'English',
  ADD COLUMN IF NOT EXISTS email_notifications BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS google_calendar BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE users ALTER COLUMN avatar_url TYPE TEXT;

CREATE TABLE IF NOT EXISTS user_emergency_contacts (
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

CREATE INDEX IF NOT EXISTS idx_user_emergency_contacts_user
  ON user_emergency_contacts(user_id);

CREATE TABLE IF NOT EXISTS user_documents (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    file_name   VARCHAR(255) NOT NULL,
    file_url    TEXT NOT NULL,
    file_size   INTEGER,
    mime_type   VARCHAR(100),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_documents_user ON user_documents(user_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_user_emergency_contacts_updated') THEN
    CREATE TRIGGER trg_user_emergency_contacts_updated
      BEFORE UPDATE ON user_emergency_contacts
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;
