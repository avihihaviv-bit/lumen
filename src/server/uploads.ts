import "server-only";
import { z } from "zod";
import type { AIContentPart } from "./ai/types";
import { UserFacingError } from "./action";

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"] as const;

export const uploadSchema = z.object({
  name: z.string().max(200),
  mediaType: z.string().max(100),
  size: z.number().int().min(0),
  /** base64 for binary files, raw text for text files */
  data: z.string().max(12 * 1024 * 1024),
});
export type UploadInput = z.infer<typeof uploadSchema>;

/** Converts validated uploads into provider-neutral content parts. */
export function uploadsToParts(files: UploadInput[]): AIContentPart[] {
  const parts: AIContentPart[] = [];
  for (const f of files) {
    if (f.size > MAX_UPLOAD_BYTES) throw new UserFacingError(`הקובץ "${f.name}" גדול מדי (עד 8MB).`);
    if ((IMAGE_TYPES as readonly string[]).includes(f.mediaType)) {
      parts.push({ type: "image", mediaType: f.mediaType as (typeof IMAGE_TYPES)[number], data: f.data });
    } else if (f.mediaType === "application/pdf") {
      parts.push({ type: "pdf", data: f.data, title: f.name });
    } else if (f.mediaType.startsWith("text/") || /\.(md|txt|csv|json)$/i.test(f.name)) {
      parts.push({ type: "text", text: `קובץ "${f.name}":\n"""\n${f.data.slice(0, 80000)}\n"""` });
    } else {
      throw new UserFacingError(`סוג הקובץ "${f.name}" אינו נתמך. נתמכים: PDF, תמונות (PNG/JPG/WebP/GIF) וקובצי טקסט. קובצי Word — יש לשמור כ-PDF.`);
    }
  }
  return parts;
}
