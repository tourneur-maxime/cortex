/** Schéma v1 : docs/architecture.md, sections 4.1 à 4.7. */
export default `
CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  bucket TEXT NOT NULL DEFAULT 'inbox'
    CHECK (bucket IN ('inbox', 'now', 'week', 'someday', 'idea')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'dropped')),
  estimated_min INTEGER,
  actual_min REAL,
  energy_cost INTEGER CHECK (energy_cost BETWEEN 1 AND 5),
  due_at TEXT,
  recurrence_rule TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  done_at TEXT
);
CREATE INDEX idx_tasks_bucket_status ON tasks(bucket, status);
CREATE INDEX idx_tasks_done_at ON tasks(done_at);

CREATE TABLE steps (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  position INTEGER NOT NULL,
  estimated_min INTEGER,
  actual_min REAL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
  generated_by TEXT NOT NULL DEFAULT 'user' CHECK (generated_by IN ('user', 'ai')),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_steps_task ON steps(task_id, position);

CREATE TABLE captures (
  id TEXT PRIMARY KEY,
  raw TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('voice', 'keyboard', 'share', 'emergency')),
  processed INTEGER NOT NULL DEFAULT 0,
  task_id TEXT REFERENCES tasks(id),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_captures_processed ON captures(processed);

CREATE TABLE energy_logs (
  id TEXT PRIMARY KEY,
  level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 5),
  logged_at TEXT NOT NULL
);
CREATE INDEX idx_energy_logged ON energy_logs(logged_at);

CREATE TABLE memories (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('object', 'person', 'procedure', 'note')),
  content TEXT NOT NULL,
  embedding BLOB,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_memories_kind ON memories(kind);

CREATE TABLE rewards (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  cost_tasks INTEGER NOT NULL DEFAULT 3,
  progress_tasks INTEGER NOT NULL DEFAULT 0,
  claimed_at TEXT,
  week_key TEXT NOT NULL
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;
