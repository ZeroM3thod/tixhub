-- Gateway deposits + balance for the payment gateway system
-- (deposits are executed by the cPanel deposit server; the main website
--  records them here and credits the user balance from its callbacks)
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
-- never be credited twice, even if the cPanel callback and a status poll
-- arrive at the same time.
CREATE TABLE deposit_credits (
  morderno TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  amount REAL NOT NULL,
  created_at INTEGER NOT NULL
);
