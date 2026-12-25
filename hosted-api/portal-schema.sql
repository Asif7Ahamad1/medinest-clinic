CREATE TABLE IF NOT EXISTS portal_users (
 id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('patient','doctor')),
 name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
 salt TEXT NOT NULL, verifier TEXT NOT NULL,
 specialty TEXT NOT NULL DEFAULT '', approval TEXT NOT NULL CHECK(approval IN ('pending','approved','rejected')),
 created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS portal_doctors ON portal_users(role,approval,name);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS portal_sessions (
 token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES portal_users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS portal_session_expiry ON portal_sessions(expires);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS portal_requests (
 id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES portal_users(id),
 doctor_id TEXT NOT NULL REFERENCES portal_users(id), date TEXT NOT NULL, time TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('pending','accepted','completed','rejected','cancelled')),
 created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS portal_unique_slot ON portal_requests(doctor_id,date,time) WHERE status IN ('pending','accepted','completed');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS portal_patient_requests ON portal_requests(patient_id,created_at DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS portal_doctor_requests ON portal_requests(doctor_id,created_at DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS portal_messages (
 id INTEGER PRIMARY KEY AUTOINCREMENT, request_id TEXT NOT NULL REFERENCES portal_requests(id),
 sender_id TEXT NOT NULL REFERENCES portal_users(id), text TEXT NOT NULL, created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS portal_chat ON portal_messages(request_id,id);
