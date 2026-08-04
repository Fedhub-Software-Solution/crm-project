-- Finance proposals (for leads; estimates are for clients)

CREATE TABLE IF NOT EXISTS proposals (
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

CREATE INDEX IF NOT EXISTS idx_proposals_lead ON proposals(lead_id);
CREATE INDEX IF NOT EXISTS idx_proposals_deal ON proposals(deal_id);
CREATE INDEX IF NOT EXISTS idx_proposals_date ON proposals(proposal_date);
CREATE INDEX IF NOT EXISTS idx_proposals_status ON proposals(status);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_proposals_updated') THEN
    CREATE TRIGGER trg_proposals_updated
      BEFORE UPDATE ON proposals
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;
