/** Where and how the browser sends the file bytes. */
export interface UploadTarget {
  readonly url: string;
  readonly method: "PUT";
  readonly headers: Readonly<Record<string, string>>;
}

export interface StoredObject {
  readonly bytes: Uint8Array;
  readonly contentType: string | null;
}

/** Private object storage for attachments. Paths always look like `events/<uuid>/<uuid>`. */
export interface StorageDriver {
  createUploadUrl(path: string, mime: string, maxBytes: number): Promise<UploadTarget>;
  /** Short-lived read URLs keyed by path; paths that cannot be signed are omitted. */
  createReadUrls(paths: readonly string[], ttlSeconds: number): Promise<Map<string, string>>;
  /**
   * The object's bytes and the Content-Type storage recorded for it (null if not tracked),
   * "too_large" without buffering past `maxBytes`, or null when it does not exist.
   */
  read(path: string, maxBytes: number): Promise<StoredObject | "too_large" | null>;
  /** Deletes objects; missing ones are ignored. */
  remove(paths: readonly string[]): Promise<void>;
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const STORAGE_PATH = new RegExp(`^events/${UUID}/${UUID}$`);

export function isStoragePath(path: string): boolean {
  return STORAGE_PATH.test(path);
}

export function assertStoragePath(path: string): void {
  if (!isStoragePath(path)) throw new Error("Invalid storage path");
}

export function storagePath(eventId: string, attachmentId: string): string {
  const path = `events/${eventId}/${attachmentId}`;
  assertStoragePath(path);
  return path;
}
