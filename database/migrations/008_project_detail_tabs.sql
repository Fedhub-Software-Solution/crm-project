-- Project detail tabs: members extras, files, milestones, tasks
-- Safe to run on existing DB

ALTER TABLE project_members ADD COLUMN IF NOT EXISTS hourly_rate NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE project_members ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS project_files (
    id          SERIAL PRIMARY KEY,
    project_id  INTEGER NOT NULL REFERENCES client_projects(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    file_name   VARCHAR(255) NOT NULL,
    file_url    TEXT NOT NULL,
    file_size   INTEGER,
    mime_type   VARCHAR(100),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS project_milestones (
    id          SERIAL PRIMARY KEY,
    project_id  INTEGER NOT NULL REFERENCES client_projects(id) ON DELETE CASCADE,
    title       VARCHAR(255) NOT NULL,
    due_date    DATE,
    status      VARCHAR(50) NOT NULL DEFAULT 'incomplete',
    cost        NUMERIC(14,2) NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS project_task_statuses (
    id          SERIAL PRIMARY KEY,
    project_id  INTEGER REFERENCES client_projects(id) ON DELETE CASCADE,
    name        VARCHAR(100) NOT NULL,
    color       VARCHAR(20) NOT NULL DEFAULT '#3b82f6',
    sort_order  INTEGER NOT NULL DEFAULT 0,
    is_system   BOOLEAN NOT NULL DEFAULT false,
    UNIQUE (project_id, name)
);

CREATE TABLE IF NOT EXISTS project_tasks (
    id              SERIAL PRIMARY KEY,
    project_id      INTEGER NOT NULL REFERENCES client_projects(id) ON DELETE CASCADE,
    milestone_id    INTEGER REFERENCES project_milestones(id) ON DELETE SET NULL,
    status_id       INTEGER REFERENCES project_task_statuses(id) ON DELETE SET NULL,
    code            VARCHAR(50),
    title           VARCHAR(500) NOT NULL,
    description     TEXT,
    priority        VARCHAR(30) NOT NULL DEFAULT 'Medium',
    start_date      DATE,
    due_date        DATE,
    completed_on    DATE,
    estimated_minutes INTEGER NOT NULL DEFAULT 0,
    logged_minutes  INTEGER NOT NULL DEFAULT 0,
    assigned_to     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Global default statuses (project_id NULL) for new projects to copy from
INSERT INTO project_task_statuses (project_id, name, color, sort_order, is_system)
SELECT NULL, v.name, v.color, v.sort_order, true
FROM (VALUES
    ('Incomplete', '#ef4444', 1),
    ('To Do', '#eab308', 2),
    ('Doing', '#3b82f6', 3),
    ('Completed', '#22c55e', 4),
    ('Waiting for Approval', '#a855f7', 5)
) AS v(name, color, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM project_task_statuses s
  WHERE s.project_id IS NULL AND s.name = v.name
);

CREATE INDEX IF NOT EXISTS idx_project_files_project ON project_files(project_id);
CREATE INDEX IF NOT EXISTS idx_project_milestones_project ON project_milestones(project_id);
CREATE INDEX IF NOT EXISTS idx_project_tasks_project ON project_tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_project_tasks_status ON project_tasks(status_id);
CREATE INDEX IF NOT EXISTS idx_project_task_statuses_project ON project_task_statuses(project_id);
