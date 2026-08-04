ALTER TABLE proposals
  ADD COLUMN IF NOT EXISTS public_token UUID NOT NULL DEFAULT uuid_generate_v4();

CREATE UNIQUE INDEX IF NOT EXISTS idx_proposals_public_token ON proposals(public_token);
