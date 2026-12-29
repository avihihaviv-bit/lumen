import { Extension, type Editor } from "@tiptap/core";
import type { Mark, Node as PMNode, NodeType, ResolvedPos } from "@tiptap/pm/model";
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

export type TextKind = "p" | "h2" | "h3";
/** A title that is only part of a line looks like one, without the whole line being a title. */
const TITLE_SIZE = { h2: "1.5em", h3: "1.25em" };
const titleOf = (marks: readonly Mark[]): TextKind => {
  const size = marks.some((m) => m.type.name === "bold") ? marks.find((m) => m.type.name === "textStyle")?.attrs.fontSize : null;
  return size === TITLE_SIZE.h2 ? "h2" : size === TITLE_SIZE.h3 ? "h3" : "p";
};
const kindOfBlock = (n: PMNode): TextKind => (n.type.name === "heading" ? (n.attrs.level === 2 ? "h2" : "h3") : "p");

/** What the chosen text is now. Empty when it holds more than one kind. */
export function textKind(state: EditorState): TextKind | "" {
  const { selection, doc, storedMarks } = state;
  const { $from, empty } = selection;
  const line = kindOfBlock($from.parent);
  if (empty) return line === "p" ? titleOf(storedMarks ?? $from.marks()) : line;
  const kinds = new Set<TextKind>();
  for (const r of selection.ranges)
    doc.nodesBetween(r.$from.pos, r.$to.pos, (n, pos, parent) => {
      if (!n.isText || !parent || Math.min(r.$to.pos, pos + n.nodeSize) <= Math.max(r.$from.pos, pos)) return;
      const block = kindOfBlock(parent);
      kinds.add(block === "p" ? titleOf(n.marks) : block);
    });
  return kinds.size > 1 ? "" : ([...kinds][0] ?? line);
}

/** The written lines of a block: Shift+Enter starts a new line inside the same block. */
function writtenLines(block: PMNode, pos: number): Line[] {
  const lines: Line[] = [];
  let from = pos + 1;
  block.forEach((c, offset) => {
    if (c.type.name !== "hardBreak") return;
    lines.push({ from, to: pos + 1 + offset });
    from = pos + 1 + offset + c.nodeSize;
  });
  lines.push({ from, to: pos + 1 + block.content.size });
  return lines;
}

/** Makes a piece of text look like a title, or takes that look off it. Its other formatting stays. */
function dress(tr: Transaction, from: number, to: number, v: TextKind) {
  const { textStyle, bold } = tr.doc.type.schema.marks;
  tr.doc.nodesBetween(from, to, (n, pos) => {
    if (!n.isText) return;
    const a = Math.max(from, pos);
    const b = Math.min(to, pos + n.nodeSize);
    if (b <= a) return;
    const was = titleOf(n.marks);
    if (v === "p" && was === "p") return;
    const attrs = { ...n.marks.find((m) => m.type === textStyle)?.attrs, fontSize: v === "p" ? null : TITLE_SIZE[v] };
    if (Object.values(attrs).some((x) => x)) tr.addMark(a, b, textStyle.create(attrs));
    else tr.removeMark(a, b, textStyle);
    if (v === "p") tr.removeMark(a, b, bold);
    else tr.addMark(a, b, bold.create());
  });
}

/** The chosen words, when they are only a part of their line. With nothing marked: the part-of-a-line title the caret is in. */
function partOfLine(state: EditorState): Line | null {
  const { selection } = state;
  const { $from, $to, empty } = selection;
  if (!(selection instanceof TextSelection) || !$from.sameParent($to) || !$from.parent.isTextblock || $from.parent.type.spec.code) return null;
  const line = writtenLines($from.parent, $from.before()).find((l) => $from.pos >= l.from && $to.pos <= l.to);
  if (!line) return null;
  let { from, to } = selection;
  if (empty) {
    const kind = titleOf($from.marks());
    if (kind === "p" || kindOfBlock($from.parent) !== "p") return null;
    const runs: Line[] = [];
    state.doc.nodesBetween(line.from, line.to, (n, pos) => {
      if (!n.isText || titleOf(n.marks) !== kind) return;
      const last = runs[runs.length - 1];
      if (last?.to === pos) last.to = pos + n.nodeSize;
      else runs.push({ from: pos, to: pos + n.nodeSize });
    });
    const run = runs.find((r) => from >= r.from && from <= r.to);
    if (!run) return null;
    ({ from, to } = run);
  }
  const rest = state.doc.textBetween(line.from, from) + state.doc.textBetween(to, line.to);
  return rest.trim() && state.doc.textBetween(from, to).trim() ? { from, to } : null;
}

/**
 * Text, title or subtitle, for what is chosen and nothing else: some words, one line or several lines.
 * A whole line that becomes a title leaves its list first, as a title can't be inside a list.
 */
export function setBlock(editor: Editor, v: TextKind) {
  const { view } = editor;
  const part = partOfLine(editor.state);
  if (part) {
    const { state } = editor;
    const { $from } = state.selection;
    const tr = state.tr;
    const was = kindOfBlock($from.parent);
    if (was !== "p") {
      // The rest of the title goes on looking like one.
      dress(tr, $from.start(), $from.end(), was);
      tr.setNodeMarkup($from.before(), state.schema.nodes.paragraph, { textAlign: $from.parent.attrs.textAlign });
    }
    dress(tr, part.from, part.to, v);
    view.dispatch(closeHistory(tr));
    view.focus();
    return;
  }

  if (v !== "p") leaveLists(editor);
  const { state } = editor;
  const { selection } = state;
  const tr = state.tr;
  const { paragraph, heading } = state.schema.nodes;
  const chosen: Line[] = [];
  const cuts: number[] = [];
  for (const r of selection.ranges) {
    const [from, to] = [r.$from.pos, r.$to.pos];
    state.doc.nodesBetween(from, to, (n, pos) => {
      if (!n.isTextblock) return true;
      const lines = writtenLines(n, pos);
      const mine = lines.map((l) => {
        if (from > l.to || to < l.from) return false;
        // A selection that only touches the edge of a line doesn't choose it.
        return from === to || !((to === l.from && from < l.from) || (from === l.to && to > l.to));
      });
      if (!mine.includes(true)) return false;
      const changes = kindOfBlock(n) !== v || n.type.spec.code;
      lines.forEach((l, i) => {
        if (mine[i]) chosen.push(l);
        if (i && changes && (mine[i] || mine[i - 1])) cuts.push(l.from - 1);
      });
      return false;
    });
  }
  // Lines of one paragraph come apart, so the others in it stay as they are.
  for (const at of cuts.sort((x, y) => y - x)) tr.delete(at, at + 1).split(at);
  const split = tr.mapping.maps.length;
  for (const l of chosen) {
    const back = tr.mapping.slice(0, split);
    const from = back.map(l.from, 1);
    const $line = tr.doc.resolve(from);
    dress(tr, from, back.map(l.to, -1), "p");
    if (kindOfBlock($line.parent) === v && !$line.parent.type.spec.code) continue;
    const attrs = { textAlign: $line.parent.attrs.textAlign ?? null };
    tr.setNodeMarkup($line.before(), v === "p" ? paragraph : heading, v === "p" ? attrs : { ...attrs, level: v === "h2" ? 2 : 3 });
  }
  if (selection instanceof TextSelection && cuts.length) {
    const back = tr.mapping.slice(0, split);
    // The end of a line stays the end of that line, and doesn't become the start of the next one.
    const place = (pos: number) => back.map(pos, cuts.includes(pos) ? -1 : 1);
    const [a, b] = [place(selection.from), place(selection.to)];
    tr.setSelection(TextSelection.create(tr.doc, a, Math.max(a, b)));
  }
  if (selection.empty) {
    // What is typed next follows the line's new kind.
    const marks = state.storedMarks ?? selection.$from.marks();
    tr.setStoredMarks(titleOf(marks) === "p" ? marks : []);
  }
  view.dispatch(closeHistory(tr));
  view.focus();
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
