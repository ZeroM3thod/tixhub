-- Gateway deposits + balance + login bridge for the payment gateway system
ALTER TABLE users ADD COLUMN balance REAL NOT NULL DEFAULT 0;

CREATE TABLE deposits (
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
CREATE INDEX deposits_user_id ON deposits(user_id);

-- One row per credited deposit: the PRIMARY KEY guarantees a deposit can
-- never be credited twice, even if the gateway callback and a manual
-- refresh arrive at the same time.
CREATE TABLE deposit_credits (
  morderno TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  amount REAL NOT NULL,
  created_at INTEGER NOT NULL
);

-- One-time login tokens used to bridge tixhub.win -> deposit.tixhub.win
CREATE TABLE bridge_tokens (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX bridge_tokens_expiry ON bridge_tokens(expires_at);
