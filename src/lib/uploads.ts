/**
 * The most that can be sent with one request, for all its files together. The hosting takes requests of up to 4.5 MB,
 * and a file grows by a third on the way.
 */
export const UPLOAD_MAX = 3 * 1024 * 1024;

/** Shrinks a photo before upload (JPEG/WebP), so it is light enough to send. GIFs and small images stay as they are. */
export async function shrinkImage(f: File, max = 1600): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size < 300_000) return f;
  try {
    const bmp = await createImageBitmap(f);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const type = f.type === "image/png" ? "image/webp" : "image/jpeg";
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, type, 0.85));
    if (!blob || blob.size >= f.size) return f;
    // A browser that can't write WebP gives a PNG instead.
    const ext = { "image/webp": ".webp", "image/jpeg": ".jpg", "image/png": ".png" }[blob.type] ?? "";
    return new File([blob], f.name.replace(/\.\w+$/, "") + ext, { type: blob.type });
  } catch {
    return f;
  }
}
