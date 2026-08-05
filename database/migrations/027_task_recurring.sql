-- Recurring / extra task fields for Worksuite-style task form
ALTER TABLE project_tasks
  ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_billable BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS has_time_estimate BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_dependent BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS depends_on_task_id INTEGER REFERENCES project_tasks(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_recurring BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS repeat_interval INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS repeat_unit VARCHAR(20) NOT NULL DEFAULT 'day',
  ADD COLUMN IF NOT EXISTS repeat_cycles INTEGER,
  ADD COLUMN IF NOT EXISTS label VARCHAR(100);

CREATE INDEX IF NOT EXISTS idx_project_tasks_recurring ON project_tasks(is_recurring) WHERE is_recurring = true;
