import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Small, safe Markdown renderer (no raw HTML). Supports headings, paragraphs,
 * ordered/unordered lists, blockquotes, fenced code, inline code, bold,
 * italics, links (http/https only) and tables. Text direction is auto per block
 * so mixed Hebrew/English content renders correctly.
 */
export function Markdown({ text, className }: { text: string; className?: string }) {
  return <div className={cn("prose-lumen text-[15px]", className)}>{renderBlocks(text)}</div>;
}

type Item = { indent: number; num: number | null; text: string[] };
const ITEM = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/;
const BLOCK = /^(\s{0,3}#{1,6}\s|\s*```|\s*[-*•]\s|\s*\d+[.)]\s|>|\s*([-*_])(\s*\2){2,}\s*$)/;

/** One list from `at`, with the lists inside it. A numbered list starts from its own first number, so steps with text between them go on counting. */
function renderList(items: Item[], at: number, key: number): [ReactNode, number] {
  const { indent, num } = items[at];
  const rows: ReactNode[] = [];
  let i = at;
  while (i < items.length && items[i].indent >= indent && (items[i].num === null) === (num === null)) {
    const it = items[i++];
    const inner: ReactNode[] = [];
    while (i < items.length && items[i].indent > indent + 1) {
      const [node, next] = renderList(items, i, inner.length);
      inner.push(node);
      i = next;
    }
    rows.push(
      <li key={rows.length}>
        {it.text.map((t, j) => (
          <Fragment key={j}>
            {j > 0 && <br />}
            {inline(t)}
          </Fragment>
        ))}
        {inner}
      </li>,
    );
  }
  const node =
    num === null ? (
      <ul key={key} dir="auto">
        {rows}
      </ul>
    ) : (
      <ol key={key} dir="auto" start={num}>
        {rows}
      </ol>
    );
  return [node, i];
}

function renderBlocks(src: string): ReactNode[] {
  const lines = src.replace(/\r\n/g, "\n").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  let key = 0;
  const isTable = (n: number) => /^\s*\|.*\|\s*$/.test(lines[n]) && n + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[n + 1]);
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push(
        <pre key={key++} dir="ltr">
          <code>{buf.join("\n")}</code>
        </pre>,
      );
      continue;
    }
    const h = line.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*$/);
    if (h) {
      const level = Math.min(3, h[1].length);
      const Tag = (`h${level}` as "h1" | "h2" | "h3");
      out.push(
        <Tag key={key++} dir="auto">
          {inline(h[2])}
        </Tag>,
      );
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      out.push(<hr key={key++} className="my-4 border-border" />);
      i++;
      continue;
    }
    if (ITEM.test(line)) {
      const items: Item[] = [];
      while (i < lines.length) {
        const m = lines[i].match(ITEM);
        if (m) {
          items.push({ indent: m[1].replace(/\t/g, "    ").length, num: /^\d/.test(m[2]) ? parseInt(m[2], 10) : null, text: [m[3]] });
          i++;
        } else if (items.length && lines[i].trim() && /^\s{2,}/.test(lines[i]) && !/^\s*```/.test(lines[i])) {
          // An indented line goes on with the item above it.
          items[items.length - 1].text.push(lines[i++].trim());
        } else if (!lines[i].trim() && i + 1 < lines.length && ITEM.test(lines[i + 1])) i++;
        else break;
      }
      let at = 0;
      while (at < items.length) {
        const [node, next] = renderList(items, at, key++);
        out.push(node);
        at = next;
      }
      continue;
    }
    if (/^>\s?/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ""));
      out.push(
        <blockquote key={key++} dir="auto">
          {inline(buf.join(" "))}
        </blockquote>,
      );
      continue;
    }
    if (isTable(i)) {
      const row = (l: string) => l.trim().replace(/^\||\|$/g, "").replace(/\\\|/g, "\u0001").split("|").map((c) => c.trim().replace(/\u0001/g, "|"));
      const head = row(line);
      i += 2;
      const body: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) body.push(row(lines[i++]));
      out.push(
        <div key={key++} className="overflow-x-auto my-3">
          <table className="w-full text-sm border-collapse" dir="auto">
            <thead>
              <tr>
                {head.map((c, j) => (
                  <th key={j} className="border border-border bg-subtle px-2 py-1.5 text-start font-semibold">
                    {inline(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, j) => (
                    <td key={j} className="border border-border px-2 py-1.5">
                      {inline(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    const buf: string[] = [];
    while (i < lines.length && lines[i].trim() && (!buf.length || !BLOCK.test(lines[i])) && !isTable(i)) buf.push(lines[i++]);
    out.push(
      <p key={key++} dir="auto">
        {buf.map((b, j) => (
          <Fragment key={j}>
            {j > 0 && <br />}
            {inline(b)}
          </Fragment>
        ))}
      </p>,
    );
  }
  return out;
}

const INLINE = /(`[^`]+`|\*\*(?:[^*]|\*(?!\*))+\*\*|__[^_\s][^_]*__|\*[^*\s](?:[^*]*[^*\s])?\*|\[[^\]]+\]\([^)\s]+\))/g;

function inline(text: string): ReactNode[] {
  const parts = text.split(INLINE);
  return parts.map((p, i) => {
    if (!p) return null;
    if (p.startsWith("`") && p.endsWith("`")) return <code key={i}>{p.slice(1, -1)}</code>;
    if ((p.startsWith("**") && p.endsWith("**")) || (p.startsWith("__") && p.endsWith("__"))) return <strong key={i}>{p.slice(2, -2)}</strong>;
    // 2*3*4 is a calculation, not italics.
    if (/^\*[^*]/.test(p) && p.endsWith("*") && (/[\w)]$/.test(parts[i - 1] ?? "") || /^[\w(]/.test(parts[i + 1] ?? ""))) return <Fragment key={i}>{p}</Fragment>;
    if (p.startsWith("*") && p.endsWith("*") && p.length > 2) return <em key={i}>{p.slice(1, -1)}</em>;
    const link = p.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (link) {
      const href = /^https?:\/\//.test(link[2]) ? link[2] : null;
      return href ? (
        <a key={i} href={href} target="_blank" rel="noopener noreferrer">
          {link[1]}
        </a>
      ) : (
        <span key={i}>{link[1]}</span>
      );
    }
    return <Fragment key={i}>{p}</Fragment>;
  });
}
