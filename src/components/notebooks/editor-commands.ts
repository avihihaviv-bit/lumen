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
/** One line of what a list button works on: an item of a list, or a line of plain text (then `list` is null). */
type Row = { content: PMNode[]; list: PMNode | null; item: PMNode | null; chosen: boolean; marked: boolean; lines: Line[]; other?: boolean };

/** Where each line of text in a block stands, in order. */
function textLines(node: PMNode, pos: number): Line[] {
  if (node.isTextblock) return [{ from: pos + 1, to: pos + 1 + node.content.size }];
  const out: Line[] = [];
  node.descendants((c, p) => {
    if (c.isTextblock) out.push({ from: pos + p + 2, to: pos + p + 2 + c.content.size });
    return !c.isTextblock;
  });
  return out;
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
/**
 * The written lines that are chosen, and the line breaks around them inside a paragraph, where it has to come apart
 * so that its other lines stay as they are.
 */
function chosenLines(state: EditorState, changes: (block: PMNode) => boolean) {
  const chosen: Line[] = [];
  const cuts: number[] = [];
  for (const r of state.selection.ranges) {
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
      lines.forEach((l, i) => {
        if (mine[i]) chosen.push(l);
        if (i && (mine[i] || mine[i - 1]) && changes(n)) cuts.push(l.from - 1);
      });
      return false;
    });
  }
  return { chosen, cuts };
}
/** Takes paragraphs apart at these line breaks. The result says where a position is afterwards. */
function cutLines(tr: Transaction, cuts: number[]) {
  for (const at of [...cuts].sort((x, y) => y - x)) tr.delete(at, at + 1).split(at);
  const back = tr.mapping.slice(0, tr.mapping.maps.length);
  // The end of a line stays the end of that line, and doesn't become the start of the next one.
  return (pos: number) => back.map(pos, cuts.includes(pos) ? -1 : 1);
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
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/** The rows of one list. An item that holds several chosen lines gives a row for each; what isn't chosen stays with the line above it. */
function rowsOf(list: PMNode, pos: number, isChosen: (l: Line) => boolean, many: boolean): Row[] {
  const rows: Row[] = [];
  list.forEach((item, offset) => {
    const own: Row[] = [];
    item.forEach((c, o) => {
      const lines = textLines(c, pos + 1 + offset + 1 + o);
      const here = lines.some(isChosen);
      const last = own[own.length - 1];
      if (!last) own.push({ content: [c], list, item, chosen: here, marked: true, lines });
      else if (c.type.name === "paragraph" && here) {
        if (many && isBlank(c.content)) return;
        own.push({ content: [c], list, item: null, chosen: true, marked: false, lines });
      } else {
        last.content.push(c);
        last.lines.push(...lines);
        last.chosen ||= here;
      }
    });
    // A blank first line with text after it.
    if (own.length > 1 && own[0].chosen && own[0].content.length === 1 && isBlank(own[0].content[0].content)) {
      own.shift();
      own[0].item = item;
    }
    rows.push(...own);
  });
  return rows;
}

/**
 * Turns the chosen lines into a list, changes the kind of the chosen items, or takes them out of their list.
 * Only the chosen lines change: the others stay as they are, and the numbers after them go on from where they were.
 */
export function setList(editor: Editor, name: ListName) {
  const plainToggle = () => editor.chain().focus().toggleList(name, itemOf(name)).run();
  const type = editor.state.schema.nodes[name];
  const { chosen, cuts } = chosenLines(editor.state, () => true);
  if (!chosen.length || editor.state.selection.ranges.length > 1 || editor.state.selection instanceof NodeSelection) return plainToggle();
  // First the chosen lines become paragraphs of their own, and the selection holds them and nothing else.
  {
    const { state, view } = editor;
    const { from, to, empty } = state.selection;
    const tr = state.tr;
    const place = cutLines(tr, cuts);
    const a = place(Math.max(from, chosen[0].from));
    const b = empty ? a : place(Math.min(to, chosen[chosen.length - 1].to));
    tr.setSelection(TextSelection.create(tr.doc, a, Math.max(a, b)));
    view.dispatch(closeHistory(tr));
  }
  const { state } = editor;
  const { $from, $to, from: selFrom, to: selTo } = state.selection;
  const isChosen = (l: Line) => l.to >= selFrom && l.from <= selTo;
  const many = !$from.sameParent($to);

  const at = listAt($from, $to);
  let rows: Row[] = [];
  let from: number;
  let to: number;
  if (at) {
    from = at.pos;
    to = at.pos + at.node.nodeSize;
    rows = rowsOf(at.node, at.pos, isChosen, many);
  } else {
    let d = $from.sharedDepth($to.pos);
    while (d > 0 && $from.node(d).isTextblock) d--;
    const holder = $from.node(d);
    if (/^table(Row)?$/.test(holder.type.name)) return plainToggle();
    let a = $from.index(d);
    let b = Math.max(a, $to.indexAfter(d) - 1);
    const written = (n: PMNode) => !(n.isTextblock && isBlank(n.content));
    // Empty lines around the text stay empty lines.
    const [a0, b0] = [a, b];
    while (a < b && !written(holder.child(a))) a++;
    while (b > a && !written(holder.child(b))) b--;
    if (!written(holder.child(a))) [a, b] = [a0, b0];
    from = $from.posAtIndex(a, d);
    to = $from.posAtIndex(b, d) + holder.child(b).nodeSize;
    for (let i = a, pos = from; i <= b; pos += holder.child(i).nodeSize, i++) {
      const n = holder.child(i);
      if (isList(n)) rows.push(...rowsOf(n, pos, isChosen, many));
      else if (n.type.name === "paragraph" || n.type.name === "heading") {
        if (b > a && !written(n)) continue;
        const line = n.type.name === "paragraph" ? n : state.schema.nodes.paragraph.create({ textAlign: n.attrs.textAlign }, n.content);
        rows.push({ content: [line], list: null, item: null, chosen: true, marked: false, lines: textLines(n, pos) });
      }
      // A picture, a drawing or a table stays where it is, and the list goes on after it.
      else rows.push({ content: [n], list: null, item: null, chosen: false, marked: false, lines: textLines(n, pos), other: true });
    }
  }
  const mine = rows.filter((r) => r.chosen);
  if (!mine.length) return plainToggle();
  // Lines that are all in such a list already leave it.
  const off = mine.every((r) => r.marked && r.list?.type === type);
  // Taking an inner item out moves it one level up, which the editor does well.
  if (off && at && at.depth > 1 && /Item$/.test(state.doc.resolve(at.pos).parent.type.name)) return editor.chain().focus().liftListItem(itemOf(name)).run();

  const parts: PMNode[] = [];
  let open: { type: NodeType; attrs: PMNode["attrs"] | null; items: PMNode[] } | null = null;
  const close = () => {
    if (open) parts.push(open.type.create(open.attrs, open.items));
    open = null;
  };
  /** How many numbers were given so far to the chosen lines, and to the lines of each list that stay in it. */
  let given = 0;
  const kept = new Map<PMNode, number>();
  for (const r of rows) {
    const to = r.chosen ? (off ? null : type) : (r.list?.type ?? null);
    if (r.other || !to) {
      close();
      parts.push(...r.content);
      continue;
    }
    const before = r.list ? (kept.get(r.list) ?? 0) : 0;
    let group = open as { type: NodeType; attrs: PMNode["attrs"] | null; items: PMNode[] } | null;
    if (!group || group.type !== to) {
      close();
      const first = r.chosen ? given + 1 : ((r.list!.attrs.start as number | undefined) ?? 1) + before;
      const attrs = r.chosen ? {} : r.list!.attrs;
      group = { type: to, attrs: to.name === "orderedList" ? { ...attrs, start: first } : attrs, items: [] };
      open = group;
    }
    const item = state.schema.nodes[itemOf(to.name)];
    group.items.push(item.create(r.item?.type === item ? r.item.attrs : null, r.content));
    if (r.chosen) given++;
    else kept.set(r.list!, before + 1);
  }
  close();
  return swap(editor, from, to, parts, rows.flatMap((r) => r.lines));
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
  const { chosen, cuts } = chosenLines(state, (n) => kindOfBlock(n) !== v || !!n.type.spec.code);
  // Lines of one paragraph come apart, so the others in it stay as they are.
  const place = cutLines(tr, cuts);
  for (const l of chosen) {
    const from = place(l.from);
    const $line = tr.doc.resolve(from);
    dress(tr, from, place(l.to), "p");
    if (kindOfBlock($line.parent) === v && !$line.parent.type.spec.code) continue;
    const attrs = { textAlign: $line.parent.attrs.textAlign ?? null };
    tr.setNodeMarkup($line.before(), v === "p" ? paragraph : heading, v === "p" ? attrs : { ...attrs, level: v === "h2" ? 2 : 3 });
  }
  if (selection instanceof TextSelection && cuts.length) {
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
