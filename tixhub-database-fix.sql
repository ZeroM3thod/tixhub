-- ============================================================================
--  TixHub DATABASE FIX — ONE FILE, RUN ONCE
--  (tixhub-database-fix.sql)
--
--  WHAT THIS FIXES
--  ---------------
--  1. The /deposit page error:
--       "সার্ভারের ডাটাবেস এখনো প্রস্তুত নয় (D1 মাইগ্রেশন বাকি আছে),
--        কিছুক্ষণ পরে আবার চেষ্টা করুন"
--  2. The cPanel deposit server callbacks: verified payments arrive at
--     /api/callbacks/deposit and credit users.balance exactly once via the
--     deposit_credits table (both tables are created below).
--  3. Removes the old bridge_tokens table (the deposit login bridge is no
--     longer used — the main site backend forwards deposits to the cPanel
--     deposit server itself).
--
--  WHERE TO RUN IT
--  ---------------
--  Cloudflare dashboard -> Storage & Databases -> D1 -> SQL Console ->
--  pick database  tixhub-db  -> paste this WHOLE file -> Run.
--
--  IS IT SAFE TO RE-RUN?  YES.
--  -------------------------------
--  Every CREATE TABLE / CREATE INDEX uses IF NOT EXISTS, so running it
--  twice is harmless. The three ALTER TABLE lines at STEP 3 are the only
--  ones that can fail with  "duplicate column name: ..."  — that error
--  simply means that column ALREADY exists, so it is safe to ignore.
--  If you see that error, delete (or comment out) that one line, run the
--  file again, and confirm STEP 4 returns results.
-- ============================================================================


-- ---------------------------------------------------------------------------
-- STEP 1 — Core tables of the main website (skipped automatically if they
--          already exist — these do NOT touch your existing data)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  refer_code TEXT NOT NULL UNIQUE,
  referred_by TEXT REFERENCES users(refer_code),
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS wallets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  method TEXT NOT NULL CHECK (method IN ('bKash', 'Nagad')),
  number TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, method),
  UNIQUE (user_id, number)
);
CREATE INDEX IF NOT EXISTS wallets_user_id ON wallets(user_id);


-- ---------------------------------------------------------------------------
-- STEP 2 — Payment-gateway tables (deposits + one-time credit log).
--          Skipped automatically if they already exist.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS deposits (
  morderno TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  method TEXT NOT NULL,
  amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  orderno TEXT,
  payurl TEXT,
  source TEXT NOT NULL DEFAULT 'web',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS deposits_user_id ON deposits(user_id);

-- One row per credited deposit: the PRIMARY KEY guarantees a deposit can
-- never be credited twice (callback + manual refresh at the same time, etc.)
CREATE TABLE IF NOT EXISTS deposit_credits (
  morderno TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  amount REAL NOT NULL,
  created_at INTEGER NOT NULL
);

-- The old deposit login bridge is removed — drop its tokens table if present.
DROP TABLE IF EXISTS bridge_tokens;


-- ---------------------------------------------------------------------------
-- STEP 3 — Missing columns on users.
--          If you get  "duplicate column name: balance"  (or withdraw_pin_*),
--          that column already exists — IGNORE the error / remove that line.
-- ---------------------------------------------------------------------------
ALTER TABLE users ADD COLUMN balance REAL NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN withdraw_pin_hash TEXT;
ALTER TABLE users ADD COLUMN withdraw_pin_salt TEXT;


-- ---------------------------------------------------------------------------
-- STEP 4 — VERIFY (you should see the table list and your users here;
--          balance must be 0 or more, NOT an error)
-- ---------------------------------------------------------------------------
SELECT name AS table_name FROM sqlite_master
WHERE type = 'table' AND name IN ('users','sessions','wallets','deposits','deposit_credits')
ORDER BY name;

SELECT id, name, email, balance FROM users LIMIT 5;
