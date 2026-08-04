-- Global Tasks module extras
ALTER TABLE project_tasks ALTER COLUMN project_id DROP NOT NULL;

ALTER TABLE project_tasks ADD COLUMN IF NOT EXISTS category_id INTEGER;
ALTER TABLE project_tasks ADD COLUMN IF NOT EXISTS without_due_date BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE project_tasks ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS task_categories (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'project_tasks_category_id_fkey'
  ) THEN
    ALTER TABLE project_tasks
      ADD CONSTRAINT project_tasks_category_id_fkey
      FOREIGN KEY (category_id) REFERENCES task_categories(id) ON DELETE SET NULL;
  END IF;
END $$;

INSERT INTO task_categories (name) VALUES
    ('Bug'), ('Feature'), ('Improvement'), ('Research'), ('Support')
ON CONFLICT (name) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_project_tasks_assigned ON project_tasks(assigned_to);
CREATE INDEX IF NOT EXISTS idx_project_tasks_pinned ON project_tasks(is_pinned);
