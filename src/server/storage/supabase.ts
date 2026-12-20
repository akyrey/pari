import { assertStoragePath, type StorageDriver } from "./types";

interface SupabaseOptions {
  readonly url: string;
  readonly serviceKey: string;
  readonly bucket: string;
  readonly fetch?: typeof fetch;
}

interface SignedEntry {
  readonly path: string | null;
  readonly signedURL: string | null;
  readonly error: string | null;
}

async function readCapped(response: Response, maxBytes: number) {
  if (Number(response.headers.get("content-length") ?? 0) > maxBytes) {
    await response.body?.cancel();
    return null;
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body?.getReader();
  for (;;) {
    const chunk = reader ? await reader.read() : { done: true as const, value: undefined };
    if (chunk.done) return Buffer.concat(chunks);
    size += chunk.value.length;
    if (size > maxBytes) {
      await reader?.cancel();
      return null;
    }
    chunks.push(chunk.value);
  }
}

/** A hung storage call must not hold a request (or an event lock) until the platform timeout. */
const STORAGE_TIMEOUT_MS = 15_000;

/** Supabase Storage over its REST API (private bucket, service-role key, server side only). */
export function createSupabaseStorage(options: SupabaseOptions): StorageDriver {
  const doFetch = options.fetch ?? fetch;
  const api = `${options.url.replace(/\/$/, "")}/storage/v1`;
  const bucket = encodeURIComponent(options.bucket);

  const request = async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${options.serviceKey}`);
    headers.set("apikey", options.serviceKey);
    if (init.body) headers.set("Content-Type", "application/json");
    return doFetch(`${api}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(STORAGE_TIMEOUT_MS),
    });
  };
  const ensureOk = async (response: Response, what: string) => {
    if (!response.ok) throw new Error(`Supabase storage ${what} failed: ${response.status}`);
    return response;
  };

  return {
    async createUploadUrl(path, mime) {
      assertStoragePath(path);
      const response = await ensureOk(
        await request(`/object/upload/sign/${bucket}/${path}`, { method: "POST" }),
        "sign upload",
      );
      const body = (await response.json()) as { url?: unknown };
      if (typeof body.url !== "string") throw new Error("Supabase storage sign upload: no url");
      return { url: `${api}${body.url}`, method: "PUT", headers: { "Content-Type": mime } };
    },

    async createReadUrls(paths, ttlSeconds) {
      if (paths.length === 0) return new Map();
      paths.forEach(assertStoragePath);
      const response = await ensureOk(
        await request(`/object/sign/${bucket}`, {
          method: "POST",
          body: JSON.stringify({ expiresIn: ttlSeconds, paths }),
        }),
        "sign read",
      );
      const entries = (await response.json()) as readonly SignedEntry[];
      return new Map(
        entries
          .filter((entry) => !entry.error && entry.path && entry.signedURL)
          .map((entry) => [entry.path ?? "", `${api}${entry.signedURL}`] as const),
      );
    },

    async read(path, maxBytes) {
      assertStoragePath(path);
      const response = await request(`/object/authenticated/${bucket}/${path}`);
      // Supabase answers 400 with a not_found body for missing objects.
      if (response.status === 404 || response.status === 400) return null;
      await ensureOk(response, "read");
      const bytes = await readCapped(response, maxBytes);
      if (!bytes) return "too_large";
      return { bytes: new Uint8Array(bytes), contentType: response.headers.get("content-type") };
    },

    async remove(paths) {
      if (paths.length === 0) return;
      paths.forEach(assertStoragePath);
      await ensureOk(
        await request(`/object/${bucket}`, {
          method: "DELETE",
          body: JSON.stringify({ prefixes: paths }),
        }),
        "remove",
      );
    },
  };
}
