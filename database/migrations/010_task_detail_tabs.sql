-- Task detail tabs support
ALTER TABLE project_tasks ADD COLUMN IF NOT EXISTS parent_task_id INTEGER REFERENCES project_tasks(id) ON DELETE CASCADE;
ALTER TABLE project_tasks ADD COLUMN IF NOT EXISTS timer_started_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS task_files (
    id          SERIAL PRIMARY KEY,
    task_id     INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    file_name   VARCHAR(255) NOT NULL,
    file_url    TEXT NOT NULL,
    file_size   INTEGER,
    mime_type   VARCHAR(100),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS task_comments (
    id          SERIAL PRIMARY KEY,
    task_id     INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    message     TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS task_notes (
    id          SERIAL PRIMARY KEY,
    task_id     INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    note        TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS task_timesheets (
    id          SERIAL PRIMARY KEY,
    task_id     INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at    TIMESTAMPTZ,
    minutes     INTEGER NOT NULL DEFAULT 0,
    note        TEXT,
    is_running  BOOLEAN NOT NULL DEFAULT false,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS task_history (
    id          SERIAL PRIMARY KEY,
    task_id     INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action      VARCHAR(100) NOT NULL,
    details     TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_tasks_parent ON project_tasks(parent_task_id);
CREATE INDEX IF NOT EXISTS idx_task_files_task ON task_files(task_id);
CREATE INDEX IF NOT EXISTS idx_task_comments_task ON task_comments(task_id);
CREATE INDEX IF NOT EXISTS idx_task_notes_task ON task_notes(task_id);
CREATE INDEX IF NOT EXISTS idx_task_timesheets_task ON task_timesheets(task_id);
CREATE INDEX IF NOT EXISTS idx_task_history_task ON task_history(task_id);
