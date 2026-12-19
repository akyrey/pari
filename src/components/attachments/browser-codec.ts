import type { DecodedImage, ImageCodec } from "@/lib/attachments/prepare";

/**
 * Decodes with createImageBitmap (honouring EXIF orientation) and re-encodes through a
 * canvas. Canvas output carries pixels only, so EXIF, GPS and other metadata are dropped.
 */
export const browserCodec: ImageCodec = {
  async decode(file) {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    return bitmap as ImageBitmap & DecodedImage;
  },
  encode(image, size, mime, quality) {
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) return Promise.reject(new Error("canvas unavailable"));
    context.drawImage(image as ImageBitmap, 0, 0, size.width, size.height);
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("encode failed"))),
        mime,
        quality,
      );
    });
  },
};
