# ClipDock — Implementation plan and status

Version 2.0 · 21 November 2026. Requirements: [PRD](PRD.md); visual source: [DESIGN](DESIGN.md); system: [ARCHITECTURE](ARCHITECTURE.md); dependencies: [TECH_STACK](TECH_STACK.md).

## Authorized scope

The user authorized implementation based on the existing documentation and latest FigCraft. Work is in `C:/Project/clipdock`. The single FigCraft document and original assets are retained. QR is retired; English UI, welcome, image logo and bold rounded typography are required. This is local repository implementation, not a public deployment request.

## Completed implementation

Sender controls extension completed: documented first; added an additive PostgreSQL migration and local ordered migration support; implemented token-only delete service/API with guarded rate limit, receipt countdown, confirmation and terminal states. Verified authorization, races, custom-code reuse, UI confirmation/cancellation, deletion failure and timer expiry using real local PostgreSQL/browser tests. Hosted Supabase rollout remains a separate configuration task.

- [x] Reconcile documents before coding, reflecting the latest approved visual direction and removed QR.
- [x] Next.js App Router, React, TypeScript strict, Tailwind, owned-source shadcn Button and Radix Switch.
- [x] Logo/mascot assets, welcome, responsive send/receive, light/dark/system themes, help and privacy.
- [x] Integrate the full How it works guide and FAQ below both transfer workspaces; remove the header help link, preserve in-page drafts, and redirect the old help route to the shared section.
- [x] Shared strict schemas, byte limits, custom-code normalization, URL and language allowlists.
- [x] Ciphertext-only database envelopes, independent HMAC keys, AES-GCM authenticated metadata.
- [x] Executable PostgreSQL tables, constraints, indexes, RLS/grants, limiter and lifecycle RPCs.
- [x] Supabase server adapter; explicit development-only PostgreSQL adapter using identical SQL.
- [x] Atomic one-time retrieval, reusable content, database-clock expiry checks, custom conflicts, automatic-code collision retries.
- [x] Origin/media/body guards, no-store responses, safe DTOs, nonce CSP, trusted-IP contract enforcement.
- [x] Real API-integrated forms, truthful receipt/result states, pending/validation/unavailable/conflict/rate-limit/service/uncertain-network handling.
- [x] Copy/Paste with manual fallback, safe snippet highlighting, share links, native-share cancellation/fallback.
- [x] Client-only fragment parsing and removal, explicit retrieval, same-tab new-link support, no automatic mutation retry.
- [x] Setup instructions, independent random local keys, production configuration, cleanup/rotation/restore guidance.

## Verification record

Plain-English review on 21 November 2026: reviewed welcome, Send/Receive forms and results, sender countdown/deletion, guide/Good to know, privacy page/dialog, theme labels, validation, errors and copy/paste/share fallbacks. Replaced public implementation jargon with everyday descriptions; retained the limits on who can read content, lost one-time content, received copies, backups and hosting/browser records. Visible labels now include Link, Receive once, Preview code, Match device and Time left; the size meter shows percentage used. Internal contracts and security rules are unchanged. **27 backend/configuration tests and 16 Chrome end-to-end tests passed; ESLint, TypeScript, formatting and production build passed.** Shortened Receive warning to preserve desktop action alignment. Desktop privacy and mobile form screenshots were inspected. This is a local implementation/copy review, not verification of a hosted deployment.

Sender controls verification on 21 November 2026: **27 backend/configuration tests passed**, including migration of an existing schema without losing its content, hashed-token authorization, token separation from recipient responses, old-token/custom-code reuse, expiry, delete/retrieve races, SQL grants and rate limits. **16 Chrome end-to-end tests passed** for the full application; a subsequent targeted sender-controls test passed after a visual hover-contrast adjustment, covering desktop dark/mobile light confirmation and cancellation. **ESLint, TypeScript and production build passed**. Local PostgreSQL and emulated Chrome viewports were used; remote Supabase, provider backup retention and physical devices were not verified. Local development server was reloaded to activate the new API and migration.

After fixing resized-editor action overlap on 21 November 2026: **2 targeted Chrome end-to-end tests passed** covering responsive desktop/mobile layout and editor resizing. Regression checks resize the editor to 340px and 1500px, verify the action stays below expiry/one-time settings at the start, middle and end of panel scrolling, and exercise the expiry selector. Desktop panel height was adjusted to preserve Send/Receive alignment at the checked sizes. **ESLint passed**.

After the spacing/header refinement on 21 November 2026: **4 targeted Chrome end-to-end tests passed** for responsive layout, pinned desktop/mobile headers and theme controls while scrolled, privacy dialogs, editor resize bounds and mobile accessibility. **ESLint passed**. Increased spacing between welcome sections and between the workspace, guide steps and FAQ; header backgrounds remain opaque and section anchors clear the header.

After integrating the guide beneath Send/Receive on 21 November 2026: **13 local Chrome end-to-end tests passed**, including responsive workspace/guide layout, the old help redirect, draft preservation while reading, privacy dialogs and real local transfers. **TypeScript and ESLint passed**. Desktop and mobile screenshots were inspected. These checks use local PostgreSQL and browser-emulated sizes; no production build or hosted Supabase verification was performed for this navigation change.

Initial implementation verification recorded on 21 November 2026: **21 backend/configuration tests passed** (`tests/integration.test.ts`, `tests/env.test.ts`), **10 Chrome end-to-end tests passed**, and the **production build passed**. These counts describe that earlier snapshot; UI tests and copy have since changed. Strict typecheck and ESLint were also run. Subsequent viewport/mobile checks cover specified browser-emulated sizes, not every physical device. Tests use local embedded PostgreSQL, not a configured remote Supabase project.

| Check                  | Evidence and limits                                                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| TypeScript / ESLint    | Strict compile and framework hooks/accessibility rules                                                                                                       |
| PostgreSQL integration | Isolated real PGlite PostgreSQL, same migration/RPCs, no mocked store                                                                                        |
| Content fidelity       | Unicode, indentation, LF/CRLF preserved by API; OS clipboard can normalize line endings                                                                      |
| One-time race          | Two concurrent service requests, exactly one success; hosted lock-wait timing still needs staging                                                            |
| Expiry and reuse       | SQL fixtures for expired rows, cleanup and code reuse; all TTL choices                                                                                       |
| Custom conflict        | Concurrent requests never overwrite active content                                                                                                           |
| Crypto                 | Ciphertext-only rows; fresh nonce; tampered tag/ciphertext/metadata rejected                                                                                 |
| Validation and guards  | Code boundaries, unknown fields, unsafe URLs, kind/language consistency, UTF-8 limits, oversized escaped JSON, wrong origins/media/methods                   |
| Limiter                | SQL limits 20/60, failed attempts counted, spoofed forwarding ignored in local mode                                                                          |
| Permissions            | Local PostgreSQL anon/authenticated privileges denied; actual Supabase gateway remains unverified                                                            |
| Browser                | Chrome cross-context transfer, no GET consumption, text/URL/code, exact copy input, repeated retrieval, draft preservation, mobile/theme, clipboard fallback |
| Share and service UI   | Native-share cancellation, fallback real link, service failure and rate-limit countdown                                                                      |
| Accessibility          | Automated axe serious/critical check at mobile; manual assistive technology and device matrix remain open                                                    |
| Production build       | Bundle/type build only, not a live Supabase production test                                                                                                  |

## Copy review — 21 November 2026

Reviewed UI, help/privacy notes, README and product/technical documents against the application source and SQL. Replaced unqualified deletion wording with active-table removal, distinguished native-share handoff from delivery, scoped persistence claims to application writes, removed the unsupported comparison between random and all custom codes, and clarified that HTTP(S) validation does not assess destination safety. The shared privacy notes describe unencrypted metadata, server decryption, backup/provider retention and recipient/device copies. Corrected the outdated PRD status. This is a source/copy review, not an independent security audit or production certification.

Checks run after the copy changes on 21 November 2026: **21 local backend/configuration tests passed**, **13 Chrome end-to-end tests passed**, **TypeScript and ESLint passed**. Browser coverage includes the updated share handoff/cancellation/fallback feedback, privacy dialog, transfer workflows and selected emulated viewport sizes. The production build was not rerun for this copy review; the build record above applies to the earlier snapshot. Hosting behavior, physical-device coverage and performance remain release tasks below.

## Remaining before public release

- [ ] Create separate Supabase staging/production projects and apply migration on clean hosted databases.
- [ ] Configure runtime secrets, actual HTTPS origin and verified trusted single-IP proxy header.
- [ ] Run same lifecycle/concurrency tests against hosted Supabase, including lock waits across expiry, multi-instance rate limits, gateway permissions and dependency failure.
- [ ] Enable Cron, verify cleanup success/backlog and alerting; review WAL/backups/retention policies.
- [ ] Test Safari/iOS/Android/Firefox and real cross-device HTTPS clipboard/native share.
- [ ] Review keyboard/screen reader/zoom manually and run wider accessibility audits.
- [ ] Run staging load test (target p95 API <1s at specified 20 RPS / 5 min) and mobile performance capture (LCP/CLS targets from PRD).
- [ ] Audit hosting log redaction, edge limits, quotas and security headers through actual proxy/CDN.
- [ ] Test key rotation, rollback and backup restore runbook under the chosen provider.

## Completion criteria

Local implementation is reviewable once tests/build pass. Public production readiness additionally requires every release item above. Never mark hosted Supabase, provider retention, physical-device sharing or performance tests as passed based solely on local engine or browser emulation.
