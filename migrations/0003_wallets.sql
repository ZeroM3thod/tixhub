CREATE TABLE wallets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  method TEXT NOT NULL CHECK (method IN ('bKash', 'Nagad')),
  number TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, method),
  UNIQUE (user_id, number)
);

CREATE INDEX wallets_user_id ON wallets(user_id);
