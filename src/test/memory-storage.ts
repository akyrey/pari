import type { StorageDriver } from "@/server/storage/types";

/** In-memory StorageDriver for tests; `objects` is exposed so tests can simulate uploads. */
export function createMemoryStorage() {
  const objects = new Map<string, Uint8Array>();
  const driver: StorageDriver = {
    async createUploadUrl(path, mime) {
      return { url: `memory://${path}`, method: "PUT", headers: { "Content-Type": mime } };
    },
    async createReadUrls(paths) {
      return new Map(paths.filter((p) => objects.has(p)).map((p) => [p, `memory://${p}`]));
    },
    async read(path) {
      return objects.get(path) ?? null;
    },
    async remove(paths) {
      paths.forEach((path) => objects.delete(path));
    },
  };
  return { driver, objects };
}
