# MediNest — Doctor Appointment System

**🌐 Live website:** [Open the live MediNest demo](https://asif7ahamad1.github.io/medinest-clinic/)


A responsive educational clinic-booking project by **Asif Ahamad**. It includes a public browser-based demonstration and a complete local full-stack application. All physicians and appointments are fictional; this is not a real medical service and must not be used for medical records.

## What works

- Search and filter six fictional doctors by name or specialty.
- Choose a date (tomorrow through the next 30 days), then a free 30-minute time slot.
- Book an appointment with a fictional patient alias.
- Receive a booking reference and private access key. Use both to track or cancel a booking.
- Review bookings in the admin dashboard; complete or cancel active appointments.
- SQLite's partial unique index prevents simultaneous active bookings of the same doctor's slot on the same date.
- Cancellation makes a slot available again.

## Two ways to use it

| Feature | Public GitHub Pages demo | Local full-stack app |
| --- | --- | --- |
| Frontend | HTML, CSS, modern JavaScript modules | Same interface |
| Storage | Browser localStorage (one browser, fictional data) | SQLite database on your computer |
| API | Simulated in browser | Node.js HTTP REST API |
| Admin | Open demonstration dashboard | Password-protected admin session |
| Collision prevention | Same-browser checks; Web Locks when supported | Atomic database unique index |
| Public shared bookings | No | Local only by default |

GitHub Pages only hosts static files; it does not run Node.js or SQLite. The live demo deliberately never sends entries to a shared server. The ZIP includes the actual server and schema. Do not enter real personal or medical data into either demonstration.

## Run the full-stack project locally

Requirements: **Node.js 22.13 or later** (Node 24 recommended) and a modern browser. No third-party packages or MySQL installation are required.

1. Extract the ZIP.
2. Open a terminal in the project directory and check:

   ```powershell
   node --version
   ```

3. Make your local configuration. Windows PowerShell:

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

   macOS/Linux:
   ```sh
   cp .env.example .env
   ```

4. In `.env`, set `ADMIN_PASSWORD` to your own unique password of at least 12 characters. It is blank in the template on purpose; admin access stays disabled until you configure it. Do not reuse a real account password, and never upload `.env` to GitHub.

5. Run:

   ```powershell
   npm.cmd start
   ```

   On macOS/Linux use `npm start`. Open **http://127.0.0.1:3000/**. The app creates `data/medinest.sqlite` automatically; there is no manual database setup.

Run the browser-only demo locally too by visiting http://127.0.0.1:3000/?demo. This mode uses localStorage, independent from the SQLite database.

## Project structure

```
clinic-scheduler/
├── docs/                  Static site (GitHub Pages publishing directory)
│   ├── index.html         Interface: directory, booking, tracking, admin
│   ├── styles.css         Responsive, accessible styling
│   ├── app.js             UI and transport selection
│   ├── core.js            Doctors, dates, validation and slot calculation
│   ├── demo-store.js      Browser demo persistence and booking logic
│   └── .nojekyll          Publish files unchanged
├── db/schema.sql          SQL schema and indexes
├── server.js              HTTP server, REST routes, SQLite and admin sessions
├── tests/                 API integration and browser-storage logic tests
├── package.json
├── .env.example           Safe environment variable template, not credentials
├── .gitignore             Keeps passwords and databases out of version control
└── README.md
```

## API

All write requests use JSON. The static server exposes only the frontend allowlist.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Confirm backend mode |
| GET | `/api/doctors` | Doctor catalog |
| GET | `/api/slots?doctorId=d1&date=YYYY-MM-DD` | Available times |
| POST | `/api/appointments` | Create a booking (doctorId, date, time, alias) |
| POST | `/api/appointments/lookup` | Lookup using reference and key |
| POST | `/api/appointments/cancel` | Cancel using reference and key |
| POST | `/api/admin/login` | Admin password login |
| GET | `/api/admin/appointments` | List appointments (admin only) |
| POST | `/api/admin/status` | Complete/cancel a booking (admin only) |
| POST | `/api/admin/logout` | End admin session |

The booking key is randomly generated; only its SHA-256 hash is stored in SQLite. Passwords are configured locally rather than hard-coded. For local administration, sessions use HttpOnly, SameSite cookies, a one-hour expiry, and basic login-attempt limiting. SQL parameters and the unique index protect inputs and handle slot collisions. This is a learning demo, not a production-secure health system. Real deployments require external security/privacy review, HTTPS, durable session storage, identity and authorization, backups, and healthcare compliance assessment.

## Testing

```powershell
npm.cmd test
```

On macOS/Linux use `npm test`. The tests exercise the actual HTTP API with an in-memory SQLite database and the browser demo store. They validate dates, simultaneous booking conflicts, slot release, cancellation/lookup keys, admin login/logout, malformed inputs, and denial of access to configuration.

## Publish the frontend

For a project repository on GitHub, choose **Settings → Pages → Deploy from a branch**, branch `main`, folder `/docs`, then save. The static page URL is normally `https://<username>.github.io/<repository>/`. The backend code remains available in the repository/ZIP for local running; GitHub Pages will not execute it.

## Configuration and passwords

Only `.env.example` is shipped. Create your own `.env` using the instructions above. The demo has no preset real credentials. Nothing in this repository is a real patient or clinician record.
