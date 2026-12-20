# Decisions

Decisions taken during implementation where the spec left a choice open, or where the
environment forced one. Newest last. Each entry: context → decision → consequence.

## D1 — Local database: PGlite instead of Docker Postgres (Phase 0)

- **Context:** TASKS asks for "local Postgres for tests (Docker or Supabase CLI)". The Docker
  daemon is not running on the dev machine and CI should stay simple.
- **Decision:** `createDatabase()` supports two drivers: `pglite` (embedded WASM Postgres, used
  for local dev, unit/integration tests and E2E) and `postgres` (postgres-js → Supabase in
  deployed environments). Same Drizzle schema and SQL migrations for both.
- **Consequence:** integration tests run real Postgres semantics with zero setup. A real-Postgres
  CI job can be added later by setting `DATABASE_DRIVER=postgres`.

## D2 — Supabase and Vercel provisioning deferred to the owner (Phase 0)

- **Context:** Creating the Supabase project (EU) and the Vercel project (`fra1`) needs the
  owner's accounts and credentials, which this agent does not have.
- **Decision:** everything is wired in code (`vercel.json` with `regions: ["fra1"]`, env schema,
  storage driver interface, `.env.example`), and provisioning steps are listed in `README.md`.
  Local dev uses PGlite and a filesystem storage driver.
- **Consequence:** "deploys to Vercel from CI" is ready but not verified until the owner links
  the projects and sets env vars.

## D3 — TypeScript 6.0, not 7.x (Phase 0)

- **Context:** `typescript@latest` is 7.1, but `typescript-eslint`/`eslint-config-next` declare
  `typescript <6.1`.
- **Decision:** pin `typescript@~6.0`.

## D4 — System font stack, no web fonts (Phase 0)

- **Context:** SPEC §8.2 forbids third-party font loads; `next/font/google` would need network
  at build time.
- **Decision:** system UI font stack with tabular numerals for amounts.

## D5 — Locale without URL prefix (Phase 0)

- **Context:** Event links are secret tokens; locale prefixes would make shared links
  locale-specific.
- **Decision:** next-intl "without i18n routing": locale comes from the `pari_locale` cookie,
  then `Accept-Language`, then Italian.

## D6 — Currency format follows Intl, not the spec's sample text (Phase 1)

- **Context:** SPEC §5.5's sample message shows `€42,50`, while §5.9 mandates `Intl` formatting,
  which yields `42,50 €` for `it-IT` and `€42.50` for English.
- **Decision:** always use `Intl` (one formatter everywhere: UI, messages). English uses `en-GB`
  conventions (day/month dates).

## D7 — Amount entry rules (Phase 1)

- `parseEuroInput` accepts `,` or `.` as decimal separator with 1–2 decimals, grouped thousands
  (`1.234,56`, `1,234.56`, `1.234.567`), and an optional `€`. A single 3-digit group like `1,234`
  is ambiguous and rejected; so is whitespace inside digits. Negative amounts only where allowed
  (discount extras). Max €10,000,000 per amount.
- Item quantity is capped at 1000 (not in the spec) to keep amounts bounded.

## D8 — Leftover cents favour earlier families (Phase 1)

- Per SPEC §6.1 the tie-break is participant creation order. Over many tiny shared items the
  first family can pay a few cents more; accepted for determinism and explainability.

## D9 — CSP: baseline now, nonce-based in Phase 6 (Phase 2)

- **Context:** SPEC §8.1 asks for a strict CSP. Next.js needs inline scripts for hydration;
  a strict policy requires per-request nonces via `proxy.ts`, which also forces dynamic rendering.
- **Decision:** Phase 2 ships a baseline CSP (`default-src 'self'`, no third-party origins,
  `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'none'`) with `'unsafe-inline'`
  scripts; the nonce-based upgrade is part of the Phase 6 security pass.

## D10 — Event tabs are routes; data refresh via router.refresh() (Phase 2)

- Tabs are nested routes under `/e/[token]` (bookmarkable, server-rendered). Writes go through
  Server Actions; the client polls `/api/e/[token]/revision` every 5 s while visible and calls
  `router.refresh()` when it changes, so all reads stay in Server Components.
- A family that registers itself via "Sono una nuova famiglia" is recorded as the actor of its
  own creation.

## D11 — Unit-coverage scope: logic and primitives; feature screens via E2E (Phase 3)

- The 80% Vitest thresholds apply to pure logic (`src/lib`), server code, draft/form helpers
  and the `components/ui` primitives. Feature screen components
  (`src/components/{event,expenses,families,home,settlement}/**/*.tsx`), routes (`src/app`) and the
  declarative Drizzle schema are excluded from unit coverage because Playwright E2E exercises
  them end to end on two device profiles. Logic inside those screens is kept in `.ts` helpers
  (e.g. `draft.ts`, `family-input.ts`) so it stays unit-tested.

## D12 — Deferred Phase 3 review items (to the UI/UX pass)

- Focus management when adding/removing receipt rows, persistent debounced live regions,
  Restore shown only on the latest delete entry, re-keying the editor when identity or the
  family list changes, keeping a draft when someone else deletes the expense, unsaved-changes
  prompt, and a sign toggle for discounts are scheduled for the dedicated UI/UX pass after
  Phase 4. Fixed now: visible per-row errors, server→field error mapping, network failures,
  conflict banner focus, disabled controls while pending/read-only, 44px targets, keyboard
  support in segmented controls, strict quantity parsing, pausable undo toast.
- Activity-log growth and rate limiting on writes are part of the Phase 6 rate-limit work.

## D13 — Settlement rules (Phase 4)

- **"Pagato" records only a transfer that is in the current plan** (same from, to and amount).
  Otherwise the server returns `conflict` and the UI shows the refreshed plan. This stops two
  phones ticking the same transfer from creating a phantom refund.
- **Auto-settle is evaluated when a payment is recorded**: if every balance is zero and at
  least one expense exists, the event becomes `settled` with its own activity entry. Editing
  expenses never settles the event by itself, which would be surprising mid-edit. Unticking a
  payment needs **Riapri** first, because settled events are read-only.
- **Copy amount** copies a bare amount (`42,50`), ready to paste into a payment app.
- **Phone or desktop** is decided by `(pointer: coarse)` after mount, with a placeholder of the
  same height before that. Phones get the Satispay button and other devices get the QR code.
  Either can switch to the other mode.
- The Satispay button appears for everyone except the recipient. The recipient gets the
  "Copia messaggio" reminder, or a prompt to add their Satispay link.

## D14 — PWA without a service worker for now (Phase 4)

- The web manifest (standalone display, 192/512 and maskable icons) and an Apple touch icon
  make Pari installable on Android and iOS. Current Chrome no longer needs a fetch handler to
  offer installation. The app-shell service worker in SPEC §7.1 is deferred to Phase 6, where it
  will be built together with the nonce CSP so its caching rules and the security headers are
  designed together. Icons are generated from `src/app/icon.svg` by `scripts/icons.ts`, which
  uses Playwright's Chromium and adds no image dependencies.

## D15 — UI/UX pass (after M1)

- **Header:** one compact row (brand mark → home, event name, settings and a prominent Share
  icon button) plus an identity chip "Tu sei X ▾". It no longer wraps or truncates early.
- **Editor:** the expense editor hides the tab bar and owns a fixed Save bar that shows the live
  total ("Salva spesa · 60,00 €"), so the bar never covers content. Leaving with unsaved changes
  asks for confirmation (Back link) or triggers the browser's warning (reload/close).
- **Saldi:** your own transfers come first with a "Tocca a te / Devi ricevere" badge. The
  Satispay button is shown only to the payer; other families' transfers are compact cards with
  just "Copia messaggio" and "Pagato". The "Pagato" hint is shown once under the heading.
- **Home:** a brand hero with the three-step promise. When a local profile exists, the create
  form collapses the family into a one-line summary with "Modifica".
- **Class merging:** `cx` now uses `tailwind-merge`, so size and colour overrides passed to
  primitives take effect instead of losing to base classes by CSS order.
- **D12 items done:** focus follows added and removed receipt rows; per-row accessible names;
  always-mounted live regions for remaining amounts; Restore only on the newest delete of an
  expense, with a named label; the new-expense editor restarts when the visitor switches
  family only while the draft is untouched (typed drafts are kept); a sign toggle for
  discounts; header links also ask before discarding unsaved editor changes; scroll padding
  keeps focused fields clear of the sticky header and bottom bars. Still open: the browser /
  Android back gesture is not intercepted (no reliable cross-browser API), and keeping a draft when someone else deletes
  the expense being edited (rare; revisit with real usage).

## D16 — Receipt attachments (Phase 5)

- **Storage drivers:** a small `StorageDriver` interface (sign upload, sign reads, read, remove)
  with two implementations. `supabase` calls the Storage REST API over `fetch` with the
  service-role key, server side only, so no SDK is added. `local` (development, tests, E2E)
  stores files under `LOCAL_STORAGE_DIR` and serves them through `/api/files`. Its URLs are
  HMAC-signed with `SIGNING_SECRET`, expire, and are bound to one operation (`put` or `get`).
  Paths are always `events/<uuid>/<uuid>`, which rules out path traversal. Outside production a
  fixed development secret is used when `SIGNING_SECRET` is unset.
- **Flow:** "request upload" checks the event is open, the expense is live, and the quotas
  (5 per expense, 100 MB per event, under the event lock). It then inserts a `pending` row and
  returns a signed URL, but logs nothing and leaves the revision alone. The browser PUTs the
  bytes. "Confirm" reads the object back, checks its size and magic bytes (JPEG, WebP, PDF), and
  marks the row `ready` with an activity entry. A file that fails is removed together with its
  row. Pending rows count towards quotas for 24 h, then they are purged.
- **Sizes:** PDFs are capped at 5 MB (SPEC). Re-encoded images are capped at 3 MB on the server,
  only to bound a misbehaving client, since the browser targets ≤ 500 KB by stepping the
  quality down 0.8 → 0.65 → 0.5. Images are always re-encoded (WebP, or JPEG where the browser
  cannot encode WebP) at a long edge of at most 1600 px. Drawing to a canvas drops EXIF and GPS.
  HEIC is decoded where the browser can (Safari); elsewhere the user sees "pick a JPEG or take a
  screenshot".
- **Supabase bucket setup (owner):** create a **private** bucket with a 5 MB file size limit
  and allowed MIME types `image/webp, image/jpeg, application/pdf`. Signed upload URLs bind
  neither size nor type, so confirm enforces both in any case:
  - It reads at most the declared size and streams without buffering past it.
  - It requires the stored Content-Type to equal the declared type.
  - It rejects reservations older than 24 h and re-checks that the expense is still live.
- **Local driver hardening:** a file is written only once (a replayed upload URL gets 409).
  Read URLs expire on 10-minute boundaries, so refreshes reuse the cached URL, and responses
  are never cached beyond the signature's expiry. Production builds may use the local driver
  (E2E runs `next start` with it), so the env does not forbid it.
- **New expenses:** picked files are prepared at once and queued with local previews. They are
  uploaded right after the expense is created. If any upload fails, the editor of the saved
  expense opens with a notice so the user can retry. On existing expenses, files upload
  immediately and do not wait for "Salva".
- **Viewing:** the edit page renders 1-hour signed read URLs. Photos open in a full-screen
  native `<dialog>`; PDFs open in a new tab (`noopener noreferrer`). The list shows a paperclip
  count. Deleting a single receipt asks for confirmation and is a logged soft delete. There is
  no per-attachment restore UI yet; the activity log records it.
- **Lifecycle and cron:** attachments follow their expense's soft delete because the views only
  show attachments of live expenses. `GET|POST /api/cron/cleanup` (Vercel Cron sends GET with
  `Authorization: Bearer CRON_SECRET`, daily at 03:30 UTC) removes files whose attachment or
  expense was deleted more than 30 days ago (sets `purged_at`), and abandoned pending uploads
  (row deleted). It is idempotent and works in batches.
- **Deferred to Phase 6:** the 30 uploads/hour per-IP rate limit (it goes with the other
  Postgres rate limits), and deleting stored files when an event is permanently deleted (the FK
  cascade removes rows only, so permanent delete must purge files first).
- **CSP:** when `STORAGE_DRIVER=supabase`, the Supabase origin is added to `img-src` and
  `connect-src`.
- **Coverage:** `src/components/attachments/**` is browser glue (canvas codec, action wiring)
  and is covered by E2E, as in D11. The pipeline logic lives in `src/lib/attachments` and is
  unit tested.
- **React review follow-ups:**
  - The receipts card sits outside the editor's disabled fieldset, so photos open while saving
    and in read-only events.
  - Save and Delete wait for files that are still being prepared or uploaded.
  - A batch keeps going past bad files and reports "N file non aggiunti: <reason>".
  - The viewer starts focus on Close and respects safe areas.
  - Focus moves to the Receipts heading after a delete.
  - Still open: Supabase read URLs differ on every refresh, so images re-download after another
    family's edit (acceptable at our scale). Receipt deletion uses `window.confirm`, like the
    editor's leave guard.

## D17 — Public hardening (Phase 6)

- **Rate limits:** fixed one-minute or one-hour windows in the existing `rate_limits` table,
  using an atomic upsert per request.
  - **Key:** a keyed HMAC of the client IP plus the bucket name. IPs are never stored.
  - **Buckets (SPEC §8.1):** creation 10 per hour, writes 120 per minute (every server action),
    attachment uploads 30 per hour, unknown-token lookups 60 per minute.
  - **Lookups:** only misses are counted, so polling a real event is never throttled. A client
    over the limit is refused before the database lookup.
  - **Client IP:** `x-forwarded-for`, which Vercel overwrites. Rows older than a day are pruned
    by the daily cron.
  - **`RATE_LIMIT_SCALE`:** a bounded multiplier (1–1000). E2E runs use 100 because all tests
    share one address; production keeps 1.
- **Turnstile:** checked on the server on event creation. It fails closed on errors and has a
  5-second timeout. It is active only when `TURNSTILE_SECRET_KEY` and
  `NEXT_PUBLIC_TURNSTILE_SITE_KEY` are set (owner provisioning), so development and E2E run
  without it. The widget uses `appearance: interaction-only` and gets a fresh token after every
  failed attempt.
- **CSP (closes D9):** `src/proxy.ts` sets a per-request nonce policy on pages, with
  `script-src 'self' 'nonce-…' 'strict-dynamic'` and no `'unsafe-inline'`. Next.js applies the
  nonce to its own scripts; every page is already dynamic because the locale is read from a
  cookie.
  - JSON API routes get `default-src 'none'`.
  - Signed file responses get no CSP, so browser PDF viewers still work; they rely on
    `nosniff` plus a sniffed allow-listed type.
- **Growth bounds (closes the D12 item):**
  - Lifetime caps per event count soft-deleted rows too: 200 families, 2000 expenses and
    2000 payments, four or more times the live limits of SPEC §8.4.
  - The daily cron keeps the newest 1000 activity entries per event. The page shows 100, and
    undo/restore only needs the recent ones.
- **Archive and permanent delete:**
  - Archiving freezes an event for everyone. Reactivating returns it to "open", or to "settled"
    when the balances are already zero.
  - Permanent delete needs the event's name typed (case-insensitive) and runs in this order:
    1. The event is archived under the lock, so no new upload can start.
    2. Its stored files are removed. If storage fails, the event stays archived and the delete
       can be retried with no orphaned files.
    3. Payments and expenses are deleted, then the event row; the cascade handles the rest.
  - Other phones see "Evento non trovato" on their next poll. This closes the D16 note about
    files on permanent delete.
- **Service worker (closes D14):** `/sw.js` is registered in production only. Navigations go to
  the network, with a static bilingual `/offline.html` fallback. Hashed `/_next/static/` assets
  are cache-first. Nothing else is cached: event pages and APIs carry the token in the URL and
  must never sit in a cache.
- **Error pages:** `error.tsx` is a friendly, translated "try again" page that shows only the
  error digest; the server logs the details, scrubbed of tokens. `global-error.tsx` is a
  bilingual last resort.
- **Migrations on Supabase:** `db:migrate` used to print only Drizzle's wrapper message
  (`Failed query: CREATE SCHEMA …`). It now prints the underlying cause with a hint; usually the
  direct host is IPv6-only, so use the session pooler. `db:baseline` records migrations that
  were applied by hand (detected from their tables) with Drizzle's own hashes, so later
  `db:migrate` runs are safe.
- **Owner feedback:**
  - A language switch is in the home hero, event settings and footer.
  - A saved profile fills the create form immediately, across tabs too.
  - Head counts accept a decimal comma: text input with a decimal keyboard, filtered as you
    type, because `type="number"` rejects "," in many locales.
- **Accessibility:** an axe E2E audit (WCAG 2.2 AA) covers every page in light and dark. The
  "owed" green is darker so it stays readable on its tinted balance bar.
- **Performance:** event pages reuse the row from the token lookup, and the lookup's rate-limit
  check runs alongside it; that is two fewer database round trips per page view and poll.
  Expense hydration groups rows in linear time. Bundles are well under budget, so nothing
  else was split.
- **Final review follow-ups:**
  - Fixed: error pages use `retry()` so "Try again" re-fetches; a Turnstile load failure
    explains itself instead of leaving the button disabled; a failed language switch keeps the
    page; footers sit outside `<main>`; the Turnstile keys must be set together.
  - Accepted: `RATE_LIMIT_SCALE` is not forced to 1 in production, because the E2E suite runs
    a production build with it raised. The client address relies on Vercel's
    `x-forwarded-for`; a self-hosted deploy must put a proxy in front that overwrites it.
    Turnstile stays optional so a deploy without keys still works; set both keys for public use.

## D18 — Production hangs and payments outside the plan (post-launch)

- **Hangs (Vercel "Task timed out after 300 seconds"):**
  - Cause: the postgres.js pool had no idle timeout. While an instance slept, Supabase's pooler
    closed the idle sockets; the next request reused one and waited on TCP until the platform
    limit.
  - Fix: `idle_timeout` 5 s, `connect_timeout` 10 s and `max_lifetime` 10 min; and
    `attachDatabasePool` from `@vercel/functions`, so idle connections are closed before an
    instance is suspended.
  - Defence in depth: write transactions set statement (10 s), lock (5 s) and
    idle-in-transaction (20 s) timeouts with `set_config(..., true)`, which works through the
    transaction pooler. Storage calls time out after 15 s. `maxDuration` is 30 s for pages
    and actions, 15 s for the revision poll and 120 s for the cron.
  - Database timeouts and dropped connections reach the user as "busy, try again", not as a
    generic error.
- **"Registra un pagamento":**
  - Any family can record money handed over outside the suggested plan: an advance, a
    partial payment, a refund. It can be any amount between two families of the event.
  - It is stored like a ticked "Pagato", so balances, the plan, the activity log and undo
    (untick in "Pagamenti registrati") all apply. Expenses added later are computed on top.
  - The form defaults to "another family paid me", the common case.
