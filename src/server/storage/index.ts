import "server-only";
import { env, type Env } from "@/lib/env";
import { createLocalStorage, type LocalStorage } from "./local";
import { createSupabaseStorage } from "./supabase";
import type { StorageDriver } from "./types";

/** Used only outside production when SIGNING_SECRET is unset (production requires it). */
const DEV_SIGNING_SECRET = "pari-development-only-signing-secret";

export function signingSecret(config: Env = env()): string {
  if (config.SIGNING_SECRET) return config.SIGNING_SECRET;
  if (config.NODE_ENV === "production") throw new Error("SIGNING_SECRET is required");
  return DEV_SIGNING_SECRET;
}

export function createStorage(config: Env): StorageDriver {
  if (config.STORAGE_DRIVER === "supabase") {
    return createSupabaseStorage({
      url: config.SUPABASE_URL ?? "",
      serviceKey: config.SUPABASE_SERVICE_ROLE_KEY ?? "",
      bucket: config.STORAGE_BUCKET,
    });
  }
  return createLocalStorage({ dir: config.LOCAL_STORAGE_DIR, secret: signingSecret(config) });
}

let cached: StorageDriver | undefined;

export function getStorage(): StorageDriver {
  cached ??= createStorage(env());
  return cached;
}

/** The local driver, or null when files live in Supabase (the local file route is then off). */
export function getLocalStorage(): LocalStorage | null {
  const storage = getStorage();
  return "verifyRequest" in storage ? (storage as LocalStorage) : null;
}
