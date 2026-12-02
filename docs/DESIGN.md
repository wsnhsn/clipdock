# ClipDock — UI/UX Design

Version 2.0 · 21 November 2026 · Implementation baseline.

Source: the latest user-approved FigCraft design (the file is no longer kept in this repository). This replaces all earlier violet, Flying Papers and evergreen directions. Product: [PRD](PRD.md). Backend: [ARCHITECTURE](ARCHITECTURE.md). Stack: [TECH_STACK](TECH_STACK.md). Delivery: [IMPLEMENTATION_PLAN](IMPLEMENTATION_PLAN.md).

There is no privacy modal, Privacy page or “Read our privacy notes” action. The global footer shows only the centred ClipDock copyright.

On screens at least 1536px wide, `public/assets/kiri.png` and the latest portrait `public/assets/kanan.png` frame the page in the outer left and right gutters. Following the user's reference composition, both extend nearly the full viewport height with 32px top and 64px bottom clearance. Preserve their aspect ratios and align the visible illustrations toward the screen edges, accounting for the transparent canvas. Keep the main controls clear, disable pointer interaction, and hide the artwork on smaller screens. These are decorative images with empty alternative text; they must not add page scrolling.

On desktop the helper panel sits on the left of the workspace and shows a short heading, one line of copy and a large mascot (`kiri.png`). With one clipboard it matches the workspace height. With two or more it keeps its own height and sticks near the top while the page scrolls, so no empty area opens above the mascot. Below 1050px it follows the workspace.

On desktop, Send and Receive forms fill a bounded workspace in the initial viewport and align their primary buttons to the same bottom inset. Form fields retain their natural heights; expanded editors, previews, and errors scroll inside the workspace. The document scrolls to the integrated How it works guide below it.

Primary actions follow all form settings in normal flow. When an expanded editor requires internal scrolling, scroll to the action after the expiry and one-time controls; never pin the action over those controls.

Place Access code (Automatic/Custom) first below the editor, then the full-width custom input and hint (or the automatic-code hint). In the next row, place Expires in on the left and Receive once on the right. Order the one-time control as toggle followed by label, with its explanation below the label. Below 700px, stack expiry and one-time settings. The primary action remains at the bottom of the bounded desktop form, following every option in normal flow when the editor expands.

Render the one-time explanation as one continuous line on desktop: “Can be received once. The recipient can still save a copy.” Allow natural wrapping on narrow screens. Use the secondary text color and compact 1.45 line height. The reusable state reads “Can be received again until the time runs out.”

Align the center of the complete one-time text block (label and explanation together) with the toggle and the center of the expiry dropdown on desktop. Remove this vertical offset when the controls stack on mobile. Short desktop viewports use a slightly shorter initial editor to retain visible primary actions.

On mobile, Send and Receive navigation use equal-width tabs. Text, Link, Code and Paste stay on a single toolbar row with 44px touch targets. Below 360px, Paste uses its icon with an accessible label to preserve space.

The transfer landing pages hide their document scrollbar while preserving normal wheel, touch and keyboard scrolling.

## Visual system

Reference: user's portofolio project. Friendly rounded bold typography, white cards, black outlines, solid offset shadows, yellow primary actions and sky-blue supporting panels. No gradients, fake usage statistics or unsupported security badges.

| Token        | Light   | Dark    |
| ------------ | ------- | ------- |
| Background   | #F9FAFB | #111827 |
| Surface      | #FFFFFF | #202632 |
| Text         | #111111 | #F8FAFC |
| Secondary    | #475569 | #CBD5E1 |
| Border       | #1A1A1A | #94A3B8 |
| Primary      | #FACC15 | #FACC15 |
| Primary text | #111111 | #111111 |
| Helper       | #7DD3FC | #7DD3FC |
| Selected     | #E0F2FE | #303A49 |

Cards: 24px radius, 3px border, 5px solid shadow. Controls: 12–16px radius, 2px border, minimum 44px touch area. Spacing uses 4px units, panel padding 24px, columns 32–40px apart. Body 16px, labels/helpers 14px minimum; metadata 12px. Visible focus rings with offsets. Error messages have text and icons.

Typography: Arial Rounded MT Bold, then bundled Nunito 700/800 and rounded system fallbacks. The workstation has the proprietary Arial font: do not redistribute it. Nunito is self-hosted under OFL; its license is included at `public/assets/licenses/Nunito-OFL.txt`. Code/access codes use monospace. General headings use approximately 40px desktop / 30px mobile. The welcome headline uses fluid 48–72px on desktop, 44px on tablet, and 34–48px on mobile. Preserve whitespace when copying code.

Assets: header uses public/assets/logo.png (192×64 desktop, 180×60 mobile) with alt ClipDock. Decorative mascot uses public/assets/clipdock.png. Preserve transparency/aspect ratio. All product copy is English. QR is excluded.

## Routes and layout

| Route         | Purpose                                              |
| ------------- | ---------------------------------------------------- |
| /             | Same as /send                                        |
| /send         | Send workspace followed by the full guide and FAQ    |
| /receive      | Receive workspace followed by the same guide and FAQ |
| /how-it-works | Redirect to /send#how-it-works                       |

Header: image logo links home and Match device/Light/Dark theme control. It remains pinned to the top while scrolling on desktop and mobile, using an opaque themed background above page content. Keep anchor targets below it. Footer: centred ClipDock copyright only.

There is no welcome page: `/` opens the Send workspace directly.
Container max 1200px. Send/Receive pages are ordered How it works (three steps), the workspace with the helper panel, then Good to know (single-column FAQ), with a 1px divider between sections. Mobile at 360px+ uses 20px gutters and one column; the helper panel moves below the workspace. The full page scrolls naturally and the Send form grows with its clipboards. On mobile the logo/header stays sticky at the top. Preserve visible keyboard focus and anchor targets below it. Logo and theme button never overlap.

## Components and flows

Public copy policy: use plain English across Send/Receive, guide/Good to know, sender controls, validation, errors and fallbacks. Use Link instead of URL in visible controls, Receive once instead of One-time retrieval, and Preview code instead of Preview syntax. Keep internal identifiers and API contracts unchanged. Describe storage protection in everyday words while explicitly saying ClipDock can read the content for delivery, access/received-copy limits, backup retention and hosting/browser records. Explain the 64 KiB limit through a percentage meter and a plain “text is too long” message rather than binary units. Keep technical algorithm/API/storage details in engineering docs. Existing custom-code rules, the 10-minute default and all security behavior stay unchanged.

Receipt additions: show a monospace countdown (`MM:SS` or `HH:MM:SS`) alongside the absolute expiry, labeled Time left. Explain device-clock timing and possible earlier one-time retrieval; do not announce every tick to screen readers. Expiry disables sharing. Below sharing, add Delete clipboard with an inline confirmation (Delete clipboard / Keep clipboard), a warning that saved copies cannot be revoked, and a note that sender controls last only while this page stays open. Pending deletion disables conflicting actions. Success shows Clipboard deleted; a missing row shows Clipboard unavailable without claiming deletion. Terminal states clear manual-copy fallback and the deletion token and stop the countdown. Send another restores the form.

- Send/Receive use real routes. Accessible Text/URL/Code tabs preserve drafts. Editor has Paste, byte counter /64 KiB, language selection and safe code preview. No server URL fetching; accept only http/https.
- Automatic code default. Custom codes: 8–32 letters/digits/hyphens, uppercase; validate on send, conflict preserves draft. No availability probe.
- Expiry 10 minutes / 30 minutes / 1 hour, default 10 minutes. Receive once is off by default in the Send form; when on, recipients may still save copies. Explain possible loss after retrieval if delivery fails.
- Pending mutations disable submit and never auto-retry. Show receipt only after server success: confirmed code, absolute expiry, one-time policy, clipboard count, Copy code, Delete clipboard, Send another. Disable Copy code after the receipt expires.
- Send shows one clipboard by default. Add clipboard (up to 5) appends another block with its own type, content and Paste action; Remove deletes a block and turns red on hover. The size meter and the Expires in/Receive once options apply to the whole code. Receive lists each clipboard in order with its own Copy button (and Open link for links).
- Only explicit Receive sends POST. GET never consumes content.
- Clipboard denied/unavailable: manual keyboard/long-press instructions and selectable content. No fake copy/paste successes.
- Theme follows system initially and persists only theme preference. The sender's receipt and sent content stay in that tab's sessionStorage until the clipboard expires, is deleted or Send another is chosen. Drafts and received results are never persisted in browser storage.

## States and accessibility

Empty/filled/invalid content, URL/code errors, 64 KiB limit, conflict, pending, unavailable (same for missing/expired/consumed), rate-limit countdown, service failure, uncertain delivery. Preserve sender draft on network errors; never retry one-time retrieval automatically.

Use labels, associated descriptions, native keyboard controls, accessible tabs/select/switch, aria-live status and alert errors. Focus results/error headings. Do not rely on color. Respect reduced motion. Test 360/390/768/1440px, keyboard and zoom. No decorative endless animation.

## Copy and claim boundaries

Describe implemented actions and their limits, rather than promising instant delivery, complete anonymity, universal device support, or guaranteed security. "No account needed" describes the lack of sign-in, not anonymity. Distinguish encrypted content from unencrypted metadata and server-side encryption from E2EE. "One-time" means retrieval from the active database row; it does not restrict reading/copying or erase backups. Describe browser persistence as what ClipDock writes, rather than promising erasure from the user's browser or device. Native share feedback confirms handoff to the device, not receipt by another person. Validate URL schemes without labeling destinations safe. Treat performance, accessibility conformance and production readiness as targets until evidence is recorded.

## Verification boundary

FigCraft is a design prototype, not the data service. Implement real API responses. Verify cross-context transfer, fidelity, race, expiry, conflict, escaping, permissions and rate limits. Local embedded PostgreSQL verification does not establish hosted Supabase RLS/deployment behavior; record limits in README and implementation status.
