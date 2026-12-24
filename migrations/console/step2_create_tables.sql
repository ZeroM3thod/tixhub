CREATE TABLE IF NOT EXISTS deposits (morderno TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, method TEXT NOT NULL, amount REAL NOT NULL, status TEXT NOT NULL DEFAULT 'pending', orderno TEXT, payurl TEXT, source TEXT NOT NULL DEFAULT 'web', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS deposits_user_id ON deposits(user_id);
CREATE TABLE IF NOT EXISTS deposit_credits (morderno TEXT PRIMARY KEY, user_id TEXT NOT NULL, amount REAL NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS bridge_tokens (token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL, used_at INTEGER);
CREATE INDEX IF NOT EXISTS bridge_tokens_expiry ON bridge_tokens(expires_at);
