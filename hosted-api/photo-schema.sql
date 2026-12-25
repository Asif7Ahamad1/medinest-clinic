-- Additive migration. Apply once after portal-schema.sql.
CREATE TABLE IF NOT EXISTS portal_avatars (
 user_id TEXT PRIMARY KEY REFERENCES portal_users(id) ON DELETE CASCADE,
 photo TEXT NOT NULL CHECK(length(photo)<=22000),
 updated_at TEXT NOT NULL
);
ALTER TABLE portal_messages ADD COLUMN photo TEXT NOT NULL DEFAULT '' CHECK(length(photo)<=88000);
CREATE INDEX IF NOT EXISTS portal_photo_count ON portal_messages(request_id) WHERE photo<>'';
