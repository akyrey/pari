const MB = 1024 * 1024;

export const ATTACHMENT_MIMES = ["image/webp", "image/jpeg", "application/pdf"] as const;
export type AttachmentMime = (typeof ATTACHMENT_MIMES)[number];

/** SPEC §8.4. Shared by the browser pipeline and the server checks. */
export const ATTACHMENTS_PER_EXPENSE = 5;
export const ATTACHMENT_BYTES_PER_EVENT = 100 * MB;
export const MAX_ATTACHMENT_BYTES: Readonly<Record<AttachmentMime, number>> = {
  // Images are re-encoded to ~200–400 KB in the browser; this only bounds a misbehaving client.
  "image/webp": 3 * MB,
  "image/jpeg": 3 * MB,
  "application/pdf": 5 * MB,
};
