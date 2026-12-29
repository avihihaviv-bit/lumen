/** Text cut in the middle of an emoji can't be encoded: the broken half is replaced. */
export const wellFormed = (s: string) => new TextDecoder().decode(new TextEncoder().encode(s));

/** A Content-Disposition header that works for Hebrew names, quotes and emoji. */
export function contentDisposition(kind: "attachment" | "inline", name: string) {
  const clean = wellFormed(name).replace(/[\u0000-\u001f\u007f/\\]/g, "_");
  const ascii = clean.replace(/[^\x20-\x7e]/g, "_").replace(/["%]/g, "");
  const utf8 = encodeURIComponent(clean).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}
