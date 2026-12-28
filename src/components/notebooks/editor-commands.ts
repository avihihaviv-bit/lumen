import { Extension, type Editor } from "@tiptap/core";
import type { Node as PMNode, NodeType, ResolvedPos } from "@tiptap/pm/model";
import { NodeSelection, Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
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

/**
 * Turns the chosen lines into a list, changes the kind of the chosen items, or takes them out of their list.
 * Only the chosen items change: the others stay as they are, and the numbers after them go on from where they were.
 */
export function setList(editor: Editor, name: ListName) {
  const { state, view } = editor;
  const { $from, $to } = state.selection;
  const at = listAt($from, $to);
  if (!at) return editor.chain().focus().toggleList(name, itemOf(name)).run();

  const same = at.node.type.name === name;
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
  view.dispatch(tr.scrollIntoView());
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
