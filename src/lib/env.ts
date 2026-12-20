import "server-only";
import { z } from "zod";

const MIN_SECRET_LENGTH = 32;

const secret = z
  .string()
  .min(MIN_SECRET_LENGTH, `must be at least ${MIN_SECRET_LENGTH} characters`);

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    APP_URL: z.url().default("http://localhost:3000"),
    DATABASE_DRIVER: z.enum(["postgres", "pglite"]).default("pglite"),
    DATABASE_URL: z.url().optional(),
    PGLITE_DATA_DIR: z.string().min(1).default(".data/pglite"),
    STORAGE_DRIVER: z.enum(["supabase", "local"]).default("local"),
    STORAGE_BUCKET: z.string().min(1).default("attachments"),
    LOCAL_STORAGE_DIR: z.string().min(1).default(".data/storage"),
    SUPABASE_URL: z.url().optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
    SIGNING_SECRET: secret.optional(),
    CRON_SECRET: secret.optional(),
    /** Multiplies every rate limit (E2E suites share one address). Keep 1 in production. */
    RATE_LIMIT_SCALE: z.coerce.number().int().min(1).max(1000).default(1),
    /** Shown on /privacy as the data controller's contact (an email or postal address). */
    PRIVACY_CONTACT: z.string().min(3).max(200).optional(),
    TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(1).optional(),
  })
  .superRefine((env, ctx) => {
    const require = (key: keyof typeof env, reason: string) => {
      if (!env[key]) ctx.addIssue({ code: "custom", path: [key], message: `required ${reason}` });
    };
    if (env.DATABASE_DRIVER === "postgres")
      require("DATABASE_URL", "when DATABASE_DRIVER=postgres");
    if (env.STORAGE_DRIVER === "supabase") {
      require("SUPABASE_URL", "when STORAGE_DRIVER=supabase");
      require("SUPABASE_SERVICE_ROLE_KEY", "when STORAGE_DRIVER=supabase");
    }
    // Half a configuration shows a widget the server ignores, or checks tokens nobody can get.
    if (env.TURNSTILE_SECRET_KEY && !env.NEXT_PUBLIC_TURNSTILE_SITE_KEY)
      require("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "with TURNSTILE_SECRET_KEY");
    if (env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !env.TURNSTILE_SECRET_KEY)
      require("TURNSTILE_SECRET_KEY", "with NEXT_PUBLIC_TURNSTILE_SITE_KEY");
    if (env.NODE_ENV === "production") {
      require("SIGNING_SECRET", "in production");
      require("CRON_SECRET", "in production");
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Validates raw environment variables. Error messages name variables, never values. */
export function parseEnv(raw: Record<string, string | undefined>): Env {
  // Empty assignments (`KEY=` copied from .env.example) mean "unset".
  const cleaned = Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== ""));
  const result = envSchema.safeParse(cleaned);
  if (result.success) return result.data;
  const problems = result.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid environment configuration — ${problems}`);
}

let cached: Env | undefined;

/** Lazily parsed process environment, so importing this module never throws at build time. */
export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
