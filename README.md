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

1. **Supabase** (EU region, e.g. Frankfurt):
   - Create a **private** Storage bucket `attachments` with a **5 MB** file size limit and
     allowed MIME types `image/webp, image/jpeg, application/pdf`.
   - Copy the **transaction pooler** connection string (port 6543) → `DATABASE_URL`, the project
     URL → `SUPABASE_URL`, the service-role key → `SUPABASE_SERVICE_ROLE_KEY`.
   - Check that daily backups are enabled (Database → Backups); enable PITR if your plan has it.
2. **Vercel**: import the repo; the region is pinned to `fra1` by `vercel.json`, which also
   schedules the daily cleanup cron. Set `DATABASE_DRIVER=postgres`, `STORAGE_DRIVER=supabase`,
   the Supabase variables, `PRIVACY_CONTACT` (shown on /privacy), and generate `SIGNING_SECRET`
   and `CRON_SECRET` with `openssl rand -base64 48`. Leave `RATE_LIMIT_SCALE` unset (1).
3. **Turnstile** (optional but recommended): create a widget for the production domain; set
   `TURNSTILE_SECRET_KEY` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (both or neither: the app refuses half a configuration), then redeploy (the site key and
   the CSP are fixed at build time).
4. **Domain**: add it in Vercel → Domains and point DNS as instructed; update `APP_URL`.

### Database migrations

```sh
DATABASE_DRIVER=postgres DATABASE_URL='…' pnpm db:migrate
```

- Use the **Session pooler** string (`…pooler.supabase.com:5432`, user `postgres.<project-ref>`)
  for migrations, e.g. via `MIGRATION_DATABASE_URL`. The direct host `db.<ref>.supabase.co` is
  IPv6-only and unreachable from many networks. On failure the script now prints the real cause
  and a hint instead of only `Failed query: CREATE SCHEMA …`.
- **If you created the tables by running the SQL files by hand**, run once:

  ```sh
  DATABASE_DRIVER=postgres DATABASE_URL='…' pnpm db:baseline
  ```

  It marks every migration whose tables already exist as applied (same hashes Drizzle uses)
  and lists the ones still missing; `pnpm db:migrate` then applies only those.
