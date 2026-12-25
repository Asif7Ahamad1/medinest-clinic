# MediNest — Connected Care Portal

**Live website:** [Open MediNest](https://asif7ahamad1.github.io/medinest-clinic/)
**Author:** Asif Ahamad

A responsive, full-stack educational doctor appointment and messaging system. The public GitHub Pages frontend uses a deployed HTTPS Cloudflare Worker with a shared D1 database. The complete project also runs locally in Node.js with SQLite and no third-party package installation.

> **Demo only:** use fictional display names, email addresses and chat messages. Not suitable for real patients, clinical records or emergencies. Doctor qualification and email ownership must be verified by a real provider before any clinical launch; this project is not independently security-audited or certified healthcare software.

## Role workflows

| Role | Workflow |
| --- | --- |
| Patient | Register with email and a unique password, sign in, select an approved doctor, book an available date/slot, track requests, chat privately with the assigned doctor, cancel active requests. |
| Doctor | Register with email, name, specialty and unique password; await administrator approval. After approval, see **only your assigned** patient requests, accept/decline/complete requests and respond in the appointment chat. |
| Administrator | Owner-controlled password (no public admin registration); review all accounts, approve/suspend doctors, see all requests, read conversations, manage statuses, review previous reference-based bookings. |

Patients and doctors can upload their own compact profile photo and attach up to 20 images per appointment conversation. Images are re-encoded as JPEG in the browser (profile maximum 16 KiB/192px, chat maximum 64 KiB/640px), validate dimensions and size server-side, and are only visible to authorized users. Do not upload medical or identity documents. Chat refreshes adaptively (5–30 seconds) while a conversation is open and visible, slows down when idle, fetches only new messages, and stops when hidden. No external emails are sent; doctors' email addresses are stored privately for account login and administrator review. No real physicians are pre-created. This prevents false representation, and gives the owner control over which demo doctors patients can see.

### Hosted administrator and database

The backend now runs on the project owner’s independent Cloudflare Workers Free account with its own D1 database, medinest-db. [API health](https://medinest-api.hosted-api.workers.dev/api/health). Use your existing administrator password in MediNest. Public administrator setup/reset is disabled; an owner can reset the salted verifier through the Cloudflare D1 console or the private procedure in hosted-api/README.md. Never share or commit a password, token, or database dump.

### Local setup (Windows/macOS/Linux)

Requires Node.js 22.13+ (Node 24 recommended). Extract the complete ZIP and open a terminal in the folder.

Windows PowerShell:
```powershell
Copy-Item .env.example .env
notepad .env
npm.cmd start
```

macOS/Linux:
```sh
cp .env.example .env
# edit .env with a unique test ADMIN_PASSWORD (minimum 12 characters)
npm start
```

Set `ADMIN_PASSWORD` privately in `.env` before starting. If unset, administrator sign-in is disabled. Open **http://127.0.0.1:3000/**. SQLite database and tables are created automatically; no MySQL or separate setup. Register patients and doctors with fictional distinct emails; log in as admin to approve doctors. Use different browsers/private windows for each role to test chat. Accounts/sign-ins in public and local databases are independent.

Run `npm test` (Windows: `npm.cmd test`) to run integration tests. They use fresh in-memory databases, not the public database.

## Project structure

```
clinic-scheduler/
├── docs/                 GitHub Pages frontend
│   ├── index.html         Accessible role selection, sign-in, registration
│   ├── portal.css         Responsive teal/blue interface
│   ├── portal.js          Role dashboards, appointments, polling chat
│   ├── app.js/core.js/demo-store.js/styles.css  Legacy educational modules
│   └── .nojekyll
├── hosted-api/
│   ├── worker.js          Portable Worker REST routes, auth and authorization
│   ├── wrangler.toml.example  Cloudflare deployment configuration template
│   ├── create-admin-reset.mjs  Generates private hashed password reset SQL
│   ├── schema.sql         Original bookings and admin schema
│   ├── portal-schema.sql  User, session, request, message tables/indexes
│   ├── setup-nonce-schema.sql  Single-use owner setup form tokens
│   ├── photo-schema.sql   Additive profile/chat image migration
│   ├── security-schema.sql  MFA and bounded security audit
│   └── tests/             Hosted API integration and security tests
├── db/schema.sql          Local SQLite legacy schema
├── portal-local.js        SQLite-to-D1 adapter; identical portal logic locally
├── server.js              Node HTTP server + local SQLite entry point
├── tests/                 Automated local and legacy tests
├── .env.example           Configuration template only; no real credentials
├── .gitignore
└── package.json
```

## API overview

All portal endpoints are under `/api/portal/`. GET reads, POST performs writes, JSON only. Expiring bearer tokens identify the user; the server loads role/approval from the database for every authorized request.

| Route | Purpose |
|---|---|
| POST register / login | Register or sign in to a patient/doctor account |
| POST admin-login | Authenticate existing administrator only |
| GET me / POST logout | Current account and session revocation |
| GET doctors / slots | Approved doctors and available time slots (patient) |
| GET / POST requests | Role-filtered listing and patient appointment creation |
| POST status | Role-allowed status transition |
| GET / POST messages | Request-bound authenticated chat including compact images |
| GET / POST profile-photo | Authorized profile picture viewing, replacement and removal |
| GET accounts / POST approve | Administrator-only review and doctor approval |
| POST delete-account | Password-confirmed deletion of unused demo account |
| GET /api/admin/appointments | Administrator-only previous bookings |
| POST /api/appointments/lookup | Existing legacy booking using private key |

## Security implementation and limits

### Version 2.3 security upgrade

- Optional authenticator-based two-factor authentication for every role, including the administrator. Start in Account (or Admin > Security). The server encrypts TOTP secrets with a dedicated AES-GCM Worker secret, rejects replayed codes, and stores only hashes of one-use recovery codes. Enable MFA especially for admin. No default OTP or recovery code exists.
- Admin Security shows recent authentication and doctor-approval events, 60-minute signup/login attempts, daily registration counters, and rate-limit alerts. Events use only pseudonymous account IDs, outcome and time, never credentials, email, chat or photo content. The audit table is capped at 1,000 entries and 30 days.
- Registration submissions: 10 per IP/network per UTC day, 100 website-wide per UTC day; minute and hourly limits still apply. Limits prevent excessive work but cannot guarantee availability during a distributed denial-of-service attack.
- Browser Content Security Policy, restricted CORS, secure API headers, parameterized database queries, server-enforced role ownership, JPEG metadata stripping and constrained photo sizes.
- D1 Free includes 7-day point-in-time recovery (Time Travel). See SECURITY.md for backup and restore guidance. This project has not undergone a professional security audit.
- Email ownership verification is not currently configured because general-purpose email delivery needs a separate provider. Doctor credentials must be verified separately by an administrator before any actual medical deployment.


- No public administrator registration; administrator secret is managed privately by the owner.
- Role and approval are fetched server-side. Patient/doctor IDs come from authenticated sessions, not client claims. Attempts to view or send another patient's messages return a generic not-found response.
- Passwords are salted PBKDF2-SHA256 (100,000 iterations, the current hosted Worker API cap). Require 12–128 characters and use unique, high-entropy passwords. Tokens have 256 bits of CSPRNG entropy; only SHA-256 token hashes are stored, with expiry and logout revocation.
- Login attempt rate limits per account, IP and global minute, with additional hourly account limits shared across admin login routes. Limited registration and write requests, bounded JSON and chat length. Generic authentication errors. SQL parameter binding, atomic uniqueness, constrained state transitions, restricted CORS, no secrets in public source, text-only rendering of user content.
- No real prescription or medical records, no medical advice, no verified-email claim, no payments. Production needs identity/email verification, MFA, credential verification, abuse monitoring, password-reset/recovery, backups and retention policies, independent penetration/privacy review and appropriate healthcare compliance assessment. Free hosting capacity and availability are not guaranteed.
- Do not expose the local Node server to the Internet without HTTPS and further deployment review.

## Database relationships

`portal_users` (doctor/patient accounts) → `portal_sessions` (1:N)
`portal_users` patient + doctor → `portal_requests` (1:N each)
`portal_requests` → `portal_messages` (1:N); `portal_users` sender → messages (1:N)
The partial unique index prevents two active appointments from reserving the same doctor/date/time.

## Deployment

GitHub Pages serves the `docs/` folder from main branch. Backend must be separately deployed with D1; Pages does not execute server code. Existing live backend selection is in `docs/portal.js`. See hosted-api/README.md for migration and deployment instructions.
