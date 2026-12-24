-- Tables the platform bridge modules (lib/shipsite-auth.mjs) and the shared
-- fulfillment path (backend/api.mjs fulfillStripeEvent) read and write.
-- Created here so the schema exists before first use; the auth module also
-- runs its own CREATE TABLE IF NOT EXISTS, so both orders are safe.

CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_auth_identities (
  sub TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  name TEXT,
  picture TEXT,
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL
);

-- Stripe event-id dedupe shared by /api/pay/webhook and the platform relay
-- (/api/pay/relay), on top of grantPlan's per-checkout-session idempotency.
CREATE TABLE IF NOT EXISTS shipsite_fulfilled_events (
  event_id TEXT PRIMARY KEY,
  fulfilled_at_ms INTEGER NOT NULL
);
