-- Reshape shipsite_contact_messages to the site's contact contract
-- (owner-accounts.md): id "msg_" + 16 lowercase hex, path = the page the form
-- was sent from, payload = one JSON object with name, email and message,
-- created_at = an ISO timestamp. The old rows (uuid, email, message,
-- epoch-ms) carry real visitor mail, so they are migrated, not dropped.
CREATE TABLE IF NOT EXISTS shipsite_contact_messages_contract (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT
);
INSERT OR IGNORE INTO shipsite_contact_messages_contract (id, path, payload, created_at)
SELECT
  'msg_' || lower(substr(hex(id), 1, 16)),
  '/contact/',
  json_object('name', '', 'email', email, 'message', message),
  strftime('%Y-%m-%dT%H:%M:%S', created_at / 1000.0, 'unixepoch')
    || '.' || printf('%03d', created_at % 1000) || 'Z'
FROM shipsite_contact_messages;
DROP TABLE shipsite_contact_messages;
ALTER TABLE shipsite_contact_messages_contract RENAME TO shipsite_contact_messages;
