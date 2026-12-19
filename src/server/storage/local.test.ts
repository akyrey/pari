import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createLocalStorage, LOCAL_FILES_ROUTE, type LocalStorage } from "./local";

const SECRET = "s".repeat(32);
const EVENT = "11111111-1111-4111-8111-111111111111";
const FILE = "22222222-2222-4222-8222-222222222222";
const PATH = `events/${EVENT}/${FILE}`;

const queryOf = (url: string) => Object.fromEntries(new URL(url, "http://x").searchParams);

describe("local storage driver", () => {
  let dir: string;
  let storage: LocalStorage;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pari-storage-"));
    storage = createLocalStorage({ dir, secret: SECRET });
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("issues a signed upload URL that the route can verify for PUT only", async () => {
    const upload = await storage.createUploadUrl(PATH, "image/webp", 1000);
    expect(upload.method).toBe("PUT");
    expect(upload.headers["Content-Type"]).toBe("image/webp");
    expect(upload.url.startsWith(LOCAL_FILES_ROUTE)).toBe(true);
    const query = queryOf(upload.url);
    expect(storage.verifyRequest(query, "put")).toEqual({
      path: PATH,
      mime: "image/webp",
      maxBytes: 1000,
    });
    expect(storage.verifyRequest(query, "get")).toBeNull();
  });

  it("issues read URLs that verify for GET only and expire", async () => {
    const urls = await storage.createReadUrls([PATH], 60);
    const query = queryOf(urls.get(PATH) ?? "");
    expect(storage.verifyRequest({ ...query, path: PATH.replace(/2$/, "3") }, "get")).toBeNull();
    expect(storage.verifyRequest(query, "get")?.path).toBe(PATH);
    expect(storage.verifyRequest(query, "put")).toBeNull();
    expect(storage.verifyRequest(query, "get", Date.now() + 61_000 + 10 * 60_000)).toBeNull();
  });

  it("writes once, reads within a limit and removes objects", async () => {
    expect(await storage.read(PATH, 10)).toBeNull();
    await storage.write(PATH, new Uint8Array([1, 2, 3]));
    await expect(storage.write(PATH, new Uint8Array([4]))).rejects.toThrow();
    expect(await storage.read(PATH, 10)).toEqual({
      bytes: new Uint8Array([1, 2, 3]),
      contentType: null,
    });
    expect(await storage.read(PATH, 2)).toBe("too_large");
    await storage.remove([PATH]);
    expect(await storage.read(PATH, 10)).toBeNull();
    await expect(storage.remove([PATH])).resolves.toBeUndefined();
  });

  it("keeps read URLs stable within a ten-minute window", async () => {
    const first = await storage.createReadUrls([PATH], 3600);
    const second = await storage.createReadUrls([PATH], 3600);
    expect(second.get(PATH)).toBe(first.get(PATH));
  });

  it("rejects paths outside the events/<uuid>/<uuid> layout", async () => {
    for (const bad of ["../etc/passwd", `events/${EVENT}/../../x`, `events/${EVENT}`, "/abs"]) {
      await expect(storage.read(bad, 10)).rejects.toThrow(/storage path/);
      await expect(storage.createUploadUrl(bad, "image/webp", 10)).rejects.toThrow(/storage path/);
    }
  });
});
