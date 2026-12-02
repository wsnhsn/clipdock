# ClipDock — Technology

Version 2.0 · 21 November 2026. Implementation baseline. Product: [PRD](PRD.md); UI: [DESIGN](DESIGN.md); system: [ARCHITECTURE](ARCHITECTURE.md); progress: [IMPLEMENTATION_PLAN](IMPLEMENTATION_PLAN.md).

## Runtime and dependencies

| Area                | Implementation                                                                   | Reason                                                                                       |
| ------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Framework           | Next.js 16.4.6, App Router, Node runtime                                         | UI, server pages, API and CSP in one application                                             |
| UI                  | React 19.3.1, TypeScript strict                                                  | Typed contracts and reusable components                                                      |
| Styling             | Tailwind CSS 4 and semantic CSS tokens                                           | Responsive design and light/dark themes                                                      |
| UI primitives       | Owned-source shadcn Button pattern, Radix Slot/Switch, CVA, clsx, tailwind-merge | Custom visual language with accessible primitive behavior                                    |
| Icons               | Lucide React                                                                     | Consistent icons with accessible labels                                                      |
| Production database | Supabase PostgreSQL                                                              | Atomic retrieval, uniqueness, shared rate limits, RLS and Cron                               |
| Local database      | Explicitly selected PGlite 0.5.x                                                 | Embedded PostgreSQL for local implementation without a Docker daemon; same migration/RPC SQL |
| Database access     | Supabase JS, server only                                                         | HTTPS RPC with no client database key or direct table access                                 |
| Validation          | Zod 4                                                                            | Strict input schemas, environment and shared client validation                               |
| Cryptography        | node:crypto                                                                      | AES-256-GCM, independent HMAC keys, random 256-bit sender tokens with SHA-256 hashes         |
| Code generation     | Nano ID custom alphabet                                                          | Cryptographically random 12-character code, 32-character alphabet                            |
| Network identity    | ipaddr.js                                                                        | Canonical IPv4, IPv4-mapped IPv6, IPv6 /64 grouping                                          |
| Code preview        | highlight.js core and allowlisted grammars                                       | Escaped highlighted output; original string copied                                           |
| Theme               | next-themes                                                                      | System preference, manual override, nonce support                                            |
| Verification        | Vitest                                                                           | Real SQL integration and configuration tests                                                 |
| Tooling             | npm lockfile, ESLint, Prettier                                                   | Reproducible installs, consistent readable source                                            |

`package-lock.json` pins resolved versions. The package declares Node >=24; recorded workstation verification used Node 26.13, not a full Node-version compatibility matrix. Run the dependency advisory check when updating dependencies. Its result covers reported advisories at the time of the check and does not establish the absence of vulnerabilities.

## Boundaries

Server pages own static guide content. Client components own transfer state, clipboard APIs, theme and syntax preview. Native Node Route Handlers are the only browser-to-database boundary. Secrets, crypto, repositories, environment and service modules use `server-only` imports. Browser code never imports a Supabase credential.

Use ordinary same-origin fetch with no mutation retries. No Redux, Redis, Supabase Auth, realtime, uploads, analytics, service worker or persistent content cache is required. QR is removed per the user. Local PostgreSQL is explicitly enabled, never selected as a fallback after Supabase fails, and forbidden by runtime validation in production.

## Environment

See `.env.example` and [README](../README.md). Required runtime values:

- `APP_ORIGIN`: exact scheme/host/port, HTTPS in production.
- `CLIP_STORAGE`: `supabase` (default) or local-only `pglite`.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: required for Supabase; server-only.
- `CLIP_ENCRYPTION_KEYS`: JSON key ID → 32-byte base64 AES key; `CLIP_ACTIVE_KEY_ID` must exist.
- `CODE_HASH_KEY` and `RATE_LIMIT_HASH_KEY`: independent base64 keys of at least 32 bytes; different from AES keys.
- `TRUSTED_IP_HEADER`: one IP header overwritten by the trusted hosting proxy; mandatory in production.
- `CLIP_LOCAL_DATA_DIR`: optional local PostgreSQL directory; one server process per directory.

Startup instrumentation validates configuration without logging values. Local setup creates ignored `.env.local` with random independent keys, and initializes `.data/postgres` before traffic. Production build does not need live credentials; production startup does.

## Hosting and operations

Deploy to a Next.js Node-compatible host close to the Supabase region. No static export. Public release requires HTTPS, a verified IP forwarding contract, separate staging/production Supabase projects, secure environment injection, body-log suppression, cleanup monitoring, and provider backup/retention review. The local filesystem is never a production data store. No Site registration or public deployment is part of this repository implementation.

Font: local Arial Rounded MT Bold with bundled OFL-licensed Nunito 700/800 fallback; proprietary font files are not distributed. Logo and mascot are local user-provided assets. Clipboard/native share outside localhost require an appropriate secure context and browser support.

## Commands and references

Scripts: `dev`, `build`, `start`, `setup:local`, `typecheck`, `lint`, `test`, `test:integration`, `format`, `format:check`. See implementation status for actual test evidence and remaining staging work.

Primary references: [Next.js installation](https://nextjs.org/docs/app/getting-started/installation), installed `node_modules/next/dist/docs/` guides for CSP, proxy, instrumentation and Route Handlers, [shadcn Tailwind 4](https://ui.shadcn.com/docs/tailwind-v4), [Supabase functions](https://supabase.com/docs/guides/database/functions), [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security). Registry versions were checked during setup on 21 November 2026.
