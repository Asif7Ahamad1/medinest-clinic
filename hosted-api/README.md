# Hosted MediNest backend

The public GitHub Pages frontend uses an independently hosted HTTPS Worker API implementing the same booking/lookup/cancel/admin routes as the local Node server. Its runtime D1 binding is named DB, and schema.sql defines a partial unique index for shared appointment slots. The live frontend automatically selects the hosted API; use ?demo for browser-only localStorage.

## Setup and deployment

- Deploy worker.js as a Worker ES module in a compatible Cloudflare runtime. Bind a D1 database named DB and apply schema.sql as an ordered migration.
- For the deployed version, the API accepts CORS from the GitHub Pages origin only. The front-end URL is configured in docs/app.js.
- The owner-only administrator setup endpoint (/setup) requires the hosting platform's authenticated-user headers and a private ADMIN_OWNER_EMAIL runtime setting. Only that authenticated owner may choose or reset the admin password. Do not emulate these headers in a public proxy or expose the setup endpoint without trusted platform authentication.
- Booking data is fictional; only the high-entropy access key's SHA-256 digest is kept in D1. Admin password verification uses salted PBKDF2; short-lived admin bearer tokens are hashed before being stored. Login and write requests are rate limited globally for this teaching demo.
- No actual password, database dump, admin token, or private configuration is included in this repository.
- For an independent local deployment, use server.js with SQLite and the .env.example template instead. For a different hosted provider, configure its identity and CORS properly before exposing admin setup.

Run hosted API tests using `node --test hosted-api/tests/*.test.mjs`. These emulate asynchronous D1 operations with an in-memory SQLite database, exercising booking/cancellation, slot collisions, CORS, owner authorization and admin sessions. This is an educational demonstration, not a real patient-data system.
