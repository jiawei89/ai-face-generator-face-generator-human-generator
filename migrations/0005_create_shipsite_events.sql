-- Site event record: every key visitor event (page view, tool start, tool
-- result, export) that the site's measurement kit reports to the Worker at
-- POST /api/_site/events, plus the Worker's own payment events. Add-only:
-- no automatic cleanup.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT
);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred_at ON shipsite_events (occurred_at);
