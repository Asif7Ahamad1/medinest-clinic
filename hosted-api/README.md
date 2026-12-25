# Standalone Cloudflare Worker backend

This project supports Cloudflare Workers Free and D1 without any ChatGPT subscription or separate backend server. The Worker uses the DB D1 binding. Keep your account on the Free plan. The free allowances have daily limits; users may receive temporary errors when quotas are exhausted.

## Deploy to a Cloudflare account you control

1. Sign in to Cloudflare, create a D1 database named medinest-db, and enable Workers Free.
2. In this directory copy wrangler.toml.example to wrangler.toml. Fill in your account and D1 database identifiers from Cloudflare. Never publish OAuth tokens, API tokens, database backups or secrets.
3. Authenticate the official Wrangler CLI: `npx wrangler login`.
4. For a NEW database only, run the migrations in order:
   ```sh
   npx wrangler d1 execute medinest-db --remote --file schema.sql
   npx wrangler d1 execute medinest-db --remote --file portal-schema.sql
   npx wrangler d1 execute medinest-db --remote --file setup-nonce-schema.sql
   npx wrangler d1 execute medinest-db --remote --file photo-schema.sql
   npx wrangler d1 execute medinest-db --remote --file security-schema.sql
   ```
For an existing v2.1 database, apply photo-schema.sql once and then security-schema.sql. For v2.2, apply only security-schema.sql. The latter is idempotent.

5. Configure MFA_ENCRYPTION_KEY as a private, randomly generated 32-byte hexadecimal Worker secret (64 hex characters). Never publish it or rotate it while MFA configurations exist. On Linux/macOS: `openssl rand -hex 32 | npx wrangler secret put MFA_ENCRYPTION_KEY`. For local use place a separately generated key in the private .env file. Then run `npx wrangler deploy`. The result includes the new workers.dev URL. Set the frontend API origin in docs/portal.js and publish the docs directory to GitHub Pages.
6. Check /api/health before directing live traffic to the Worker. Database schema files contain no live data.

## Reset the standalone administrator password (only if needed)

Public password reset is disabled in the standalone deployment. Owner-only database access is required. The existing administrator's hashed verifier can be migrated securely; no password needs to be disclosed. For a new database or password reset, in Windows PowerShell, from this directory:

```powershell
$secure = Read-Host "New admin password (12+ characters)" -AsSecureString
[System.Net.NetworkCredential]::new('', $secure).Password | node create-admin-reset.mjs
Remove-Variable secure
npx wrangler d1 execute medinest-db --remote --file admin-reset.dump.sql
Remove-Item admin-reset.dump.sql
```

A private salted verifier is stored in the database. Old admin sessions are revoked. The SQL file contains the verifier, so do not commit or share it. The legacy managed Sites /setup route is disabled unless its trusted identity environment is explicitly configured.

The frontend automatically uses the configured HTTPS API on GitHub Pages, or Node/SQLite on localhost. CORS allows the expected GitHub Pages origin only. Chat polling uses adaptive 5–30 second intervals and stops while hidden. The portal returns only new chat messages. Short-lived sessions and rate limits are stored in the database. Existing medical and account data must remain fictional; this is not a clinical system.

Run `node --test hosted-api/tests/*.test.mjs` from the project root to exercise the Worker in an in-memory SQLite test fixture without touching public data.
