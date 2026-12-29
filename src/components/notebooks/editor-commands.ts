import { Extension, type Editor } from "@tiptap/core";
import type { Node as PMNode, NodeType, ResolvedPos } from "@tiptap/pm/model";
import { NodeSelection, Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { closeHistory } from "@tiptap/pm/history";
import { canJoin } from "@tiptap/pm/transform";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/** What the toolbar does to the page, where the editor's own commands act on more (or other) lines than the ones chosen. */

type ListName = "bulletList" | "orderedList" | "taskList";
const LISTS = new Set(["bulletList", "orderedList", "taskList"]);
const isList = (n: PMNode) => LISTS.has(n.type.name);
export const itemOf = (list: string) => (list === "taskList" ? "taskItem" : "listItem");

/** The innermost list that holds the whole selection, and which of its items are chosen. */
function listAt($from: ResolvedPos, $to: ResolvedPos) {
  for (let d = $from.sharedDepth($to.pos); d > 0; d--) {
    const node = $from.node(d);
    if (node.type.spec.isolating) return null;
    if (isList(node)) return { node, depth: d, pos: $from.before(d), first: $from.index(d), last: $to.index(d) };
  }
  return null;
}

/** Joins the list at `pos` with a list of the same kind that touches it. */
function joinAt(tr: Transaction, pos: number) {
  const $p = tr.doc.resolve(pos);
  if ($p.nodeBefore && $p.nodeAfter && $p.nodeBefore.type === $p.nodeAfter.type && isList($p.nodeAfter) && canJoin(tr.doc, pos)) tr.join(pos);
}

type Line = { from: number; to: number };
/** List items made of lines of text, and where each line of text stood before, in the same order. */
class Items {
  list: PMNode[] = [];
  lines: Line[] = [];
  constructor(private item: NodeType) {}
  /** Remembers where the text of a block that stays as it is stood. */
  keep(node: PMNode, pos: number) {
    if (node.isTextblock) this.lines.push({ from: pos + 1, to: pos + 1 + node.content.size });
    node.descendants((c, p) => {
      if (c.isTextblock) this.lines.push({ from: pos + p + 2, to: pos + p + 2 + c.content.size });
      return !c.isTextblock;
    });
  }
  /** Every written line of a paragraph gets an item of its own, also when Shift+Enter (or a paste) kept them in one paragraph. */
  text(node: PMNode, pos: number, attrs: PMNode["attrs"] | null = null) {
    const cuts: [number, number][] = [];
    let a = 0;
    node.forEach((c, offset) => {
      if (c.type.name !== "hardBreak") return;
      cuts.push([a, offset]);
      a = offset + c.nodeSize;
    });
    cuts.push([a, node.content.size]);
    const paragraph = node.type.schema.nodes.paragraph;
    for (const [from, to] of cuts) {
      const content = node.content.cut(from, to);
      if (cuts.length > 1 && isBlank(content)) continue;
      this.list.push(this.item.create(this.list.length ? null : attrs, paragraph.create(node.type === paragraph ? node.attrs : null, content)));
      this.lines.push({ from: pos + 1 + from, to: pos + 1 + to });
    }
  }
  /** An item that holds several lines is taken apart; a list or a picture inside it stays with the line above it. */
  fromItem(node: PMNode, pos: number) {
    const own = new Items(this.item);
    node.forEach((c, offset) => {
      const at = pos + 1 + offset;
      if (c.type.name === "paragraph") {
        if (!own.list.length || !isBlank(c.content)) own.text(c, at, node.type === this.item ? node.attrs : null);
        return;
      }
      if (!own.list.length) return;
      const last = own.list.length - 1;
      own.list[last] = own.list[last].copy(own.list[last].content.addToEnd(c));
      own.keep(c, at);
    });
    // Blank first line with text after it.
    if (own.list.length > 1 && own.list[0].childCount === 1 && isBlank(own.list[0].firstChild!.content)) {
      own.list.shift();
      own.lines.shift();
    }
    this.list.push(...own.list);
    this.lines.push(...own.lines);
  }
}
const isBlank = (content: PMNode["content"]) => {
  let blank = true;
  content.descendants((n) => {
    if (n.isText ? n.text!.trim() : n.type.name !== "hardBreak") blank = false;
  });
  return blank;
};

/** Puts `parts` instead of what is there, with the same letters selected as before. */
function swap(editor: Editor, from: number, to: number, parts: PMNode[], lines: Line[]) {
  const { state, view } = editor;
  const tr = state.tr.replaceWith(from, to, parts);
  const size = parts.reduce((n, p) => n + p.nodeSize, 0);
  const starts: number[] = [];
  tr.doc.nodesBetween(from, from + size, (n, pos) => {
    if (n.isTextblock && pos >= from) starts.push(pos + 1);
    return !n.isTextblock;
  });
  const place = (pos: number, end: boolean) => {
    if (!lines.length || starts.length !== lines.length) return Math.min(pos, tr.doc.content.size);
    let k = lines.findIndex((l) => pos <= l.to);
    // Between two lines (a blank one that was dropped): the end of the one above, or the start of the one below.
    if (k < 0) k = lines.length - 1;
    else if (end && pos < lines[k].from && k > 0) return starts[k - 1] + lines[k - 1].to - lines[k - 1].from;
    return starts[k] + Math.max(0, Math.min(pos, lines[k].to) - lines[k].from);
  };
  const { empty, from: a, to: b } = state.selection;
  const start = place(a, false);
  tr.setSelection(TextSelection.between(tr.doc.resolve(start), tr.doc.resolve(empty ? start : place(b, true))));
  joinAt(tr, from + size);
  joinAt(tr, from);
  // One undo takes back this change alone, not what was typed just before it.
  view.dispatch(closeHistory(tr.scrollIntoView()));
  view.focus();
  return true;
}

/** All the chosen lines, whatever they are now, become one list. Lines that are all in such a list already leave it. */
function listFromLines(editor: Editor, name: ListName) {
  const { state } = editor;
  const { $from, $to, empty } = state.selection;
  let d = $from.sharedDepth($to.pos);
  while (d > 0 && $from.node(d).isTextblock) d--;
  const holder = $from.node(d);
  if (/^table(Row)?$/.test(holder.type.name) || state.selection instanceof NodeSelection) return false;
  let a = $from.index(d);
  let b = Math.max(a, $to.indexAfter(d) - 1);
  b = Math.min(b, holder.childCount - 1);
  // The selection stops before the first letter of the next line: that line isn't chosen.
  if (!empty && b > a && $to.depth === d + 1 && $to.parentOffset === 0) b--;
  const written = (n: PMNode) => !(n.isTextblock && isBlank(n.content));
  // Empty lines around the text stay empty lines.
  if (b > a) {
    let x = a;
    let y = b;
    while (x < y && !written(holder.child(x))) x++;
    while (y > x && !written(holder.child(y))) y--;
    if (written(holder.child(x))) [a, b] = [x, y];
  }
  const type = state.schema.nodes[name];
  const item = state.schema.nodes[itemOf(name)];
  const from = $from.posAtIndex(a, d);
  const to = $from.posAtIndex(b, d) + holder.child(b).nodeSize;

  let every = true;
  const parts: PMNode[] = [];
  const lines: Line[] = [];
  let open: Items | null = null;
  let count = 0;
  const close = () => {
    if (!open?.list.length) return;
    parts.push(type.create(name === "orderedList" && count ? { start: count + 1 } : null, open.list));
    lines.push(...open.lines);
    count += open.list.length;
    open = null;
  };
  let made = 0;
  for (let i = a, pos = from; i <= b; pos += holder.child(i).nodeSize, i++) {
    const n = holder.child(i);
    if (n.type.name === "paragraph" || n.type.name === "heading") {
      if (b > a && !written(n)) continue;
      every = false;
      (open ??= new Items(item)).text(n, pos);
      made++;
    } else if (isList(n)) {
      const first = i === a && $from.depth > d + 1 ? $from.index(d + 1) : 0;
      const last = i === b && $to.depth > d + 1 ? $to.index(d + 1) : n.childCount - 1;
      if (n.type !== type) every = false;
      const items = (open ??= new Items(item));
      n.forEach((c, offset, k) => {
        // The items above and below the chosen ones are part of the same list, and stay in it.
        const was = items.list.length;
        items.fromItem(c, pos + 1 + offset);
        if (k >= first && k <= last && items.list.length - was > 1) every = false;
      });
      made++;
    } else {
      // A picture, a drawing or a table stays where it is, and the list goes on after it.
      close();
      parts.push(n);
      const kept = new Items(item);
      kept.keep(n, pos);
      lines.push(...kept.lines);
    }
  }
  close();
  if (!made) return false;
  if (every) {
    const plain = parts.flatMap((p) => {
      if (!isList(p)) return [p];
      const out: PMNode[] = [];
      p.forEach((it) => it.forEach((c) => out.push(c)));
      return out;
    });
    return swap(editor, from, to, plain, lines);
  }
  return swap(editor, from, to, parts, lines);
}

/**
 * Turns the chosen lines into a list, changes the kind of the chosen items, or takes them out of their list.
 * Only the chosen items change: the others stay as they are, and the numbers after them go on from where they were.
 */
export function setList(editor: Editor, name: ListName) {
  const { state, view } = editor;
  const { $from, $to } = state.selection;
  const at = listAt($from, $to);
  if (!at) return listFromLines(editor, name) || editor.chain().focus().toggleList(name, itemOf(name)).run();

  const same = at.node.type.name === name;
  // One item that holds several lines: each of them gets its own mark.
  let start0 = at.pos + 1;
  for (let k = 0; k < at.first; k++) start0 += at.node.child(k).nodeSize;
  const apart = new Items(state.schema.nodes[itemOf(name)]);
  let size0 = 0;
  for (let k = at.first; k <= at.last; k++) {
    apart.fromItem(at.node.child(k), start0 + size0);
    size0 += at.node.child(k).nodeSize;
  }
  if (apart.list.length > at.last - at.first + 1) {
    const type = state.schema.nodes[name];
    if (same) return swap(editor, start0, start0 + size0, apart.list, apart.lines);
    const all: PMNode[] = [];
    at.node.forEach((n) => all.push(n));
    const first = (at.node.attrs.start as number | undefined) ?? 1;
    const above = all.slice(0, at.first);
    const below = all.slice(at.last + 1);
    const spare = new Items(state.schema.nodes[itemOf(name)]);
    at.node.forEach((n, offset, k) => {
      if (k === at.first) spare.lines.push(...apart.lines);
      if (k < at.first || k > at.last) spare.keep(n, at.pos + 1 + offset);
    });
    const parts = [
      ...(above.length ? [at.node.type.create(at.node.attrs, above)] : []),
      type.create(null, apart.list),
      ...(below.length ? [at.node.type.create(at.node.type.name === "orderedList" ? { ...at.node.attrs, start: first + at.first } : at.node.attrs, below)] : []),
    ];
    return swap(editor, at.pos, at.pos + at.node.nodeSize, parts, spare.lines);
  }
  const inItem = at.depth > 1 && !!state.doc.resolve(at.pos).parent.type.name.match(/Item$/);
  // Taking an inner item out moves it one level up, which the editor does well.
  if (same && inItem) return editor.chain().focus().liftListItem(itemOf(name)).run();

  const items: PMNode[] = [];
  at.node.forEach((n) => items.push(n));
  const before = items.slice(0, at.first);
  const chosen = items.slice(at.first, at.last + 1);
  const after = items.slice(at.last + 1);
  const start = (at.node.attrs.start as number | undefined) ?? 1;
  const parts: PMNode[] = [];
  if (before.length) parts.push(at.node.type.create(at.node.attrs, before));
  if (same) chosen.forEach((n) => n.forEach((c) => parts.push(c)));
  else {
    const item: NodeType = state.schema.nodes[itemOf(name)];
    parts.push(state.schema.nodes[name].create(null, chosen.map((n) => item.create(null, n.content))));
  }
  if (after.length) parts.push(at.node.type.create(at.node.type.name === "orderedList" ? { ...at.node.attrs, start: start + before.length } : at.node.attrs, after));

  const tr = state.tr.replaceWith(at.pos, at.pos + at.node.nodeSize, parts);
  // The text itself is the same, only what wraps it moved.
  const moved = (pos: number, k: number) => pos + (same ? (before.length ? 1 : -1) - 1 - 2 * (k - at.first) : before.length ? 2 : 0);
  tr.setSelection(TextSelection.create(tr.doc, moved($from.pos, at.first), moved($to.pos, at.last)));
  if (!same) {
    const from = at.pos + (before.length ? parts[0].nodeSize : 0);
    joinAt(tr, from + parts[before.length ? 1 : 0].nodeSize);
    joinAt(tr, from);
  }
  view.dispatch(closeHistory(tr.scrollIntoView()));
  view.focus();
  return true;
}

/**
 * Puts the caret on a new empty line after the current one, so what is added next doesn't cut the text in two.
 * On an empty line of the page there is nothing to do. In a list, the list goes on after the new line.
 */
export function freshLine(editor: Editor) {
  const { state, view } = editor;
  const { $from } = state.selection;
  const line = state.schema.nodes.paragraph.create();
  // The page itself, or the table cell the caret is in.
  let holder = 0;
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.spec.isolating) {
    holder = d;
    break;
  }
  if (holder && $from.node(holder).type.name === "table") return;
  const tr = state.tr;
  if ($from.depth <= holder) {
    // A picture or a drawing is selected: go on after it.
    const pos = state.selection.to;
    tr.insert(pos, line).setSelection(TextSelection.create(tr.doc, pos + 1));
    return view.dispatch(tr);
  }
  const top = holder + 1;
  const block = $from.node(top);
  if (block.type.name === "paragraph" && !block.content.size) {
    if (!state.selection.empty) tr.setSelection(TextSelection.create(tr.doc, $from.pos));
    return view.dispatch(tr);
  }
  let pos = $from.after(top);
  if (isList(block)) {
    const k = $from.index(top);
    if (k < block.childCount - 1) {
      const cut = $from.after(top + 1);
      const start = (block.attrs.start as number | undefined) ?? 1;
      tr.split(cut, 1, [{ type: block.type, attrs: block.type.name === "orderedList" ? { ...block.attrs, start: start + k + 1 } : block.attrs }]);
      pos = cut + 1;
    }
  }
  tr.insert(pos, line).setSelection(TextSelection.create(tr.doc, pos + 1));
  view.dispatch(tr);
}

/** Adds blocks on their own line, with a line after them to go on writing. */
export function addBlocks(editor: Editor, nodes: { type: string; attrs?: Record<string, unknown> }[]) {
  freshLine(editor);
  const { $from } = editor.state.selection;
  const depth = $from.depth;
  const next = depth > 0 ? editor.state.doc.resolve($from.after(depth)).nodeAfter : null;
  editor
    .chain()
    .focus()
    .insertContent(next?.isTextblock ? nodes : [...nodes, { type: "paragraph" }])
    // A block left selected would be replaced by the next letter typed, so the caret goes on after it.
    .command(({ tr }) => {
      if (tr.selection instanceof NodeSelection) tr.setSelection(TextSelection.near(tr.doc.resolve(tr.selection.to), 1));
      return true;
    })
    .run();
}

/** Takes the chosen lines out of every list around them. */
function leaveLists(editor: Editor) {
  for (let i = 0; i < 8; i++) {
    const at = listAt(editor.state.selection.$from, editor.state.selection.$to);
    if (!at) break;
    const before = editor.state.doc;
    setList(editor, at.node.type.name as ListName);
    if (before === editor.state.doc) break;
  }
}

/** Back to plain text. The numbers of the other lines in the list stay as they were. */
export function clearFormat(editor: Editor) {
  leaveLists(editor);
  editor.chain().focus().unsetAllMarks().clearNodes().run();
}

/** Text sizes, next to the usual size of the line. The two biggest take two lines of the paper (see globals.css). */
const SIZES = [0.7, 0.85, 1, 1.25, 1.5, 1.8, 2.2, 2.8];
const sizeIndex = (value: unknown) => {
  const v = typeof value === "string" ? value : "";
  const n = parseFloat(v);
  const em = !n ? 1 : v.endsWith("px") ? n / 16 : v.endsWith("pt") ? n / 12 : v.endsWith("%") ? n / 100 : n;
  return SIZES.reduce((best, s, i) => (Math.abs(s - em) < Math.abs(SIZES[best] - em) ? i : best), 0);
};

/**
 * Makes the marked text one step bigger or smaller, each part from its own size.
 * With nothing marked: the line the caret is in, or what is typed next on an empty line.
 */
export function resizeText(editor: Editor, step: 1 | -1) {
  const { state, view } = editor;
  const { selection } = state;
  const type = state.schema.marks.textStyle;
  const next = (attrs: Record<string, unknown> | undefined) => {
    const size = SIZES[Math.max(0, Math.min(SIZES.length - 1, sizeIndex(attrs?.fontSize) + step))];
    return { ...attrs, fontSize: size === 1 ? null : `${size}em` };
  };
  const plain = (attrs: Record<string, unknown>) => Object.values(attrs).every((v) => v === null || v === undefined || v === "");
  const tr = state.tr;
  const { $from, empty } = selection;
  if (empty && !$from.parent.content.size) {
    const now = (state.storedMarks ?? $from.marks()).find((m) => m.type === type);
    const attrs = next(now?.attrs);
    if (plain(attrs)) tr.removeStoredMark(type);
    else tr.addStoredMark(type.create(attrs));
  } else {
    const ranges = empty ? [{ from: $from.start(), to: $from.end() }] : selection.ranges.map((r) => ({ from: r.$from.pos, to: r.$to.pos }));
    for (const r of ranges)
      state.doc.nodesBetween(r.from, r.to, (n, pos) => {
        if (!n.isText) return;
        const from = Math.max(r.from, pos);
        const to = Math.min(r.to, pos + n.nodeSize);
        const attrs = next(n.marks.find((m) => m.type === type)?.attrs);
        if (plain(attrs)) tr.removeMark(from, to, type);
        else tr.addMark(from, to, type.create(attrs));
      });
  }
  view.dispatch(tr);
  view.focus();
}

/** Text, title or subtitle. A title can't be inside a list, so the line leaves the list first. */
export function setBlock(editor: Editor, v: "p" | "h2" | "h3") {
  if (v !== "p") leaveLists(editor);
  const c = editor.chain().focus();
  if (v === "p") c.setParagraph().run();
  else c.setHeading({ level: v === "h2" ? 2 : 3 }).run();
}

/**
 * A click on blank paper under the writing: adds the empty lines down to the clicked one and puts the caret there,
 * like writing in the middle of a real page.
 */
export function writeAt(editor: Editor, clientY: number) {
  const { state, view } = editor;
  const last = view.dom.lastElementChild;
  if (!last) return false;
  const bottom = last.getBoundingClientRect().bottom;
  const lh = parseFloat(getComputedStyle(view.dom).lineHeight) || 32;
  const n = Math.floor((clientY - bottom) / lh) + 1;
  if (clientY <= bottom || n < 1 || n > 200) return false;
  const end = state.doc.content.size;
  const tr = state.tr.insert(end, Array.from({ length: n }, () => state.schema.nodes.paragraph.create()));
  tr.setSelection(TextSelection.create(tr.doc, tr.doc.content.size - 1));
  view.dispatch(tr);
  view.focus();
  return true;
}

const LTR = /[A-Za-z\u00c0-\u024f\u0370-\u03ff\u0400-\u04ff]/;
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const isLtr = (text: string) => {
  for (const ch of text) {
    if (RTL.test(ch)) return false;
    if (LTR.test(ch)) return true;
  }
  return false;
};
const dirKey = new PluginKey<DecorationSet>("nbDirection");
function directions(doc: PMNode) {
  const out: Decoration[] = [];
  doc.descendants((n, pos) => {
    if (n.isTextblock || isList(n)) {
      if (isLtr(n.textContent)) out.push(Decoration.node(pos, pos + n.nodeSize, { dir: "ltr" }));
      return false;
    }
    return true;
  });
  return DecorationSet.create(doc, out);
}
/** The page is right-to-left; a line (or a list) that starts in English is left-to-right on its own, without turning the whole page. */
export const LineDirection = Extension.create({
  name: "nbDirection",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: dirKey,
        state: {
          init: (_, s: EditorState) => directions(s.doc),
          apply: (tr, old) => (tr.docChanged ? directions(tr.doc) : old),
        },
        props: { decorations: (s) => dirKey.getState(s) },
      }),
    ];
  },
});
