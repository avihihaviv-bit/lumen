import type { Lesson, Slide } from "./types";

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);
/** The deck's inline marks: **bold**, ==highlight==, [[left-to-right text]]. Input is escaped first. */
export const inline = (s: unknown) =>
  esc(String(s ?? ""))
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/==(.+?)==/g, "<mark>$1</mark>")
    .replace(/\[\[(.+?)\]\]/g, '<span dir="ltr" class="ltr">$1</span>');

const str = (v: unknown) => (typeof v === "string" ? v : "");
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const isTips = (s: Slide) => s.type === "concept" && /טיפ/.test(`${str(s.kicker)} ${str(s.title)}`);
const isSheetTable = (s: Slide) => s.type === "table" && /נוסח|סיכום|מבט על|formula/i.test(`${str(s.kicker)} ${str(s.title)}`);

export type Sheet = {
  title: string;
  tips: { points: string[]; note: string }[];
  mistakes: { wrong: string; right: string; why: string }[];
  tables: { title: string; headers: string[]; rows: string[][] }[];
  summary: string[];
};

/** The test-prep sheet of a lesson: its tips, its common mistakes, its key tables and its summary — all from the deck itself. */
export function lessonSheet(l: Lesson): Sheet {
  const s = l.slides;
  return {
    title: l.title,
    tips: s.filter(isTips).map((x) => ({ points: list(x.points), note: str(x.note) })),
    mistakes: s
      .filter((x) => x.type === "mistakes")
      .flatMap((x) => (Array.isArray(x.items) ? (x.items as Record<string, unknown>[]) : []))
      .map((m) => ({ wrong: str(m.wrong), right: str(m.right), why: str(m.why) })),
    tables: s.filter(isSheetTable).map((x) => ({ title: str(x.title), headers: list(x.headers), rows: Array.isArray(x.rows) ? (x.rows as unknown[]).map(list) : [] })),
    summary: s.filter((x) => x.type === "summary").flatMap((x) => list(x.points)),
  };
}

/** A printable page (A4) of the sheet. */
export function renderSheetPage(sh: Sheet, theme: "light" | "dark" = "light") {
  const sec = (icon: string, title: string, body: string) => (body ? `<section><h2>${icon} ${esc(title)}</h2>${body}</section>` : "");
  const tips = sh.tips.map((t) => `<ul>${t.points.map((p) => `<li>${inline(p)}</li>`).join("")}</ul>${t.note ? `<p class="note">💬 ${inline(t.note)}</p>` : ""}`).join("");
  const mistakes = sh.mistakes.length
    ? `<div class="mistakes">${sh.mistakes.map((m) => `<div class="m"><div class="wrong">✗ ${inline(m.wrong)}</div><div class="right">✓ ${inline(m.right)}</div>${m.why ? `<div class="why">${inline(m.why)}</div>` : ""}</div>`).join("")}</div>`
    : "";
  const tables = sh.tables
    .map((t) => `<h3>${inline(t.title)}</h3><table><thead><tr>${t.headers.map((h) => `<th>${inline(h)}</th>`).join("")}</tr></thead><tbody>${t.rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`)
    .join("");
  const summary = sh.summary.length ? `<ul class="sum">${sh.summary.map((p) => `<li>${inline(p)}</li>`).join("")}</ul>` : "";
  const empty = !tips && !mistakes && !tables && !summary;
  return `<!doctype html><html lang="he" dir="rtl" data-theme="${theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>טיפים וטעויות · ${esc(sh.title)}</title>
<style>
:root{--bg:#fff;--fg:#1f2433;--muted:#5b6275;--line:#e3e6ee;--soft:#f5f7fb;--ok:#15803d;--okbg:#ecfdf3;--bad:#b42318;--badbg:#fef3f2;--acc:#4f46e5;--mark:#fef08a}
[data-theme=dark]{--bg:#0f1220;--fg:#e8eaf2;--muted:#a3a9bd;--line:#2a3045;--soft:#171b2e;--ok:#4ade80;--okbg:#0f2a1c;--bad:#fca5a5;--badbg:#2e1416;--acc:#a5b4fc;--mark:#713f12}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;padding:18px}
main{max-width:820px;margin:0 auto}h1{font-size:1.5rem;margin:0 0 2px}.sub{color:var(--muted);margin:0 0 14px;font-size:.9rem}
h2{font-size:1.15rem;margin:22px 0 8px;padding-bottom:4px;border-bottom:2px solid var(--line)}h3{font-size:1rem;margin:12px 0 6px}
ul{margin:0;padding-inline-start:1.3rem}li{margin:3px 0}.note{background:var(--soft);border-radius:10px;padding:8px 12px;margin:8px 0 0}
mark{background:var(--mark);color:inherit;border-radius:3px;padding:0 2px}.ltr{unicode-bidi:isolate;font-family:ui-sans-serif,system-ui,sans-serif}
.mistakes{display:grid;gap:8px}.m{border:1px solid var(--line);border-radius:12px;padding:8px 12px;break-inside:avoid}
.wrong{color:var(--bad);text-decoration:line-through;text-decoration-thickness:1px}.right{color:var(--ok);font-weight:600}.why{color:var(--muted);font-size:.92rem}
table{border-collapse:collapse;width:100%;font-size:.94rem;break-inside:avoid}th,td{border:1px solid var(--line);padding:5px 8px;text-align:start;vertical-align:top}th{background:var(--soft)}
.bar{display:flex;gap:8px;margin-bottom:10px}button{font:inherit;border:1px solid var(--line);background:var(--soft);color:var(--fg);border-radius:10px;padding:6px 14px;cursor:pointer}
.empty{color:var(--muted)}
@media print{.bar{display:none}body{padding:0;background:#fff;color:#000}section{break-inside:avoid-page}}
</style></head><body><main>
<div class="bar"><button onclick="print()">🖨️ הדפסה / שמירה כ-PDF</button></div>
<h1>💡 טיפים למבחן וטעויות נפוצות</h1><p class="sub">${esc(sh.title)} · דף חזרה לפני מבחן</p>
${sec("💡", "טיפים למבחן", tips)}${sec("⚠️", "טעויות נפוצות — ככה לא, ככה כן", mistakes)}${sec("📐", "טבלאות ונוסחאות", tables)}${sec("📌", "הכי חשוב לזכור", summary)}
${empty ? '<p class="empty">למצגת הזאת עוד אין דף טיפים או טעויות נפוצות.</p>' : ""}
</main></body></html>`;
}
