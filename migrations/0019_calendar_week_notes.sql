CREATE TABLE calendar_week_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  space_id INTEGER NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL CHECK (week_start GLOB '????-??-??'),
  note TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL,
  UNIQUE (space_id, week_start)
);

CREATE INDEX idx_calendar_week_notes_space_timeline
  ON calendar_week_notes(space_id, updated_at DESC, id DESC)
  WHERE note <> '';
