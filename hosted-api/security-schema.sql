-- Additive, idempotent MFA and bounded security audit tables.
CREATE TABLE IF NOT EXISTS portal_mfa (
 subject TEXT PRIMARY KEY,
 encrypted_secret TEXT NOT NULL,
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 pending_expires INTEGER NOT NULL,
 last_step INTEGER NOT NULL DEFAULT -1,
 recovery_hashes TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS portal_security_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 actor_id TEXT NOT NULL,
 event TEXT NOT NULL,
 outcome TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS portal_security_event_time ON portal_security_events(created_at);
