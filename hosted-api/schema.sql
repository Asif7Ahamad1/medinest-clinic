CREATE TABLE appointments (
 reference TEXT PRIMARY KEY,
 secret_hash TEXT NOT NULL,
 doctor_id TEXT NOT NULL,
 date TEXT NOT NULL,
 time TEXT NOT NULL,
 alias TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','cancelled','completed')),
 created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX unique_active_slot ON appointments(doctor_id,date,time) WHERE status != 'cancelled';
--> statement-breakpoint
CREATE INDEX appointment_date ON appointments(date,time,status);
--> statement-breakpoint
CREATE TABLE admin_config (id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, verifier TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE admin_sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE api_rate (bucket TEXT NOT NULL, minute INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(bucket,minute));
