import { MAX_ATTACHMENT_BYTES, type AttachmentMime } from "./limits";

/** SPEC §5.6: long edge of re-encoded images. */
export const MAX_IMAGE_EDGE = 1600;
/** Try lower qualities until the image is under the target (SPEC: ≈ 200–400 KB). */
const QUALITY_STEPS = [0.8, 0.65, 0.5] as const;
const TARGET_IMAGE_BYTES = 500 * 1024;

export type PrepareErrorCode = "heic_unsupported" | "unreadable" | "unsupported" | "too_large";

export class PrepareError extends Error {
  readonly code: PrepareErrorCode;
  constructor(code: PrepareErrorCode) {
    super(code);
    this.name = "PrepareError";
    this.code = code;
  }
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface DecodedImage extends Size {
  close(): void;
}

/** Browser image I/O, injectable for tests. */
export interface ImageCodec {
  decode(file: Blob): Promise<DecodedImage>;
  encode(image: DecodedImage, size: Size, mime: string, quality: number): Promise<Blob>;
}

export interface PreparedUpload {
  readonly blob: Blob;
  readonly mime: AttachmentMime;
}

export function fitWithin(width: number, height: number, maxEdge: number): Size {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

const HEIC = /\.(heic|heif)$/i;
const RASTER_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);

export function classifyFile(
  file: Pick<File, "type" | "name">,
): "image" | "pdf" | "heic" | "unsupported" {
  const type = file.type.toLowerCase();
  if (type === "application/pdf" || (!type && /\.pdf$/i.test(file.name))) return "pdf";
  if (type === "image/heic" || type === "image/heif" || HEIC.test(file.name)) return "heic";
  if (RASTER_TYPES.has(type)) return "image";
  return "unsupported";
}

async function encodeSmallest(codec: ImageCodec, image: DecodedImage, mime: AttachmentMime) {
  const size = fitWithin(image.width, image.height, MAX_IMAGE_EDGE);
  let last: Blob | null = null;
  for (const quality of QUALITY_STEPS) {
    last = await codec.encode(image, size, mime, quality);
    // Browsers silently fall back to PNG for unsupported formats.
    if (last.type !== mime || last.size <= TARGET_IMAGE_BYTES) return last;
  }
  return last;
}

async function reencode(file: File, codec: ImageCodec, isHeic: boolean): Promise<PreparedUpload> {
  let image: DecodedImage;
  try {
    image = await codec.decode(file);
  } catch {
    throw new PrepareError(isHeic ? "heic_unsupported" : "unreadable");
  }
  try {
    for (const mime of ["image/webp", "image/jpeg"] as const) {
      const blob = await encodeSmallest(codec, image, mime);
      if (blob?.type !== mime) continue;
      if (blob.size > MAX_ATTACHMENT_BYTES[mime]) throw new PrepareError("too_large");
      return { blob, mime };
    }
    throw new PrepareError("unreadable");
  } finally {
    image.close();
  }
}

/**
 * Turns a picked file into what gets uploaded: images are decoded and redrawn on a canvas
 * (which drops EXIF/GPS), PDFs pass through unchanged.
 */
export async function prepareUpload(file: File, codec: ImageCodec): Promise<PreparedUpload> {
  const kind = classifyFile(file);
  if (kind === "unsupported") throw new PrepareError("unsupported");
  if (kind === "pdf") {
    if (file.size > MAX_ATTACHMENT_BYTES["application/pdf"]) throw new PrepareError("too_large");
    return { blob: file, mime: "application/pdf" };
  }
  return reencode(file, codec, kind === "heic");
}
