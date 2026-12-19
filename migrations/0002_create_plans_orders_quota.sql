-- Purchased plans, checkout orders and monthly download counters.
CREATE TABLE IF NOT EXISTS plans (
  user_sub TEXT PRIMARY KEY,
  tier TEXT NOT NULL,
  monthly_batch_downloads INTEGER NOT NULL,
  max_resolution_px INTEGER NOT NULL,
  period_start INTEGER NOT NULL
);

-- One row per Stripe checkout session; 'pending' until the webhook or the
-- buyer's return page verifies the payment and flips it to 'granted'.
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  stripe_session_id TEXT UNIQUE,
  user_sub TEXT NOT NULL,
  tier TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_user_sub ON orders (user_sub);

-- Monthly download counters for the paid lanes (period_month = 'YYYY-MM').
CREATE TABLE IF NOT EXISTS quota_usage (
  user_sub TEXT NOT NULL,
  period_month TEXT NOT NULL,
  downloads_used INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_sub, period_month)
);
