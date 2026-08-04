-- Events / calendar (Worksuite-style)

CREATE TABLE IF NOT EXISTS events (
    id              SERIAL PRIMARY KEY,
    name            VARCHAR(255) NOT NULL,
    label_color     VARCHAR(20) NOT NULL DEFAULT '#FF0000',
    location        VARCHAR(500),
    description     TEXT,
    starts_at       TIMESTAMPTZ NOT NULL,
    ends_at         TIMESTAMPTZ NOT NULL,
    department_id   INTEGER REFERENCES project_departments(id) ON DELETE SET NULL,
    employee_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    client_id       INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    host_id         INTEGER REFERENCES users(id) ON DELETE SET NULL,
    status          VARCHAR(30) NOT NULL DEFAULT 'Pending',
    send_reminder   BOOLEAN NOT NULL DEFAULT false,
    event_link      VARCHAR(1000),
    file_name       VARCHAR(255),
    file_url        TEXT,
    is_recurring    BOOLEAN NOT NULL DEFAULT false,
    created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_events_starts ON events(starts_at);
CREATE INDEX IF NOT EXISTS idx_events_ends ON events(ends_at);
CREATE INDEX IF NOT EXISTS idx_events_employee ON events(employee_id);
CREATE INDEX IF NOT EXISTS idx_events_client ON events(client_id);
CREATE INDEX IF NOT EXISTS idx_events_status ON events(status);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_events_updated') THEN
    CREATE TRIGGER trg_events_updated
      BEFORE UPDATE ON events
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;
