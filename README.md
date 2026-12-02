# ClipDock

Move text, links, and code between devices with a temporary code. No account needed.

Next.js App Router · TypeScript · Tailwind CSS · shadcn-style Radix primitives · Supabase PostgreSQL. The interface follows the approved `design/ClipDock-UIUX.figcraft`: English copy, image logo, rounded bold type, yellow/cyan accents, outlined cards, and the ClipDock mascot. QR is intentionally excluded.

## Run locally

Use Node **24 LTS or newer** (this workspace was tested on Node 26.13). On Windows PowerShell use `npm.cmd` if execution policy blocks `npm.ps1`.

```sh
npm ci
npm run setup:local
npm run dev
```

Open **http://localhost:3000**. `/` opens the Send page. A second browser context can receive the content with its access code on `/receive`. Creating and retrieving are real API/database operations.

`setup:local` creates an **ignored** `.env.local` with independent random keys and explicitly selects `CLIP_STORAGE=pglite`. PGlite is embedded PostgreSQL and executes the migration and functions intended for Supabase. Its database is in ignored `.data/postgres`: clipboard content is encrypted before storage, while metadata remains unencrypted. First startup initializes PostgreSQL before accepting traffic and can take several seconds. There is no silent fallback from Supabase. PGlite is forbidden in production and supports one application process per data directory. Do not run two dev servers against the same directory.

To test another local origin/port, update `APP_ORIGIN` to the exact origin and restart. For LAN access, use the computer's LAN address as `APP_ORIGIN`; both devices must use that origin. Clipboard read/write and native sharing depend on browser support and usually require HTTPS outside localhost. The UI provides manual paste/copy instructions. After sending, the receipt and the sent content are kept in that tab's sessionStorage so they survive a refresh, and are removed when the clipboard expires, is deleted or Send another is chosen. ClipDock writes nothing else to localStorage, sessionStorage or IndexedDB; browser/device retention and system clipboard copies are outside that application behavior.

## Deploy with Coolify (no external database)

ClipDock can keep clips on the server's own disk, so Coolify only has to run the app.

1. Create the keys: `npm run keys` and copy the four lines it prints.
2. In Coolify, add the project from your Git repository and choose **Docker Compose** (uses `docker-compose.yml`) or **Dockerfile**.
3. Set environment variables: `APP_ORIGIN` (your https domain, no path), `CLIP_ENCRYPTION_KEYS`, `CLIP_ACTIVE_KEY_ID`, `CODE_HASH_KEY`, `RATE_LIMIT_HASH_KEY`, and `TRUSTED_IP_HEADER` (`x-real-ip` behind Coolify's Traefik, `cf-connecting-ip` behind Cloudflare).
4. With the Dockerfile build pack, add a **persistent storage** volume mounted at `/data`. The compose file already declares the `clipdock-data` volume. Without a volume every deploy erases all clips.
5. Point your domain at port `3000` and keep a single instance. Do not scale to several replicas, because the embedded database is not shared.
   The image sets `CLIP_STORAGE=pglite`, `ALLOW_LOCAL_STORAGE=true` and `CLIP_LOCAL_DATA_DIR=/data/postgres`. Back up the volume if you need to keep clips across a server loss; expired clips are cleaned up automatically every five minutes.

## Supabase setup

1. Create a dedicated Supabase project for ClipDock (separate staging and production).
2. Apply all files in `supabase/migrations/` in filename order using the SQL Editor or Supabase CLI. The initial migration creates tables and secured RPCs; `202611210002_sender_controls.sql` adds hashed deletion tokens and sender deletion. Existing projects apply the second migration before deploying the updated app. Local PGlite applies ordered migrations automatically and adopts existing data without resetting it.
3. Enable Supabase Cron (`pg_cron`), then run `supabase/cron.sql` once. Verify the `clipdock-cleanup` job succeeds. It deletes up to 1,000 expired clips and limiter buckets per run, every five minutes. Expiry is enforced on retrieval independently of cleanup.
4. Set the server environment from `.env.example`: `CLIP_STORAGE=supabase`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_ORIGIN`, AES keyring/active key, and two independent HMAC keys. All AES keys must be exactly 32 random bytes encoded as base64; each HMAC key at least 32 bytes. Use a secret manager for production. Never use `NEXT_PUBLIC_` for these values.
5. Configure `TRUSTED_IP_HEADER` to **one canonical IP header overwritten by your own trusted proxy**, never a client-supplied or appended header. The server rejects comma-separated chains and missing IPs. Normalize IPv4-mapped IPv6 and group IPv6 by /64. Do not expose the Node server around the proxy. Confirm the hosting provider's documented contract before choosing a header.
6. Use an HTTPS `APP_ORIGIN` in production. The server refuses incomplete production configuration or local storage. All instances must have the same keyring and HMAC keys.

The Supabase adapter runs on the server; configure an HTTPS Supabase endpoint for production. The browser needs no Supabase key. The app has no account system, browser-to-database access, public listing endpoints, or realtime subscriptions. Service-role credentials bypass RLS and must remain private.

Local mode's environment must be removed/overridden before `npm start`. Do not put production values in the checked-in files. `npm run build` builds source without requiring live database credentials; runtime startup validates its actual environment.

## Checks

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

`npm test` uses an isolated temporary PostgreSQL directory and independent random secrets; it removes that directory when finished.
See [implementation status](docs/IMPLEMENTATION_PLAN.md) for recorded verification and limitations. Local permission checks use PostgreSQL roles; they do not prove Supabase gateway, grants configuration, hosting proxy behavior, backups, or production performance. Those must be verified in staging before public release.

## Behavior and security

- API preservation tests cover Unicode, indentation and LF/CRLF line endings. Content limit: 64 KiB UTF-8; JSON request limit: 96 KiB. Clipboard output also depends on the browser and OS.
- Text, absolute http/https links, and allowlisted code languages with escaped highlighted output. No code execution or URL preview fetches. Allowing HTTP(S) does not verify a destination's trustworthiness.
- 12-character cryptographically random automatic codes; custom 8–32 letter/digit/hyphen codes. Custom conflicts never overwrite active content.
- Expiry: 10 minutes (default), 30 minutes, 1 hour. Receive once is off by default in the Send form and can be turned on before sending.
- Receipt countdown uses the device clock and stops sharing at expiry; it does not poll for retrieval status. Delete clipboard requires confirmation and a separate high-entropy sender token held only in page memory. Keep the receipt page open to retain deletion controls. Deletion affects active storage; received copies and backups cannot be revoked through this action.
- One-time retrieval uses a PostgreSQL row lock and deletion in one function. The local concurrency test allows at most one successful retrieval of the same one-time row. A lost response after consumption can lose the content; the client does not retry the transfer request automatically. This does not restrict recipients from copying content.
- AES-256-GCM ciphertext with authenticated metadata; code/IP HMAC hashes use separate keys. Metadata and timestamps remain visible to database operators. This is **server-side encryption**, not E2EE.
- PostgreSQL-backed fixed-window limits: 20 creates and 60 retrievals per network identity per minute. Invalid domain input counts. Production requires a verified proxy IP contract. Local mode intentionally shares one explicit development identity.
- Same-origin JSON POSTs, streaming body-size guard, no-store API responses, no-referrer, nonce-based script CSP, no framing, and production HSTS. Inline styles remain allowed for Next/Radix compatibility; production scripts do not use unsafe-eval.
- Clipboard and native share provide explicit fallback/cancel feedback. The OS may normalize newline sequences when placing text on the system clipboard; the app passes the original content to `writeText`.
- Drafts and received results are held in React state. The app persists its theme preference, and the sender's receipt and sent content in that tab's sessionStorage until the clipboard ends; it writes no content to localStorage or IndexedDB. This is not a guarantee of erasure from browser/device memory, recovery features or system clipboard history. Sent content is stored server-side; expiry stops retrieval, while expired rows await cleanup. One-time retrieval removes the active row. Codes are never placed in URLs. GET requests do not call the retrieval mutation.

## Operations

Keep application/proxy/error-tracker body logging disabled. Never log content, access codes, keys, raw IPs, or Supabase error payloads. API responses expose generic operational failures. Monitor HTTP status aggregates, latency, cleanup job success/backlog, hosting quotas, and unexpected 429/503 volume.

Rotate AES keys by first distributing the expanded keyring to every instance, then changing the active ID. Keep old decryption keys until every related clip has expired (maximum 1 hour), accounting for backups. Rotating the code HMAC key breaks existing lookup: drain active clips before replacing it. Rotate IP hashing keys consistently across instances.

Deploy compatible migrations before application updates. App rollback does not restore consumed clips. If restoring a backup, reconcile expiry and old one-time content before exposing the restored database. Backup/WAL deletion and retention depend on the provider; do not promise immediate erasure from backups.

## Files

- `src/app`: welcome/workspace/help routes, API handlers, security proxy.
- `src/components`: transfer UI, safe syntax preview, layout, owned UI primitives.
- `src/lib/contracts.ts`: shared DTOs, validation, content/language limits.
- `src/lib/server`: configuration, crypto, service, trusted-IP/rate guards, Supabase/local RPC adapters.
- `supabase`: executable schema/RPC migration and optional Cron schedule.
- `tests`: actual PostgreSQL integration and browser workflows.
- `docs`: consistent product/design/architecture/implementation baseline.
- `public/assets`: the shared logo, mascot and side illustrations.

The system Arial Rounded font is referenced by name and **not redistributed**. On systems without it, bundled **Nunito 700/800** provides an open-source rounded fallback served from this app, with no third-party font request. Nunito's OFL license is included by `@fontsource/nunito`.
