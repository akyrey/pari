# Pari — Product & Technical Specification

> _"Siamo pari."_ — a mobile-first web app for families and friends to split
> shared expenses from outings and events, and settle up via Satispay.

Status: **v1 spec, agreed 2026-12-19**

---

## 1. Problem

Groups of families go out together (dinners, events, weekends). One or a few
people pay; afterwards someone must work out who owes what and chase everyone
for money. Splits are sometimes equal, sometimes per head, sometimes "everyone
pays for what they ordered". Pari makes the split correct and makes paying back
a single tap.

## 2. Goals and non-goals

### Goals (v1)

- Create an **event**, share a link, and let everyone add expenses with no sign-up.
- Support equal, exact, and itemized splits, with multiple payers per expense.
- Compute balances and the **minimum set of transfers** to settle the event.
- One-tap **"Paga con Satispay"** link with the amount pre-filled.
- Attach **receipt photos** to expenses.
- Ready to open to the public: EU hosting, GDPR basics, abuse limits, IT + EN.

### Non-goals (v1)

- User accounts (but the data model must allow adding them later).
- Long-running groups with balances carried across events.
- OCR / receipt scanning.
- Currencies other than EUR.
- Push notifications / reminders.
- Spreadsheet export.
- Payment methods other than Satispay (the model supports more; see §7.4).

## 3. Glossary

| Term                     | Meaning                                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------------------------------- |
| **Event**                | A single outing/occasion containing expenses; settled independently.                                      |
| **Participant / Family** | A household in an event. It pays and gets paid back. Has a **weight**.                                    |
| **Weight**               | Number of "heads" a family counts for (default = number of people; may be fractional, e.g. children 0.5). |
| **Expense**              | Something bought, with one or more **payers** and a **split**.                                            |
| **Split mode**           | `equal`, `exact`, or `itemized`.                                                                          |
| **Equal basis**          | For `equal` splits: `per_family` (each family 1) or `per_head` (by weight).                               |
| **Item**                 | A receipt line in an itemized expense: label, quantity, unit price, assigned families.                    |
| **Extra**                | A shared adjustment in an itemized expense: coperto, service, tip, discount.                              |
| **Payment**              | A recorded transfer between families (created when a suggested transfer is ticked "Pagato").              |
| **Balance**              | Net position of a family: positive = is owed money, negative = owes.                                      |
| **Settlement plan**      | The suggested minimal list of transfers that brings all balances to zero.                                 |
| **Saldato**              | Event state when all balances are zero; event becomes read-only.                                          |

## 4. Users and access model

- **No accounts.** Creating an event generates a secret link
  `https://<domain>/e/<token>`. Anyone holding the link has full access.
- **Token:** 128 bits of CSPRNG randomness, base64url (22 chars). The database
  stores only `sha256(token)`; the raw token never lives server-side.
- **Identity:** on first open, the visitor picks "I am the <family>" (or creates
  a new family). The choice is stored in `localStorage` per event and is used to
  attribute actions in the activity log. It is a convenience, not security.
- **Local profile:** the browser remembers the user's own family name, weight and
  Satispay ID, and pre-fills them when creating or joining events. The browser
  also keeps a list of "my events" (token + name) for the home screen.
- **Open editing:** anyone with the link may create, edit, delete and restore any
  expense, family, or payment. Trust is backed by the activity log and undo.
- **Future accounts:** `participants.user_id` (nullable) and a future `users`
  table let a family be claimed by an account and "my events" move server-side,
  with no migration of existing data.

## 5. Functional requirements

### 5.1 Events

- Create: name (required), date (default today), and an initial family
  (pre-filled from the local profile). Protected by Cloudflare Turnstile.
- States: `open` → `settled` (automatic when all balances are zero and at least
  one expense exists) → `open` again via **Riapri**; `archived` (hidden from
  the home list, read-only, can be unarchived).
- **Permanent delete:** requires typing the event name; removes all rows and all
  stored files.
- Edit name/date at any time while `open`.

### 5.2 Families (participants)

- Fields: name (required, unique within event, case-insensitive), weight
  (default 1, > 0, step 0.5, max 20), Satispay ID (optional).
- Anyone may add families at any time while the event is `open`.
- A family that appears in any expense or payment cannot be hard-deleted; it can
  be removed only after its references are removed (UI explains why).
- Limit: **50 families per event**.

### 5.3 Expenses

Common fields: title (required), date (default = event date), total (EUR cents,

> 0), **payers** (≥ 1, each with amount; amounts must sum to the total; the UI
> defaults to a single payer = current family paying the full total), split mode,
> attachments (§5.6).

#### `equal`

- Choose included families (default: all) and basis:
  - `per_family`: each included family gets weight 1.
  - `per_head`: each included family gets its weight.
- Shares = allocate(total, weights) (see §6.1).

#### `exact`

- Enter an amount per family (families not entered owe 0).
- Amounts must sum to the total. UI shows the remaining difference live.
- Optional helper: enter percentages/ratios that convert to amounts via
  allocate().

#### `itemized`

- Items: label, quantity (integer ≥ 1, default 1), unit price (cents), assigned
  families (≥ 1). Item total = quantity × unit price.
- Each item total is split **equally among its assigned families** (per family,
  not weighted), via allocate().
- Extras: label, amount (cents; negative for discounts), distribution:
  - `proportional`: by each family's items subtotal (default for coperto/service/tip).
  - `equal`: equally among families that have at least one item.
- Expense total = Σ item totals + Σ extras. The total is derived, not typed;
  payers must still sum to it.
- Validation: every item has ≥ 1 assignee; total > 0; no family's final share is negative.

#### Lifecycle

- Soft delete (`deleted_at`) with **Annulla** (undo) toast and restore from the
  activity log.
- Edits use **optimistic concurrency** (`version` column). On conflict the user
  sees the newer version and can re-apply their change; no silent overwrites.

### 5.4 Balances and settlement

- Balance(f) = Σ paid by f − Σ shares of f + Σ payments sent by f − Σ payments received by f.
- Settlement plan: greedy matching of largest debtor with largest creditor until
  all balances are zero (§6.3). Produces at most n − 1 transfers.
- **Breakdown view** per family: every expense with what they paid, what they
  owe and why (mode, basis, items), plus payments sent and received.
- Each suggested transfer has a **Pagato** checkbox (either side may tick):
  ticking records a `payment` (from, to, amount) and the plan is recomputed.
  Unticking soft-deletes that payment.
- If expenses change after payments exist, payments stay as recorded and the
  new plan accounts for them (it may then suggest a refund in the other direction).
- When all balances are zero → event becomes `settled` (read-only, **Riapri** button).

### 5.5 Satispay

- A family pastes **either** link from the Satispay app:
  - `https://web.satispay.com/download/qrcode/<ID>`
  - `https://www.satispay.com/app/match/link/user/<ID>?amount=…&currency=EUR`
- Pari validates the host and path, extracts `<ID>` and stores only the ID.
  Both formats carry the same ID (confirmed by the user).
- Payment link built as:
  `https://www.satispay.com/app/match/link/user/<ID>?amount=<cents>&currency=EUR`
- On each transfer whose recipient has a Satispay ID:
  - **Mobile:** "Paga €X con Satispay" button opening the link.
  - **Desktop:** the button shows a QR code of the link to scan with a phone.
- Every transfer also has **Copia messaggio**: a pre-written text (IT/EN) like
  _"Ciao! Per «Cena da Mario» (14/12) ti devo/mi devi €42,50 → <link>"_, plus a copy-amount button.
- If the recipient has no Satispay ID: show copy amount + message only, and a
  prompt to the recipient to add their Satispay link.
- Brand: Satispay is mentioned in text only. No logo, nothing that suggests affiliation.
- Risk: the link format is undocumented and may change. Parsing and building
  live in one module with tests, so a change is a one-file fix.

### 5.6 Receipt attachments

- Up to **5 attachments per expense**; images (camera or gallery) and PDF.
- Images are processed **client-side before upload**: decode → downscale to
  max 1600 px long edge → re-encode (WebP, JPEG fallback, quality ≈ 0.8).
  Re-encoding through a canvas drops EXIF, including GPS. Target 200–400 KB.
  - HEIC: decoded natively where the browser supports it (Safari). Elsewhere the
    user is told to pick JPEG or a screenshot (no HEIC library in v1).
- PDF: uploaded as-is, max **5 MB**.
- Server checks magic bytes and size. Files go to a **private** Supabase
  Storage bucket under `events/<event_id>/<attachment_id>`.
- Upload flow: client asks the server for a signed upload URL (after token check
  and quota check), then uploads directly to storage, then confirms.
- Viewing: the server issues **signed read URLs valid ≈ 1 h**, only to
  requests holding a valid event token.
- Lifecycle: attachments follow their expense's soft delete and restore. Files
  are physically removed when the event is permanently deleted, or 30 days after
  their expense (or the attachment itself) was deleted, by a daily cleanup job.
- Quota: **100 MB of attachments per event**.

### 5.7 Activity log

- Records create/update/delete/restore of events, families, expenses, payments
  and attachments: actor family (if known), timestamp, entity, and a compact
  diff (e.g. `total: 8000 → 8500`).
- Shown newest first; deleted items can be restored from their log entry.

### 5.8 Sync between devices

- No websockets. The client polls a cheap endpoint every **5 s** while the tab
  is visible, and refetches on `visibilitychange`/focus.
- The endpoint returns the event's `revision` (incremented on every write); a
  full refetch happens only when it changed.

### 5.9 Internationalization

- Italian and English at launch; locale from `Accept-Language`/`navigator.language`
  with a manual switch (persisted in a cookie).
- All strings live in message files; amounts and dates are formatted with `Intl`
  (`it-IT` → `€ 42,50`).

## 6. Money engine (`packages/money` or `src/lib/money`)

Pure TypeScript with no dependencies and no I/O, shared by server and client. All
amounts are **integer cents** (`number`, guarded to safe integers). Written
test-first, including property-based tests.

### 6.1 `allocate(totalCents, weights[]) → cents[]`

Largest-remainder method:

1. Exact share_i = total × w_i / Σw.
2. floor each share; remainder r = total − Σ floors.
3. Give +1 cent to the r entries with the largest fractional parts; ties
   broken by a stable key (participant creation order, then id).
   Invariants: Σ result = total; each result is within 1 cent of its exact share;
   deterministic. Negative totals (discounts) allocate symmetrically.

### 6.2 `computeShares(expense) → Map<participantId, cents>`

Implements `equal`, `exact`, `itemized` (§5.3). Invariant: Σ shares = expense total.

### 6.3 `settle(balances) → Transfer[]`

- Validates Σ balances = 0.
- Repeatedly matches the largest creditor with the largest debtor and transfers
  min(|debt|, credit). Stable ordering for deterministic output.
- Invariant: applying the transfers zeroes every balance; count ≤ n − 1.
  (Finding the true minimum is NP-hard; greedy is the standard, good-enough choice.)

### 6.4 `computeBalances(expenses, payments) → Map<participantId, cents>`

Per §5.4; ignores soft-deleted rows.

## 7. Architecture

### 7.1 Stack

- **Next.js (App Router) + TypeScript (strict)**, React Server Components for
  reads and Route Handlers / Server Actions for writes.
- **Supabase** (EU region): Postgres via **Drizzle ORM** (migrations in repo),
  and Storage for attachments. The app talks to Supabase **server-side only**
  with the service key; no Supabase client or RLS exposed to browsers, since
  authorization is the event token.
- **Vercel**, region `fra1`; **Vercel Cron** for the daily cleanup job.
- **Cloudflare Turnstile** on event creation.
- Rate limiting: a Postgres-backed fixed-window counter (no extra vendor);
  could be swapped for Upstash Redis if needed.
- Validation: **zod** at every boundary (forms, route handlers, env).
- i18n: **next-intl**. QR: a small QR library (e.g. `qrcode`).
- PWA: web manifest + minimal service worker (app shell caching only; no
  offline writes in v1).
- Tests: **Vitest** (+ **fast-check** for properties), **Playwright** for E2E.

### 7.2 Data model (Postgres)

```
events
  id uuid pk, token_hash bytea unique, name text, date date,
  status text check (open|settled|archived), revision bigint,
  created_at, updated_at

participants
  id uuid pk, event_id fk, name text, weight numeric(4,1) > 0,
  user_id uuid null,               -- future accounts
  sort_order int, created_at, deleted_at null
  unique (event_id, lower(name)) where deleted_at is null

payment_methods
  id uuid pk, participant_id fk, kind text check (satispay),
  value text,                      -- satispay ID
  unique (participant_id, kind)

expenses
  id uuid pk, event_id fk, title text, date date, total_cents bigint > 0,
  split_mode text check (equal|exact|itemized),
  equal_basis text null check (per_family|per_head),
  version int, created_by uuid null fk participants,
  created_at, updated_at, deleted_at null

expense_payers      (expense_id, participant_id, amount_cents) pk(expense_id, participant_id)
expense_shares      (expense_id, participant_id, amount_cents null)
                     -- equal: included set (amount null); exact: amounts
expense_items       (id, expense_id, label, quantity int, unit_price_cents, sort_order)
item_assignments    (item_id, participant_id) pk
expense_extras      (id, expense_id, label, amount_cents, distribution text check (proportional|equal))

payments
  id uuid pk, event_id fk, from_participant fk, to_participant fk,
  amount_cents bigint > 0, created_by uuid null, created_at, deleted_at null

attachments
  id uuid pk, expense_id fk, storage_path text, mime text, size_bytes int,
  created_at, deleted_at null, purged_at null

activity_log
  id bigserial pk, event_id fk, actor_participant uuid null,
  action text, entity_type text, entity_id uuid, diff jsonb, created_at

rate_limits (key text, window_start timestamptz, count int) pk(key, window_start)
```

Every write runs in a transaction that also increments `events.revision` and
appends to `activity_log`.

### 7.3 Routes (sketch)

- `/` — home: "my events" (from localStorage), create event.
- `/e/[token]` — event: expenses, balances, settle tab.
- `/e/[token]/expense/new`, `/e/[token]/expense/[id]` — expense editor.
- `/e/[token]/families`, `/e/[token]/activity`, `/e/[token]/settings`.
- `/privacy` — privacy policy.
- API: `GET /api/e/[token]/revision`, attachment sign/confirm endpoints, cron
  `POST /api/cron/cleanup` (protected by `CRON_SECRET`).

### 7.4 Payment-method extensibility

`payment_methods.kind` and a `PaymentMethod` interface
(`parse(input) → value`, `buildLink(value, amountCents, message)`, `label`).
v1 implements `satispay` only; IBAN, PayPal.me and Revolut can be added later
without schema changes beyond the check constraint.

## 8. Non-functional requirements

### 8.1 Security

- The token is a bearer secret: `Referrer-Policy: no-referrer`,
  `X-Robots-Tag: noindex, nofollow` and `<meta name="robots" content="noindex">`
  on event pages; the token is never logged (log scrubbing of `/e/*` paths).
- Constant-time hash lookup; lookups of unknown tokens are rate-limited per IP.
- Strict CSP; no third-party scripts except Turnstile on the create page.
- Server-side zod validation on every input; sizes and counts bounded.
- Rate limits (per IP): event creation 10/h, writes 120/min, attachment
  uploads 30/h, token lookups 60/min.
- Secrets only in Vercel env vars; `.env.example` documents names.

### 8.2 Privacy / GDPR

- All data and compute in the EU (Supabase EU, Vercel `fra1`).
- No analytics, no trackers, no third-party fonts loaded from CDNs.
- Privacy policy page (IT/EN): what is stored, why, retention (until deletion),
  how to delete (permanent event delete), contact.
- Data minimization: family names only; no emails or phone numbers.

### 8.3 Performance and UX

- Mobile-first; usable one-handed at a restaurant table.
- Event page interactive in < 2 s on a mid-range phone over 4G.
- Money previews computed client-side instantly with the shared engine.
- Accessible: semantic HTML, labelled inputs, WCAG AA contrast.

### 8.4 Limits

| Limit                        | Value   |
| ---------------------------- | ------- |
| Families per event           | 50      |
| Expenses per event           | 500     |
| Items per expense            | 100     |
| Attachments per expense      | 5       |
| Attachment storage per event | 100 MB  |
| PDF size                     | 5 MB    |
| Image long edge              | 1600 px |

## 9. Open items

- **Domain** for "Pari" (e.g. `pari.app`, `siamopari.it`): check availability and trademark.
- **Satispay ID format:** confirm the allowed charset and length from a few real
  IDs to tighten validation (v1: `[A-Za-z0-9-]{4,64}`).
- **Satispay on desktop:** verify the match link opens sensibly in a desktop
  browser (fallback: QR only).
