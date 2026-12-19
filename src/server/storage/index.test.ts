import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";
import { createStorage, signingSecret } from "./index";

describe("storage factory", () => {
  it("uses the configured secret, a dev fallback, and refuses production without one", () => {
    expect(signingSecret(parseEnv({ SIGNING_SECRET: "k".repeat(32) }))).toBe("k".repeat(32));
    expect(signingSecret(parseEnv({ NODE_ENV: "development" }))).toMatch(/development/);
    const prod = { ...parseEnv({}), NODE_ENV: "production" as const };
    expect(() => signingSecret(prod)).toThrow(/SIGNING_SECRET/);
  });

  it("builds the configured driver", () => {
    const local = createStorage(parseEnv({ STORAGE_DRIVER: "local" }));
    expect("verifyRequest" in local).toBe(true);
    const supabase = createStorage(
      parseEnv({
        STORAGE_DRIVER: "supabase",
        SUPABASE_URL: "https://x.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "key",
      }),
    );
    expect("verifyRequest" in supabase).toBe(false);
  });
});
