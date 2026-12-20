import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const base = { NODE_ENV: "development" } as const;

describe("parseEnv", () => {
  it("applies local-development defaults when nothing is configured", () => {
    const env = parseEnv({ ...base });
    expect(env.DATABASE_DRIVER).toBe("pglite");
    expect(env.PGLITE_DATA_DIR).toBe(".data/pglite");
    expect(env.STORAGE_DRIVER).toBe("local");
    expect(env.STORAGE_BUCKET).toBe("attachments");
    expect(env.APP_URL).toBe("http://localhost:3000");
  });

  it("treats empty strings (as copied from .env.example) as unset", () => {
    const env = parseEnv({ ...base, DATABASE_URL: "", SUPABASE_URL: "", SIGNING_SECRET: "" });
    expect(env.DATABASE_URL).toBeUndefined();
    expect(env.SIGNING_SECRET).toBeUndefined();
  });

  it("requires DATABASE_URL when the postgres driver is selected", () => {
    expect(() => parseEnv({ ...base, DATABASE_DRIVER: "postgres" })).toThrow(/DATABASE_URL/);
  });

  it("accepts a postgres configuration", () => {
    const env = parseEnv({
      ...base,
      DATABASE_DRIVER: "postgres",
      DATABASE_URL: "postgres://u:p@localhost:5432/db",
    });
    expect(env.DATABASE_URL).toBe("postgres://u:p@localhost:5432/db");
  });

  it("requires Supabase credentials when the supabase storage driver is selected", () => {
    expect(() => parseEnv({ ...base, STORAGE_DRIVER: "supabase" })).toThrow(/SUPABASE_URL/);
  });

  it("requires both Turnstile keys or neither, so the widget and the check agree", () => {
    expect(() => parseEnv({ ...base, TURNSTILE_SECRET_KEY: "secret" })).toThrow(
      /NEXT_PUBLIC_TURNSTILE_SITE_KEY/,
    );
    expect(() => parseEnv({ ...base, NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site" })).toThrow(
      /TURNSTILE_SECRET_KEY/,
    );
    expect(
      parseEnv({ ...base, TURNSTILE_SECRET_KEY: "s", NEXT_PUBLIC_TURNSTILE_SITE_KEY: "k" })
        .TURNSTILE_SECRET_KEY,
    ).toBe("s");
  });

  it("rejects production without the secrets it needs", () => {
    expect(() => parseEnv({ NODE_ENV: "production" })).toThrow(/SIGNING_SECRET/);
  });

  it("accepts a complete production configuration", () => {
    const env = parseEnv({
      NODE_ENV: "production",
      APP_URL: "https://pari.example",
      DATABASE_DRIVER: "postgres",
      DATABASE_URL: "postgres://u:p@db.example:5432/db",
      STORAGE_DRIVER: "supabase",
      SUPABASE_URL: "https://abc.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
      SIGNING_SECRET: "x".repeat(32),
      CRON_SECRET: "y".repeat(32),
      TURNSTILE_SECRET_KEY: "turnstile-secret",
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "turnstile-site",
    });
    expect(env.STORAGE_DRIVER).toBe("supabase");
  });

  it("reports every invalid variable by name without echoing values", () => {
    let message = "";
    try {
      parseEnv({ ...base, APP_URL: "not a url", SIGNING_SECRET: "short-secret-value" });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/APP_URL/);
    expect(message).toMatch(/SIGNING_SECRET/);
    expect(message).not.toContain("short-secret-value");
  });
});
