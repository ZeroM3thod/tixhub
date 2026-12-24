-- Cleanup: the old login-bridge to deposit.tixhub.win is removed.
-- Deposits are now forwarded to the cPanel deposit server by the main
-- website's own backend, so bridge_tokens is no longer used anywhere.
DROP TABLE IF EXISTS bridge_tokens;
DROP INDEX IF EXISTS bridge_tokens_expiry;
