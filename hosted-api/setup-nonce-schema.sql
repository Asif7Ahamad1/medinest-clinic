CREATE TABLE IF NOT EXISTS admin_setup_nonces (
 token_hash TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS admin_setup_nonce_expiry ON admin_setup_nonces(expires);
