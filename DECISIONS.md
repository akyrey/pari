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
