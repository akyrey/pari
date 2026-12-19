# Pari

_"Siamo pari."_ — split shared expenses from outings between families and friends, and
settle up via Satispay. See [SPEC.md](./SPEC.md), [TASKS.md](./TASKS.md) and
[DECISIONS.md](./DECISIONS.md).

## Development

```sh
pnpm install
pnpm dev            # http://localhost:3000, embedded PGlite database in .data/
pnpm test           # unit + integration tests (Vitest, PGlite)
pnpm test:coverage  # with 80% thresholds
pnpm test:e2e       # Playwright (mobile + desktop projects)
pnpm db:generate    # generate a migration after changing src/db/schema.ts
```

Configuration lives in environment variables; see [.env.example](./.env.example). Nothing is
required for local development.

## Provisioning (owner)

1. **Supabase**: create a project in an EU region (e.g. Frankfurt). Create a **private** Storage
   bucket `attachments`. Copy the transaction-pooler connection string → `DATABASE_URL`, the
   project URL → `SUPABASE_URL`, the service-role key → `SUPABASE_SERVICE_ROLE_KEY`.
2. **Vercel**: import the GitHub repo; region is pinned to `fra1` by `vercel.json`. Set
   `DATABASE_DRIVER=postgres`, `STORAGE_DRIVER=supabase`, the Supabase variables, and generate
   `SIGNING_SECRET` and `CRON_SECRET` (`openssl rand -base64 48`).
3. **Turnstile**: create a widget for the production domain; set `TURNSTILE_SECRET_KEY` and
   `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.
4. Run migrations against Supabase: `DATABASE_DRIVER=postgres DATABASE_URL=… pnpm db:migrate`.
