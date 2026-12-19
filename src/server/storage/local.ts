import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { signParams, verifyParams } from "./signing";
import { assertStoragePath, isStoragePath, type StorageDriver, type UploadTarget } from "./types";

export const LOCAL_FILES_ROUTE = "/api/files";
const UPLOAD_TTL_SECONDS = 10 * 60;
/** Read URLs expire on 10-minute boundaries so refreshes reuse the same URL (and cache). */
const READ_EXPIRY_BUCKET_MS = 10 * 60 * 1000;

type Operation = "put" | "get";

export interface VerifiedRequest {
  readonly path: string;
  readonly mime: string;
  readonly maxBytes: number;
}

/** Filesystem storage for development and E2E; URLs point at our own signed route handler. */
export interface LocalStorage extends StorageDriver {
  verifyRequest(
    query: Readonly<Record<string, string>>,
    op: Operation,
    now?: number,
  ): VerifiedRequest | null;
  write(path: string, bytes: Uint8Array): Promise<void>;
}

const isMissing = (error: unknown) =>
  error instanceof Error && "code" in error && error.code === "ENOENT";

export function createLocalStorage(options: { dir: string; secret: string }): LocalStorage {
  const root = resolve(options.dir);
  const fileOf = (path: string) => {
    assertStoragePath(path);
    return join(root, path);
  };
  const signedUrl = (fields: Record<string, string>, ttlSeconds: number, now = Date.now()) =>
    `${LOCAL_FILES_ROUTE}?${new URLSearchParams(signParams(fields, ttlSeconds, options.secret, now))}`;

  return {
    async createUploadUrl(path, mime, maxBytes): Promise<UploadTarget> {
      assertStoragePath(path);
      const fields = { op: "put", path, mime, max: String(maxBytes) };
      return {
        url: signedUrl(fields, UPLOAD_TTL_SECONDS),
        method: "PUT",
        headers: { "Content-Type": mime },
      };
    },

    async createReadUrls(paths, ttlSeconds) {
      // The route derives Content-Type by sniffing the stored (already verified) bytes.
      const now = Math.ceil(Date.now() / READ_EXPIRY_BUCKET_MS) * READ_EXPIRY_BUCKET_MS;
      return new Map(
        paths.map((path) => {
          assertStoragePath(path);
          return [path, signedUrl({ op: "get", path }, ttlSeconds, now)] as const;
        }),
      );
    },

    verifyRequest(query, op, now = Date.now()) {
      const fields = verifyParams(query, options.secret, now);
      if (!fields || fields.op !== op || !isStoragePath(fields.path ?? "")) return null;
      return {
        path: fields.path ?? "",
        mime: fields.mime ?? "",
        maxBytes: Number(fields.max ?? 0),
      };
    },

    async write(path, bytes) {
      const file = fileOf(path);
      await mkdir(dirname(file), { recursive: true });
      // "wx": an upload URL cannot overwrite a file that was already uploaded (and verified).
      await writeFile(file, bytes, { flag: "wx" });
    },

    async read(path, maxBytes) {
      try {
        const file = fileOf(path);
        if ((await stat(file)).size > maxBytes) return "too_large";
        // Type was enforced by the signed upload route, so it is not tracked here.
        return { bytes: new Uint8Array(await readFile(file)), contentType: null };
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    },

    async remove(paths) {
      await Promise.all(paths.map((path) => rm(fileOf(path), { force: true })));
    },
  };
}
