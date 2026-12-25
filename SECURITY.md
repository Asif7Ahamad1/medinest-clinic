# MediNest security guide

MediNest is an academic portfolio system, not an independently audited clinical product. Do not store real medical records or identity documents.

## Security controls

- HTTPS, least-privilege roles, strong unique passwords, salted PBKDF2 and hashed expiring sessions. Use MFA for the administrator; authenticator secrets are AES-GCM encrypted and one-use recovery codes are hashed. Never publish MFA_ENCRYPTION_KEY.
- Account and IP throttling; no public administrator registration. Registration submissions are limited to 10 per IP per UTC day and 100 across the portal daily. Shared networks may reach the limit together. These application-level controls do not guarantee protection from distributed denial-of-service attacks or exhausted free quotas.
- Parameterized SQL, bounded JSON, role-checked records, safe text rendering, strict CSP and CORS, JPEG validation and metadata removal; no executable photo formats.
- Admin > Security shows recent events and anonymized traffic counters. Logs contain only actor IDs, event names, outcomes and timestamps. Monitor the Cloudflare Workers dashboard for request spikes, errors, or exhausted quotas.
- Email verification, automated external alerts, malware scanning and independent penetration testing require additional services/review. The application does not claim they are enabled.

## Backups and recovery

Cloudflare D1's Free plan offers seven days of Time Travel. Use the database's Time Travel tab to inspect restore points. A restore affects the whole database, so take a private backup first and do not restore without the owner's approval.

For a longer-lived owner-controlled backup, authenticate Wrangler and run:

```sh
npx wrangler d1 export medinest-db --remote --output private-backup.dump.sql
```

Keep any export encrypted and private. It can contain salted password hashes, encrypted MFA data, conversations and photos. Never add it to GitHub or share it in chat.

A Worker secret is not included in a D1 export. Preserve the existing MFA encryption key when redeploying. If it is lost, enrolled accounts require a secure identity-verification and MFA reset process. The owner-controlled reset procedure can recover the standalone administrator.

## Test and review

Run `npm test` using Node 22.13+ (24 recommended). These tests exercise role authorization, session expiry/logout, login throttling, simultaneous photos, metadata removal, two-factor enrollment/replay/recovery, denied fake administrators, and daily registration limits against fresh local databases. Use GitHub code scanning where enabled, and have a professional security review before handling real health data.

References:
- https://top10.owasp.org/2025/
- https://developers.cloudflare.com/d1/reference/time-travel/
