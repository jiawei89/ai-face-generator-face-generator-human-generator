-- Google sign-in sessions: one row per signed-in browser; the cookie holds
-- the row's id. Re-signed-in accounts replace their older rows.
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  google_sub TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_google_sub ON sessions (google_sub);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at);
