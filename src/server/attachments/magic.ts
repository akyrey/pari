import type { AttachmentMime } from "@/lib/attachments/limits";

/** Bytes needed by sniffMime. */
export const SNIFF_BYTES = 12;

const startsWith = (bytes: Uint8Array, offset: number, signature: readonly number[]) =>
  signature.every((value, index) => bytes[offset + index] === value);

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

/** Identifies an allowed attachment type from its leading bytes; null for anything else. */
export function sniffMime(bytes: Uint8Array): AttachmentMime | null {
  if (startsWith(bytes, 0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, 0, ascii("RIFF")) && startsWith(bytes, 8, ascii("WEBP"))) {
    return "image/webp";
  }
  if (startsWith(bytes, 0, ascii("%PDF-"))) return "application/pdf";
  return null;
}
