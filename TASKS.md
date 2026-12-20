# Pari — Phased Task List

See [SPEC.md](./SPEC.md). Each phase ends in something demonstrable. Money logic
and every bug fix are test-first (red → green → refactor), target ≥ 80% coverage.

Milestones:

- **M1 (end of Phase 4): private beta** with your own circle.
- **M2 (end of Phase 6): public launch.**

---

## Phase 0 — Foundations

- [x] Init repo: Next.js (App Router) + TypeScript strict, pnpm, ESLint, Prettier.
- [x] Vitest + fast-check; Playwright with a mobile viewport project.
- [x] CI (GitHub Actions): typecheck, lint, unit tests, build; E2E on PRs.
- [ ] Supabase project in an **EU region**; private Storage bucket `attachments`.
- [x] Drizzle setup, migration workflow, local Postgres for tests (Docker or Supabase CLI).
- [x] zod-validated env module; `.env.example` with variable names only.
- [ ] Vercel project, region `fra1`; preview deployments per PR.
- [x] next-intl wired with `it` (default) and `en` message files (EN can lag until Phase 6).
- [x] Base layout: mobile-first design tokens, typography, form components.

**Done when:** an empty "Pari" page deploys to Vercel from CI.

## Phase 1 — Money engine (pure TS, TDD)

- [x] Types: `Cents`, `ParticipantId`, `Expense` (discriminated union by split mode), `Payment`, `Transfer`.
- [x] `allocate(total, weights)`: largest remainder, stable tie-break, negative totals.
  - [x] Property tests: sum preserved, each share within 1 cent of exact, deterministic.
- [x] `computeShares` for `equal` (per_family / per_head, subset).
- [x] `computeShares` for `exact` (+ ratio/percentage helper).
- [x] `computeShares` for `itemized`: quantity × price, equal split per item, extras proportional/equal, discounts.
  - [x] Validation errors: unassigned item, negative final share, total ≤ 0.
- [x] Multiple payers validation (sum = total).
- [x] `computeBalances(expenses, payments)`, ignoring soft-deleted rows.
- [x] `settle(balances)`: greedy, deterministic, ≤ n − 1 transfers.
  - [x] Property test: applying transfers zeroes all balances.
- [x] `explain(participant)`: per-expense breakdown data for the UI.
- [x] Satispay module: `parseSatispayLink(input) → id | error` (both formats), `buildSatispayLink(id, cents)`.
- [x] Message builder for "Copia messaggio" (IT/EN, locale-aware formatting).

**Done when:** 100% branch coverage on the engine; realistic fixtures (pizza dinner with coperto, weekend with 3 payers) pass.

## Phase 2 — Events & families

- [x] Drizzle schema + migrations: `events`, `participants`, `payment_methods`, `activity_log`, `rate_limits`.
- [x] Token generation (128-bit, base64url) and `sha256` lookup; repository layer.
- [x] Write helper: transaction that bumps `events.revision` and appends to the activity log.
- [x] Home page: create event (name, date, first family from local profile), "my events" list from localStorage.
- [x] Event page shell with tabs: Spese / Saldi / Famiglie / Attività.
- [x] "Who are you?" picker on first open; stored per event in localStorage.
- [x] Families CRUD: name uniqueness, weight (step 0.5), Satispay link paste with live validation.
- [x] Local profile (own family name, weight, Satispay ID) with autofill.
- [x] Security headers on `/e/*`: no-referrer, noindex, CSP; token scrubbed from logs.
- [x] Integration tests for repositories against real Postgres.

**Done when:** two phones can open the same link, each pick a family, and see each other's families.

## Phase 3 — Expenses

- [x] Schema: `expenses`, `expense_payers`, `expense_shares`, `expense_items`, `item_assignments`, `expense_extras`.
- [x] Expense editor: title, date, payers (default: me, full amount; add more payers).
- [x] Equal mode UI: family chips, per family / per head toggle, live share preview.
- [x] Exact mode UI: amount per family, live "remaining" indicator.
- [x] Itemized mode UI: fast item entry (qty × price), tap-to-assign families, extras with distribution, live totals.
- [x] Server-side validation reusing engine types + zod.
- [x] Optimistic concurrency (`version`) with conflict UI.
- [x] Soft delete with undo toast; restore from activity log.
- [x] Activity log view with readable diffs.
- [x] Revision polling (5 s while visible + on focus) and refetch.
- [x] E2E: create event → 2 families → itemized dinner → both phones see it.

**Done when:** a real restaurant receipt can be entered itemized in under 2 minutes.

## Phase 4 — Settlement & Satispay → **M1: private beta**

- [x] Schema: `payments`.
- [x] Saldi tab: balance per family, settlement plan, per-family breakdown view.
- [x] Pagato checkbox → record/soft-delete payment; plan recomputes.
- [x] Automatic `settled` state, read-only mode, Riapri.
- [x] "Paga €X con Satispay" button (mobile) / QR code (desktop detection by pointer/viewport, with manual "show QR" toggle).
- [x] Copia messaggio + copy amount.
- [x] Missing-Satispay state with prompt to the recipient.
- [ ] Manual check: Satispay link opens with the amount pre-filled on iOS and Android.
- [x] E2E: settle an event end-to-end including Pagato and reopen after an edit.
- [x] PWA manifest + icons, installable on iOS/Android.

**Done when:** your group uses it for a real outing and everyone pays via the link.

## Phase 5 — Receipt attachments

- [x] Schema: `attachments`; Storage path convention.
- [x] Client image pipeline: decode → resize to 1600 px → WebP/JPEG 0.8 (EXIF dropped); HEIC fallback message.
  - [x] Test: output has no EXIF/GPS; size within target.
- [x] Signed upload URL endpoint: token check, per-expense (5) and per-event (100 MB) quotas, MIME and size allow-list.
- [x] Confirm endpoint: magic-byte verification, row creation, activity log entry.
- [x] Viewer: thumbnails + full-screen view via 1 h signed read URLs; PDF opens in a new tab.
- [x] Soft delete/restore follows the expense.
- [x] Daily cleanup cron: purge files 30 days after deletion (expense or attachment).
- [x] E2E: attach photo from file chooser, view it, delete and restore the expense.

**Done when:** a receipt photo taken at the table is visible on the other phones, with no location metadata.

## Phase 6 — Public hardening → **M2: public launch**

- [x] Complete English translations; language switch; review Italian copy.
- [x] Turnstile on event creation (server-side verification).
- [x] Rate limits on all write endpoints and token lookups (values in SPEC §8.1).
- [x] Limits enforced: 50 families, 500 expenses, 100 items, quotas (SPEC §8.4).
- [x] Archive / unarchive; permanent delete with type-the-name confirmation, files purged.
- [x] Privacy policy page (IT/EN); remove any third-party resource loads.
- [x] Security review (token handling, CSP, validation, storage access) and fixes.
- [x] Accessibility pass (labels, focus, contrast) and performance budget check.
- [x] Error pages and friendly messages for invalid/expired links and failures; server-side structured logging without tokens.
- [ ] Choose and configure the domain; register it with Vercel. _(Owner: see README "Provisioning".)_
- [ ] Backups: confirm Supabase point-in-time/daily backups are enabled. _(Owner: Supabase dashboard.)_

**Done when:** a stranger can create an event, share it, and settle up with no help, and the security review has no open critical/high findings.

---

## Later (post-v1 backlog)

- Optional accounts (claim a family, server-side "my events").
- Other payment methods: IBAN, PayPal.me, Revolut.
- Long-running groups with balances carried across events.
- OCR receipt scanning to pre-fill itemized lines.
- Per-item custom weights.
- Spreadsheet/CSV export.
- Notifications/reminders.
- Multi-currency.
