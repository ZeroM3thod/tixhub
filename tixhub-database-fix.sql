-- ============================================================================
--  TixHub DATABASE FIX — ONE FILE, RUN ONCE
--  (tixhub-database-fix.sql)
--
--  WHAT THIS FIXES
--  ---------------
--  1. The /deposit page error shown in your screenshot:
--       "সার্ভারের ডাটাবেস এখনো প্রস্তুত নয় (D1 মাইগ্রেশন বাকি আছে),
--        কিছুক্ষণ পরে আবার চেষ্টা করুন"
--  2. The deposit server (deposit.tixhub.win) syncing the balance into the
--     main website after a successful payment (it writes into the same
--     deposits / deposit_credits / users.balance tables below).
--  3. The login bridge (bridge_tokens) that logs you into
--     deposit.tixhub.win automatically as the tixhub.win user.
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
-- STEP 2 — Payment-gateway tables (deposits, one-time credit log, login
--          bridge tokens). Skipped automatically if they already exist.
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

-- One-time login tokens used to bridge tixhub.win -> deposit.tixhub.win
CREATE TABLE IF NOT EXISTS bridge_tokens (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX IF NOT EXISTS bridge_tokens_expiry ON bridge_tokens(expires_at);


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
WHERE type = 'table' AND name IN ('users','sessions','wallets','deposits','deposit_credits','bridge_tokens')
ORDER BY name;

SELECT id, name, email, balance FROM users LIMIT 5;
