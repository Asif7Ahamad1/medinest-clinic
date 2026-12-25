# Hosted Worker backend
Deploy worker.js as a Worker ES module. Bind the D1 database as DB. Apply schema.sql once for a new database, then portal-schema.sql and setup-nonce-schema.sql (additive migrations preserving existing appointments). Hosted API accepts CORS from the GitHub Pages origin; change FRONTEND in worker.js for a different origin. The frontend defaults to the existing deployed API on GitHub Pages, and local Node otherwise.

The existing owner-only /setup requires trusted authenticated-user headers from the hosting platform and private ADMIN_OWNER_EMAIL configuration. Setup submits a single-use nonce bound to the authenticated owner and valid for ten minutes. Do not expose /setup on a provider that does not verify and normalize those headers. For a separate deployment, implement provider-verified identity or configure an administrator verifier privately, never through a public registration route. The local Node setup uses .env and does not expose /setup.

Legacy anonymous appointment creation is disabled in production. Existing appointments can still be looked up using reference and key. LEGACY_BOOKING_ENABLED is only used by legacy integration tests.

Run `node --test hosted-api/tests/*.test.mjs`. Tests use an in-memory SQLite adapter and exercise the Worker entry point without touching public data.
