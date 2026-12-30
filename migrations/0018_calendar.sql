CREATE TABLE calendar_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  space_id INTEGER NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_minutes INTEGER NOT NULL CHECK (start_minutes >= 0 AND start_minutes < 1440 AND start_minutes % 15 = 0),
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes >= 15 AND duration_minutes <= 1440 AND duration_minutes % 15 = 0 AND start_minutes + duration_minutes <= 1440),
  color TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (space_id, id)
);

CREATE TABLE calendar_task_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  space_id INTEGER NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  task_id INTEGER REFERENCES calendar_tasks(id) ON DELETE SET NULL,
  week_start TEXT NOT NULL CHECK (week_start GLOB '????-??-??'),
  task_date TEXT NOT NULL CHECK (task_date GLOB '????-??-??'),
  task_title TEXT NOT NULL,
  start_minutes INTEGER NOT NULL CHECK (start_minutes >= 0 AND start_minutes < 1440 AND start_minutes % 15 = 0),
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes >= 15 AND duration_minutes <= 1440 AND duration_minutes % 15 = 0 AND start_minutes + duration_minutes <= 1440),
  color TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  completed_at INTEGER,
  note TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL,
  UNIQUE (space_id, task_id, week_start)
);

CREATE TABLE calendar_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  space_id INTEGER NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  task_id INTEGER REFERENCES calendar_tasks(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'moved', 'resized', 'deleted', 'completed', 'uncompleted', 'note_updated')),
  task_title TEXT NOT NULL,
  task_date TEXT NOT NULL CHECK (task_date GLOB '????-??-??'),
  summary TEXT NOT NULL,
  details_json TEXT NOT NULL CHECK (json_valid(details_json)),
  created_at INTEGER NOT NULL
);

CREATE INDEX idx_calendar_tasks_space_weekday ON calendar_tasks(space_id, weekday, start_minutes);
CREATE INDEX idx_calendar_task_entries_space_week ON calendar_task_entries(space_id, week_start, task_id);
CREATE INDEX idx_calendar_task_entries_space_timeline ON calendar_task_entries(space_id, updated_at DESC, id DESC) WHERE completed = 1 OR note <> '';
CREATE INDEX idx_calendar_audit_logs_space_time ON calendar_audit_logs(space_id, created_at DESC, id DESC);

CREATE TABLE space_walkthrough_pages_new (
  space_id INTEGER NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  page TEXT NOT NULL CHECK (page IN ('calendar','nutrition','strength','cardio','sleep','finances','settings')),
  status TEXT NOT NULL CHECK (status IN ('completed','dismissed')),
  finished_at INTEGER NOT NULL,
  PRIMARY KEY (space_id, page)
);

INSERT INTO space_walkthrough_pages_new (space_id, page, status, finished_at)
SELECT space_id, page, status, finished_at FROM space_walkthrough_pages;

DROP TABLE space_walkthrough_pages;
ALTER TABLE space_walkthrough_pages_new RENAME TO space_walkthrough_pages;
