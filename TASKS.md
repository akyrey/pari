# Pari — Phased Task List

See [SPEC.md](./SPEC.md). Each phase ends in something demonstrable. Money logic
and every bug fix are test-first (red → green → refactor), target ≥ 80% coverage.

Milestones:

- **M1 (end of Phase 4): private beta** with your own circle.
- **M2 (end of Phase 6): public launch.**

---

## Phase 0 — Foundations

- [ ] Init repo: Next.js (App Router) + TypeScript strict, pnpm, ESLint, Prettier.
- [ ] Vitest + fast-check; Playwright with a mobile viewport project.
- [ ] CI (GitHub Actions): typecheck, lint, unit tests, build; E2E on PRs.
- [ ] Supabase project in an **EU region**; private Storage bucket `attachments`.
- [ ] Drizzle setup, migration workflow, local Postgres for tests (Docker or Supabase CLI).
- [ ] zod-validated env module; `.env.example` with variable names only.
- [ ] Vercel project, region `fra1`; preview deployments per PR.
- [ ] next-intl wired with `it` (default) and `en` message files (EN can lag until Phase 6).
- [ ] Base layout: mobile-first design tokens, typography, form components.

**Done when:** an empty "Pari" page deploys to Vercel from CI.

## Phase 1 — Money engine (pure TS, TDD)

- [ ] Types: `Cents`, `ParticipantId`, `Expense` (discriminated union by split mode), `Payment`, `Transfer`.
- [ ] `allocate(total, weights)`: largest remainder, stable tie-break, negative totals.
  - [ ] Property tests: sum preserved, each share within 1 cent of exact, deterministic.
- [ ] `computeShares` for `equal` (per_family / per_head, subset).
- [ ] `computeShares` for `exact` (+ ratio/percentage helper).
- [ ] `computeShares` for `itemized`: quantity × price, equal split per item, extras proportional/equal, discounts.
  - [ ] Validation errors: unassigned item, negative final share, total ≤ 0.
- [ ] Multiple payers validation (sum = total).
- [ ] `computeBalances(expenses, payments)`, ignoring soft-deleted rows.
- [ ] `settle(balances)`: greedy, deterministic, ≤ n − 1 transfers.
  - [ ] Property test: applying transfers zeroes all balances.
- [ ] `explain(participant)`: per-expense breakdown data for the UI.
- [ ] Satispay module: `parseSatispayLink(input) → id | error` (both formats), `buildSatispayLink(id, cents)`.
- [ ] Message builder for "Copia messaggio" (IT/EN, locale-aware formatting).

**Done when:** 100% branch coverage on the engine; realistic fixtures (pizza dinner with coperto, weekend with 3 payers) pass.

## Phase 2 — Events & families

- [ ] Drizzle schema + migrations: `events`, `participants`, `payment_methods`, `activity_log`, `rate_limits`.
- [ ] Token generation (128-bit, base64url) and `sha256` lookup; repository layer.
- [ ] Write helper: transaction that bumps `events.revision` and appends to the activity log.
- [ ] Home page: create event (name, date, first family from local profile), "my events" list from localStorage.
- [ ] Event page shell with tabs: Spese / Saldi / Famiglie / Attività.
- [ ] "Who are you?" picker on first open; stored per event in localStorage.
- [ ] Families CRUD: name uniqueness, weight (step 0.5), Satispay link paste with live validation.
- [ ] Local profile (own family name, weight, Satispay ID) with autofill.
- [ ] Security headers on `/e/*`: no-referrer, noindex, CSP; token scrubbed from logs.
- [ ] Integration tests for repositories against real Postgres.

**Done when:** two phones can open the same link, each pick a family, and see each other's families.

## Phase 3 — Expenses

- [ ] Schema: `expenses`, `expense_payers`, `expense_shares`, `expense_items`, `item_assignments`, `expense_extras`.
- [ ] Expense editor: title, date, payers (default: me, full amount; add more payers).
- [ ] Equal mode UI: family chips, per family / per head toggle, live share preview.
- [ ] Exact mode UI: amount per family, live "remaining" indicator.
- [ ] Itemized mode UI: fast item entry (qty × price), tap-to-assign families, extras with distribution, live totals.
- [ ] Server-side validation reusing engine types + zod.
- [ ] Optimistic concurrency (`version`) with conflict UI.
- [ ] Soft delete with undo toast; restore from activity log.
- [ ] Activity log view with readable diffs.
- [ ] Revision polling (5 s while visible + on focus) and refetch.
- [ ] E2E: create event → 2 families → itemized dinner → both phones see it.

**Done when:** a real restaurant receipt can be entered itemized in under 2 minutes.

## Phase 4 — Settlement & Satispay → **M1: private beta**

- [ ] Schema: `payments`.
- [ ] Saldi tab: balance per family, settlement plan, per-family breakdown view.
- [ ] Pagato checkbox → record/soft-delete payment; plan recomputes.
- [ ] Automatic `settled` state, read-only mode, Riapri.
- [ ] "Paga €X con Satispay" button (mobile) / QR code (desktop detection by pointer/viewport, with manual "show QR" toggle).
- [ ] Copia messaggio + copy amount.
- [ ] Missing-Satispay state with prompt to the recipient.
- [ ] Manual check: Satispay link opens with the amount pre-filled on iOS and Android.
- [ ] E2E: settle an event end-to-end including Pagato and reopen after an edit.
- [ ] PWA manifest + icons, installable on iOS/Android.

**Done when:** your group uses it for a real outing and everyone pays via the link.

## Phase 5 — Receipt attachments

- [ ] Schema: `attachments`; Storage path convention.
- [ ] Client image pipeline: decode → resize to 1600 px → WebP/JPEG 0.8 (EXIF dropped); HEIC fallback message.
  - [ ] Test: output has no EXIF/GPS; size within target.
- [ ] Signed upload URL endpoint: token check, per-expense (5) and per-event (100 MB) quotas, MIME and size allow-list.
- [ ] Confirm endpoint: magic-byte verification, row creation, activity log entry.
- [ ] Viewer: thumbnails + full-screen view via 1 h signed read URLs; PDF opens in a new tab.
- [ ] Soft delete/restore follows the expense.
- [ ] Daily cleanup cron: purge files 30 days after deletion (expense or attachment).
- [ ] E2E: attach photo from file chooser, view it, delete and restore the expense.

**Done when:** a receipt photo taken at the table is visible on the other phones, with no location metadata.

## Phase 6 — Public hardening → **M2: public launch**

- [ ] Complete English translations; language switch; review Italian copy.
- [ ] Turnstile on event creation (server-side verification).
- [ ] Rate limits on all write endpoints and token lookups (values in SPEC §8.1).
- [ ] Limits enforced: 50 families, 500 expenses, 100 items, quotas (SPEC §8.4).
- [ ] Archive / unarchive; permanent delete with type-the-name confirmation, files purged.
- [ ] Privacy policy page (IT/EN); remove any third-party resource loads.
- [ ] Security review (token handling, CSP, validation, storage access) and fixes.
- [ ] Accessibility pass (labels, focus, contrast) and performance budget check.
- [ ] Error pages and friendly messages for invalid/expired links and failures; server-side structured logging without tokens.
- [ ] Choose and configure the domain; register it with Vercel.
- [ ] Backups: confirm Supabase point-in-time/daily backups are enabled.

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
