SELECT name FROM sqlite_master WHERE type='table' AND name IN ('deposits','deposit_credits','bridge_tokens');
SELECT balance FROM users LIMIT 1;
