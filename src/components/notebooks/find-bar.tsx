"use client";
import { useEffect, useRef, useState } from "react";
import { Extension, type Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useEditorState } from "@tiptap/react";
import { ChevronDown, ChevronUp, X } from "lucide-react";

type Hit = { from: number; to: number };
type Find = { q: string; at: number; hits: Hit[]; marks: DecorationSet };
const key = new PluginKey<Find>("nbFind");

/** Every place the words appear, in each block of text on its own. */
export function findIn(doc: PMNode, q: string): Hit[] {
  const hits: Hit[] = [];
  const want = q.toLowerCase();
  if (!want) return hits;
  doc.descendants((n, pos) => {
    if (!n.isTextblock) return true;
    // Anything that isn't text takes one place, as it does in the document. Tab spaces are found as spaces.
    const text = n.textBetween(0, n.content.size, undefined, "\ufffc").replace(/\u00a0/g, " ").toLowerCase();
    for (let i = text.indexOf(want); i >= 0; i = text.indexOf(want, i + want.length)) hits.push({ from: pos + 1 + i, to: pos + 1 + i + want.length });
    return false;
  });
  return hits;
}

const build = (doc: PMNode, q: string, at: number): Find => {
  const hits = findIn(doc, q);
  const k = hits.length ? ((at % hits.length) + hits.length) % hits.length : 0;
  return { q, at: k, hits, marks: DecorationSet.create(doc, hits.map((h, i) => Decoration.inline(h.from, h.to, { class: i === k ? "nb-hit nb-hit-on" : "nb-hit" }))) };
};

/** Marks what is searched for on the page. The marks are only shown, and are never saved. */
export const FindInPage = Extension.create<{ onOpen: () => void }>({
  name: "nbFind",
  addOptions: () => ({ onOpen: () => {} }),
  addKeyboardShortcuts() {
    return { "Mod-f": () => (this.options.onOpen(), true) };
  },
  addProseMirrorPlugins() {
    return [
      new Plugin<Find>({
        key,
        state: {
          init: (_, s) => build(s.doc, "", 0),
          apply: (tr, old) => {
            const m = tr.getMeta(key) as { q: string; at: number } | undefined;
            if (m) return build(tr.doc, m.q, m.at);
            return tr.docChanged && old.q ? build(tr.doc, old.q, old.at) : old;
          },
        },
        props: { decorations: (s) => key.getState(s)?.marks },
      }),
    ];
  },
});

/** Find and replace on the open page. */
export function FindBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const st = useEditorState({ editor, selector: ({ editor: e }) => ({ n: key.getState(e.state)?.hits.length ?? 0, at: key.getState(e.state)?.at ?? 0 }) });
  const [q, setQ] = useState("");
  const [to, setTo] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const search = (words: string, at: number) => {
    editor.view.dispatch(editor.state.tr.setMeta(key, { q: words, at }));
    document.querySelector(".nb-hit-on")?.scrollIntoView({ block: "center" });
  };
  useEffect(() => {
    input.current?.focus();
    // Closing takes the marks off the page.
    return () => {
      if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(key, { q: "", at: 0 }));
    };
  }, [editor]);
  const replace = (all: boolean) => {
    const f = key.getState(editor.state);
    if (!f?.hits.length) return;
    const tr = editor.state.tr;
    for (const h of all ? [...f.hits].reverse() : [f.hits[f.at]]) tr.insertText(to, h.from, h.to);
    // On to the next place, and not to the words that were just written.
    const next = findIn(tr.doc, f.q);
    const from = all ? 0 : tr.mapping.map(f.hits[f.at].to);
    const at = next.findIndex((h) => h.from >= from);
    editor.view.dispatch(tr.setMeta(key, { q: f.q, at: Math.max(0, at) }));
    document.querySelector(".nb-hit-on")?.scrollIntoView({ block: "center" });
  };
  const box = "h-9 min-w-0 flex-1 rounded-lg border border-border bg-bg px-2 text-sm";
  const btn = "hit inline-flex h-9 shrink-0 items-center rounded-lg px-2 text-sm font-medium hover:bg-subtle disabled:opacity-40";
  return (
    <div
      role="search"
      aria-label="חיפוש והחלפה בדף"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border px-2 py-1.5"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        onClose();
        editor.commands.focus();
      }}
    >
      <div className="flex min-w-60 flex-1 items-center gap-1">
        <input
          ref={input}
          value={q}
          onChange={(e) => (setQ(e.target.value), search(e.target.value, 0))}
          onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && (e.preventDefault(), search(q, st.at + (e.shiftKey ? -1 : 1)))}
          placeholder="חיפוש בדף"
          aria-label="מה לחפש"
          dir={q ? "auto" : "rtl"}
          className={box}
        />
        <span className="min-w-12 text-center text-xs tabular-nums text-fg-muted" role="status">
          {!q ? "" : st.n ? `${st.at + 1} מתוך ${st.n}` : "לא נמצא"}
        </span>
        <button type="button" aria-label="התוצאה הקודמת" className={btn} disabled={!st.n} onClick={() => search(q, st.at - 1)}>
          <ChevronUp className="h-4 w-4" />
        </button>
        <button type="button" aria-label="התוצאה הבאה" className={btn} disabled={!st.n} onClick={() => search(q, st.at + 1)}>
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>
      <div className="flex min-w-60 flex-1 items-center gap-1">
        <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="החלפה ב…" aria-label="במה להחליף" dir={to ? "auto" : "rtl"} className={box} />
        <button type="button" className={btn} disabled={!st.n} onClick={() => replace(false)}>
          החלפה
        </button>
        <button type="button" className={btn} disabled={!st.n} onClick={() => replace(true)}>
          הכול
        </button>
        <button type="button" aria-label="סגירת החיפוש" className={btn} onClick={onClose}>
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
