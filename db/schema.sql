PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS appointments(
   reference TEXT PRIMARY KEY, secret_hash TEXT NOT NULL,
   doctor_id TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL, alias TEXT NOT NULL,
   status TEXT NOT NULL CHECK(status IN ('booked','cancelled','completed')) DEFAULT 'booked',
   created_at TEXT NOT NULL
 );
 CREATE UNIQUE INDEX IF NOT EXISTS unique_active_slot ON appointments(doctor_id,date,time) WHERE status!='cancelled';
 CREATE INDEX IF NOT EXISTS appointment_date ON appointments(date,time,status);
