-- Finance credit notes (Worksuite-style)

CREATE TABLE IF NOT EXISTS credit_notes (
    id                SERIAL PRIMARY KEY,
    credit_note_no    VARCHAR(50) NOT NULL UNIQUE,
    invoice_id        INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
    client_id         INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    name              VARCHAR(255),
    total             NUMERIC(14,2) NOT NULL DEFAULT 0,
    currency          VARCHAR(10) NOT NULL DEFAULT 'USD',
    credit_note_date  DATE NOT NULL DEFAULT CURRENT_DATE,
    status            VARCHAR(30) NOT NULL DEFAULT 'Open',
    reason            VARCHAR(100),
    note              TEXT,
    created_by        INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_credit_notes_client ON credit_notes(client_id);
CREATE INDEX IF NOT EXISTS idx_credit_notes_invoice ON credit_notes(invoice_id);
CREATE INDEX IF NOT EXISTS idx_credit_notes_status ON credit_notes(status);
CREATE INDEX IF NOT EXISTS idx_credit_notes_date ON credit_notes(credit_note_date);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_credit_notes_updated') THEN
    CREATE TRIGGER trg_credit_notes_updated
      BEFORE UPDATE ON credit_notes
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;
