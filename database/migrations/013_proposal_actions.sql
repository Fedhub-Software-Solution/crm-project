-- Proposal send tracking + invoices from proposals

ALTER TABLE proposals
  ADD COLUMN IF NOT EXISTS is_sent BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS invoice_id INTEGER;

CREATE TABLE IF NOT EXISTS invoices (
    id            SERIAL PRIMARY KEY,
    invoice_no    VARCHAR(50) NOT NULL UNIQUE,
    proposal_id   INTEGER REFERENCES proposals(id) ON DELETE SET NULL,
    lead_id       INTEGER REFERENCES lead_contacts(id) ON DELETE SET NULL,
    deal_id       INTEGER REFERENCES deals(id) ON DELETE SET NULL,
    client_id     INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    amount        NUMERIC(14,2) NOT NULL DEFAULT 0,
    currency      VARCHAR(10) NOT NULL DEFAULT 'USD',
    status        VARCHAR(30) NOT NULL DEFAULT 'draft',
    invoice_date  DATE NOT NULL DEFAULT CURRENT_DATE,
    notes         TEXT,
    created_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invoices_proposal ON invoices(proposal_id);
CREATE INDEX IF NOT EXISTS idx_invoices_lead ON invoices(lead_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_invoices_updated') THEN
    CREATE TRIGGER trg_invoices_updated
      BEFORE UPDATE ON invoices
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'proposals_invoice_id_fkey'
  ) THEN
    ALTER TABLE proposals
      ADD CONSTRAINT proposals_invoice_id_fkey
      FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE SET NULL;
  END IF;
END $$;
