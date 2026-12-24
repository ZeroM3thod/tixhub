CREATE TABLE IF NOT EXISTS deposits (morderno TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, method TEXT NOT NULL, amount REAL NOT NULL, status TEXT NOT NULL DEFAULT 'pending', orderno TEXT, payurl TEXT, source TEXT NOT NULL DEFAULT 'web', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS deposits_user_id ON deposits(user_id);
CREATE TABLE IF NOT EXISTS deposit_credits (morderno TEXT PRIMARY KEY, user_id TEXT NOT NULL, amount REAL NOT NULL, created_at INTEGER NOT NULL);
DROP TABLE IF EXISTS bridge_tokens;
