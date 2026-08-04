-- Work Projects module — expand client_projects + lookups/members
-- Safe to run on existing DB

ALTER TABLE client_projects ALTER COLUMN client_id DROP NOT NULL;

ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS category_id INTEGER;
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS department VARCHAR(100);
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS summary TEXT;
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS without_deadline BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS public_gantt BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS public_task_board BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS task_approval BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS currency VARCHAR(10) NOT NULL DEFAULT 'USD';
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS budget NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS hours_estimate NUMERIC(10,2);
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS progress_calc VARCHAR(50);
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS allow_manual_time BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS enable_miroboard BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS notify_client BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS file_url TEXT;
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS file_name VARCHAR(255);
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS public_token UUID NOT NULL DEFAULT uuid_generate_v4();
ALTER TABLE client_projects ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS project_categories (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS project_labels (
    id    SERIAL PRIMARY KEY,
    name  VARCHAR(100) NOT NULL UNIQUE,
    color VARCHAR(20) NOT NULL DEFAULT '#3b82f6'
);

CREATE TABLE IF NOT EXISTS project_departments (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS project_members (
    project_id INTEGER NOT NULL REFERENCES client_projects(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (project_id, user_id)
);

CREATE TABLE IF NOT EXISTS project_label_links (
    project_id INTEGER NOT NULL REFERENCES client_projects(id) ON DELETE CASCADE,
    label_id   INTEGER NOT NULL REFERENCES project_labels(id) ON DELETE CASCADE,
    PRIMARY KEY (project_id, label_id)
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'client_projects_category_id_fkey'
  ) THEN
    ALTER TABLE client_projects
      ADD CONSTRAINT client_projects_category_id_fkey
      FOREIGN KEY (category_id) REFERENCES project_categories(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_project_members_project ON project_members(project_id);
CREATE INDEX IF NOT EXISTS idx_project_label_links_project ON project_label_links(project_id);
CREATE INDEX IF NOT EXISTS idx_client_projects_status ON client_projects(status);
CREATE INDEX IF NOT EXISTS idx_client_projects_archived ON client_projects(is_archived);

INSERT INTO project_categories (name) VALUES
    ('Software'), ('Marketing'), ('Design'), ('Consulting'), ('Internal')
ON CONFLICT (name) DO NOTHING;

INSERT INTO project_labels (name, color) VALUES
    ('High Priority', '#ef4444'),
    ('Urgent', '#f97316'),
    ('Client Work', '#3b82f6'),
    ('Internal', '#8b5cf6')
ON CONFLICT (name) DO NOTHING;

INSERT INTO project_departments (name) VALUES
    ('Engineering'), ('Sales'), ('Marketing'), ('HR'), ('Finance'), ('Operations')
ON CONFLICT (name) DO NOTHING;
