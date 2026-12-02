# ClipDock — Architecture

Version 2.0 · 21 November 2026. Product: [PRD](PRD.md); design: [DESIGN](DESIGN.md); dependencies: [TECH_STACK](TECH_STACK.md); evidence: [IMPLEMENTATION_PLAN](IMPLEMENTATION_PLAN.md).

## System and boundaries

```mermaid
flowchart LR
 A[Browser A: Send] -->|Same-origin JSON POST| N[Next.js Node API]
 B[Browser B: Receive] -->|Explicit JSON POST| N
 N --> G[Origin / media / streaming byte guards]
 G --> L[PostgreSQL rate-limit RPC]
 L --> V[Strict Zod domain validation]
 V --> C[Code HMAC / AES-GCM]
 C --> S[Server-only RPC adapter]
 S --> D[(Supabase PostgreSQL: production)]
 S --> P[(Explicit PGlite: development/test)]
 J[Private Cron job] --> D
```

One application, no account/session, no public listing, status probe or generic RPC proxy. The app holds drafts and results in React state and persists its theme preference, without writing content to localStorage, sessionStorage or IndexedDB. This does not control browser restoration, extensions, device memory or system clipboard history. A code is a bearer credential. API responses allowlist fields and do not return encrypted database envelopes or server keys.

`src/lib/contracts.ts`: constants, schemas, DTOs. `src/lib/server`: environment, crypto, HTTP/IP guards, service and store. `src/components/transfer`: client workspace and safe syntax preview. `src/app`: UI pages and API. `src/proxy.ts`: nonce-based CSP. `src/instrumentation.ts`: startup environment check/local initialization.

## PostgreSQL schema

Executable source: ordered SQL files in `supabase/migrations/` (initial schema and sender-controls upgrade).

`clips`: UUID id; unique 64-hex HMAC `code_hash`; base64 `ciphertext`, 12-byte decoded `nonce`, 16-byte `auth_tag`; `key_id`; `crypto_version=1`; kind text/url/code; nullable allowlisted language (required for code); content_bytes 1–65536 matching decoded ciphertext length; one_time default true; database created_at/expires_at with positive TTL ≤24 hours. Index expiry. No plaintext content, code, IP, user, preview or history fields. Kind/language/size/timestamps remain unencrypted metadata.

`rate_limit_buckets`: subject_hash (IP HMAC), action create/retrieve, minute window_start, positive attempts, expires_at. Composite primary key subject/action/window, expiry index. No raw IP storage. This identifier is pseudonymous, not an anonymity guarantee.

Both tables have RLS enabled and no anon/authenticated policies. Revoke table privileges and RPC execution from PUBLIC, anon and authenticated. Grant tables/functions to service_role. Functions use SECURITY INVOKER with empty search_path and qualified object names. Service-role bypasses RLS; protect that credential and the backend. Default function execution privileges are restricted.

## Database functions

- `consume_rate_limit(p_action,p_subject_hash)`: database-clock fixed minute window, atomic upsert, create limit 20/retrieve 60/delete 20, return allowed/retry_after. Caller cannot select the limit. Count invalid domain input and missing lookups after initial guards. Local identity is shared explicitly; production trusts only the configured overwritten single-IP header.
- `create_clip(p_row,p_ttl)`: TTL allowlist 600/1800/3600 (migration `202611210003`); delete an expired row of the same hash then insert a fresh envelope; uniqueness never overwrites active data. Database determines timestamps. Custom conflict →409; automatic collision →new random code, up to five attempts.
- `retrieve_clip(p_code_hash)`: SELECT FOR UPDATE, check actual time after lock acquisition, delete expired row and return null; if one_time, delete and return the locked envelope in the same transaction; otherwise return without deletion. Missing/expired/consumed share one unavailable response. App never performs a separate select-then-delete.
- `cleanup_expired_clips()`: bounded deletion of 1000 clips and 1000 limiter rows. The supplied `supabase/cron.sql` schedules Supabase Cron every five minutes once installed; this hosted job has not been configured or verified here. The local server calls the same function on a development timer while running. Expiry denies access independently of cleanup.

PGlite runs the same migration and functions, bootstrapping the Supabase role names locally. Explicit `CLIP_STORAGE=pglite` only, forbidden in production, one process per directory. No automatic memory/SQLite fallback. SQL permission tests are useful but do not verify hosted Supabase's API gateway or actual project role setup.

## Cryptography and keys

12-character automatic codes use Nano ID CSPRNG and `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (60 bits). Custom codes normalize trim/uppercase then match `^[A-Z0-9][A-Z0-9-]{7,31}$`.

Code lookup uses HMAC-SHA256 with a separate code key. Network identity uses a different HMAC key after canonical IP handling and IPv6 /64 grouping. Do not trust arbitrary X-Forwarded-For chains.

Content uses AES-256-GCM and a fresh 12-byte nonce per encryption. Keyring maps IDs to 32-byte AES keys. Canonical AAD is JSON array `[1,code_hash,kind,language-or-null,one_time,content_bytes,key_id]`. Decrypt verifies authentication before returning text. Expiry is database-authoritative and is not part of AAD; authorized DB administrators can modify metadata/times. TLS protects transit; the server can decrypt content, so this is not E2EE.

Startup rejects missing/invalid required configuration, missing active key, reused crypto/HMAC keys, local storage in production, a missing configured trusted-IP header name, or a non-HTTPS production origin. Checking a header name does not verify that a hosting proxy overwrites it correctly; that requires deployment validation. Configuration errors omit key values.

AES rotation: distribute expanded keyring to every instance, switch active ID, retain previous keys for maximum live TTL and backup policy. Code-HMAC rotation breaks lookup; drain existing clips before rotating. Coordinate limiter-key rotation. An app rollback cannot restore consumed data; backup restoration requires reconciling expiry and consumed content before exposure.

## HTTP contract

Same-origin JSON POST only. Exact Origin must equal APP_ORIGIN; missing/different origins are rejected. Body is measured while reading, capped at 96 KiB; decoded content is independently capped at 64 KiB UTF-8. Domain schemas reject unknown fields. URL mode accepts one whitespace-free absolute http/https URL and preserves its original string. There is no server-side URL fetch.

`POST /api/clips` accepts `{content,kind="text",language=null,customCode=null,ttlSeconds=600,oneTime=false}`. Code language required only for kind code. 201 `{data:{code,expiresAt,oneTime,kind,deleteToken}}` only after committed insert; no content echo.

`POST /api/clips/retrieve` accepts `{code}`. 200 `{data:{content,kind,language,expiresAt,oneTime}}`. One-time deletion commits before decryption/response; response loss or crypto failure can permanently lose that content. Client and server do not retry mutations automatically.

Errors: `{error:{code,message,field?,retryAfter?}}`. 400 VALIDATION_ERROR, 403 ORIGIN_NOT_ALLOWED, 404 CLIP_UNAVAILABLE, 405 METHOD_NOT_ALLOWED (+Allow POST), 409 CODE_UNAVAILABLE, 413 PAYLOAD_TOO_LARGE, 415 UNSUPPORTED_MEDIA_TYPE, 429 RATE_LIMITED (+Retry-After), 503 SERVICE_UNAVAILABLE. Generic failures exclude database diagnostics, codes and payloads. Every API response uses no-store/private and noindex.

Supabase fetches have a four-second downstream timeout per RPC and no retries. Browser mutations have a twelve-second timeout and show uncertain-delivery feedback. Initial guards need deployment-level connection/body timeouts and edge volume limits as well; per-IP database limits alone do not stop distributed abuse.

## Browser security and interaction

Routes: `/`, `/send` and `/receive` are the same workspace/guide pages (`/` renders Send). `/how-it-works` redirects to `/send#how-it-works`. Page order is How it works, the workspace, then Good to know. There is no welcome page, Privacy page or privacy modal, and no share-link action. Codes are never placed in URLs. GET returns only the page shell and never retrieves anything.

**Several clipboards under one code.** A code carries 1 to 5 clipboards (`MAX_CLIPS`), each with its own kind and language. One clipboard is stored as plain content exactly as before. Several are stored as a tagged JSON list (`encodeItems`/`decodeItems` in `contracts.ts`) inside the same encrypted payload, so the database schema is unchanged and older rows stay readable. The row's `kind`/`language` columns hold the first clipboard's values. Expiry and Receive once apply to the whole code, retrieval returns every clipboard in order, and the 64 KiB limit (`content_bytes`) applies to the combined encoded payload. `POST /api/clips` accepts `items: [{content,kind,language}]` or the flat single-clipboard shape; validation errors report a path such as `items.1.content`.

### Sender deletion and countdown extension

Migration `202611210002_sender_controls.sql` adds a nullable unique 64-hex `delete_token_hash` to clips (older clips remain retrievable but have no deletion token). New create calls generate a 32-byte base64url bearer token and store a domain-separated SHA-256 hash; plaintext token is returned once in the create DTO as `deleteToken`. Access codes and share links contain no deletion token. Retrieval RPC and public DTO omit its hash/token.

`POST /api/clips/delete` accepts strict `{deleteToken}` (43 base64url characters), applies the existing origin/JSON/body/IP guards and a database-backed delete bucket of 20/minute, and calls `delete_clip(p_delete_token_hash)`. The RPC atomically deletes only a matching unexpired row; success returns `{data:{deleted:true}}`, otherwise generic 404 Clipboard unavailable. Delete and one-time retrieval serialize through PostgreSQL row locking. Old tokens cannot delete a later reuse of the same custom code. No endpoint exposes deletion-token lookups. RPC execute and table access remain service-role only.

Local PostgreSQL applies ordered migrations using a local migration ledger, adopting the existing initial schema without erasing data. Hosted Supabase applies both SQL migrations in order before deploying the app. Existing create RPC remains compatible with older clients lacking a deletion hash. Countdown uses receipt expiry plus the device clock, updates on timer/focus/visibility, never polls or auto-retrieves, and stops in deleted/unavailable states. Browser UI cannot confirm continued availability before a server mutation.

Render text normally; code preview accepts only registered highlight.js grammars, whose generated escaped markup is the HTML insertion point. Copy passes the original string to the Clipboard API, rather than DOM/highlight text; the OS may normalize line endings. URL results require an explicit external-link action with `noopener noreferrer`; HTTP(S) validation does not assess destination safety. The app does not write clipboard/code/receipt/result to localStorage, sessionStorage or IndexedDB. This version includes no third-party analytics, replay, external font requests or QR generators; provider logging and browser/device retention require separate review.

Nonce-based script CSP, no object/embed, no framing, same-origin connect, no-referrer, nosniff, restricted permissions and production HSTS. Inline styles remain allowed for Next/Radix compatibility; unsafe-eval is development-only. Dynamic SSR is required for nonce-per-request. System font is referenced without redistribution. Clipboard permissions and native-share cancellations receive explicit fallback handling.

## Release boundary

Current implementation can be tested end-to-end on local PostgreSQL. Public deployment requires Supabase project credentials, actual Supabase permission/RPC tests, a verified hosting IP contract, separate environments, Cron monitoring, backup-policy review, HTTPS and quotas. Test real Safari/iOS/Android clipboard/native sharing and load/performance in staging. Record evidence rather than treating build success as production approval.
