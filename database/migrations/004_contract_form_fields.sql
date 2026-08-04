-- Contract form fields (safe to run on existing DB)
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS without_due_date BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS project_id INTEGER REFERENCES client_projects(id) ON DELETE SET NULL;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS client_mobile VARCHAR(50);
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS client_office_phone VARCHAR(50);
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS client_city VARCHAR(100);
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS client_state VARCHAR(100);
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS client_country VARCHAR(100);
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS client_postal_code VARCHAR(30);
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS client_alternate_address TEXT;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS notes TEXT;
