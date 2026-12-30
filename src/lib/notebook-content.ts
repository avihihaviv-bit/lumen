/**
 * Notebook page content. New pages are stored as editor HTML; pages written before the rich editor
 * are plain text. These helpers work on both, on the server and in the browser (no DOM needed).
 */

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);

/** True for editor HTML; false for the old plain-text pages. */
export const isHtml = (s: string) => /^\s*<(p|h[1-6]|ul|ol|table|blockquote|figure|hr|div|pre|img)[\s>/]/i.test(s);

/** Plain text → paragraphs (one per line), for old pages. */
export function plainToHtml(text: string): string {
  if (!text.trim()) return "";
  return text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => (l.trim() ? `<p>${escapeHtml(l)}</p>` : "<p></p>"))
    .join("");
}

/** Whatever is stored → HTML for the editor. */
export const toEditorHtml = (content: string) => (isHtml(content) ? content : plainToHtml(content));

const LAYER = /<figure[^>]*data-layer="page"[^>]*>[\s\S]*?<\/figure>/gi;
/** Shapes drawn straight on the page are kept after its text, in one figure. Page content → the text and the shapes. */
export function splitLayer(content: string): { html: string; shapes: unknown[] } {
  const shapes: unknown[] = [];
  const html = content.replace(LAYER, (f) => {
    try {
      const v = JSON.parse((f.match(/data-drawing="([^"]*)"/)?.[1] ?? "[]").replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ENT[e]));
      if (Array.isArray(v)) shapes.push(...v.filter((x) => x && typeof x === "object"));
    } catch {}
    return "";
  });
  return { html, shapes };
}
/** The text of the page and the shapes on it → page content. */
export const joinLayer = (html: string, shapes: unknown[]) =>
  shapes.length ? `${html ? toEditorHtml(html) : "<p></p>"}<figure data-drawing="${escapeHtml(JSON.stringify(shapes))}" data-layer="page"></figure>` : html;

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };

/** The words written in a drawing's shapes and labels, still escaped (contentToText unescapes at the end). */
function drawingWords(figure: string): string {
  try {
    const json = (figure.match(/data-drawing="([^"]*)"/)?.[1] ?? "[]").replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ENT[e]);
    const words = (JSON.parse(json) as { s?: unknown }[]).map((x) => (typeof x?.s === "string" ? x.s.replace(/\s+/g, " ").trim() : "")).filter(Boolean);
    return words.length ? `: ${escapeHtml(words.join(", "))}` : "";
  } catch {
    return "";
  }
}

/** List marks, table lines, dividers and the notes that stand for pictures are not words. */
export const countWords = (content: string) =>
  contentToText(content)
    .replace(/\[(?:תמונה|קובץ:[^\]]*|ציור)\]/g, " ")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** Page content → readable text (for the AI tutor, search snippets and word counts). Of a drawing, only the words in it. */
export function contentToText(content: string): string {
  if (!isHtml(content)) return content.trim();
  return content
    .replace(/<figure[^>]*data-drawing[\s\S]*?<\/figure>/gi, (f) => `\n[ציור${drawingWords(f)}]\n`)
    .replace(/<img[^>]*>/gi, "\n[תמונה]\n")
    .replace(/<div[^>]*data-file[^>]*>([\s\S]*?)<\/div>/gi, "\n[קובץ: $1]\n")
    .replace(/<(td|th)([^>]*)>\s*<p[^>]*>/gi, "<$1$2>")
    .replace(/<\/p>\s*<\/(td|th|li)>/gi, "</$1>")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n")
    .replace(/<\/(td|th)>\s*<(td|th)[^>]*>/gi, " | ")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<\/(p|h[1-6]|li|tr|blockquote|pre)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    // x² must not be read as x2.
    .replace(/<sup>(.*?)<\/sup>/gi, (_, t: string) => (/^\d$/.test(t) ? "⁰¹²³⁴⁵⁶⁷⁸⁹"[+t] : `^${/^[\p{L}\d]$/u.test(t) ? t : `(${t})`}`))
    .replace(/<sub>(.*?)<\/sub>/gi, (_, t: string) => (/^\d$/.test(t) ? "₀₁₂₃₄₅₆₇₈₉"[+t] : `_${/^[\p{L}\d]$/u.test(t) ? t : `(${t})`}`))
    .replace(/<hr[^>]*>/gi, "\n———\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ENT[e])
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Inline Markdown (already escaped) → HTML: bold, italics, code, links as text. */
function inline(s: string) {
  return s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "<strong>$2</strong>")
    .replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, "$1<em>$2</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

/** Markdown (summaries, notes from the library) → notebook HTML with real headings, lists and tables. */
export function markdownToHtml(md: string): string {
  const lines = escapeHtml(md.replace(/\r\n/g, "\n")).split("\n");
  const out: string[] = [];
  let i = 0;
  const isRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
  const isSep = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
  const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim()));
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*```/.test(l)) {
      const code: string[] = [];
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) code.push(lines[i]);
      i++;
      out.push(`<pre><code>${code.join("\n")}</code></pre>`);
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(l);
    if (h) {
      out.push(`<h${Math.min(3, Math.max(2, h[1].length))}>${inline(h[2].trim())}</h${Math.min(3, Math.max(2, h[1].length))}>`);
      i++;
      continue;
    }
    if (isRow(l) && i + 1 < lines.length && isSep(lines[i + 1])) {
      const head = cells(l);
      const body: string[][] = [];
      for (i += 2; i < lines.length && isRow(lines[i]); i++) body.push(cells(lines[i]));
      const row = (cs: string[], tag: string) => `<tr>${cs.map((c) => `<${tag}><p>${c}</p></${tag}>`).join("")}</tr>`;
      out.push(`<table><tbody>${row(head, "th")}${body.map((r) => row(r, "td")).join("")}</tbody></table>`);
      continue;
    }
    const list = /^\s*([-*+]|\d+[.)])\s+/.exec(l);
    if (list) {
      const ordered = /\d/.test(list[1]);
      // A list that goes on after a table or a sub-list keeps its numbers.
      const start = ordered ? parseInt(list[1], 10) : 1;
      const items: string[] = [];
      while (i < lines.length && (ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*+]\s+/).test(lines[i])) items.push(`<li><p>${inline(lines[i++].replace(/^\s*([-*+]|\d+[.)])\s+/, ""))}</p></li>`);
      out.push(ordered ? `<ol${start > 1 ? ` start="${start}"` : ""}>${items.join("")}</ol>` : `<ul>${items.join("")}</ul>`);
      continue;
    }
    if (/^\s*&gt;\s?/.test(l)) {
      const q: string[] = [];
      while (i < lines.length && /^\s*&gt;\s?/.test(lines[i])) q.push(`<p>${inline(lines[i++].replace(/^\s*&gt;\s?/, ""))}</p>`);
      out.push(`<blockquote>${q.join("")}</blockquote>`);
      continue;
    }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) {
      out.push("<hr>");
      i++;
      continue;
    }
    if (l.trim()) out.push(`<p>${inline(l.trim())}</p>`);
    i++;
  }
  return out.join("");
}
