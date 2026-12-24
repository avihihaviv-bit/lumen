"use client";
import { Node, NodeViewWrapper, ReactNodeViewRenderer, mergeAttributes, type Editor, type NodeViewProps } from "@tiptap/react";
import { Image } from "@tiptap/extension-image";
import { Archive, Download, File as FileIcon, FileText, Music, Presentation, Sheet } from "lucide-react";
import { NOTEBOOK_FILE_MAX, NOTEBOOK_FILE_TYPES, formatSize } from "@/lib/notebooks";

const OURS = /^\/notebook-files\/[0-9a-f-]{36}$/i;

/** Images on a page: only ones uploaded to this notebook (no outside images from pasted web pages). */
export const NotebookImage = Image.extend({
  draggable: true,
  parseHTML() {
    return [{ tag: "img[src]", getAttrs: (el) => (OURS.test((el as HTMLElement).getAttribute("src") ?? "") ? null : false) }];
  },
}).configure({ allowBase64: false, HTMLAttributes: { class: "nb-img", loading: "lazy" } });

type FileAttrs = { url: string; name: string; size: number; type: string };

function FileCard({ node, selected }: NodeViewProps) {
  const a = node.attrs as FileAttrs;
  const kind = NOTEBOOK_FILE_TYPES[a.type]?.label ?? "קובץ";
  const Icon = a.type === "application/pdf" ? FileText : /word|text\//.test(a.type) ? FileText : /sheet|excel/.test(a.type) ? Sheet : /presentation|powerpoint/.test(a.type) ? Presentation : /audio/.test(a.type) ? Music : /zip/.test(a.type) ? Archive : FileIcon;
  return (
    <NodeViewWrapper contentEditable={false} data-drag-handle="" className={`my-2 flex items-center gap-3 rounded-xl border bg-elevated/80 p-2.5 text-fg ${selected ? "border-primary ring-2 ring-primary/30" : "border-border"}`}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">
        <Icon className="h-5 w-5" />
      </span>
      <a href={a.url} target="_blank" rel="noopener" className="min-w-0 flex-1 leading-tight" dir="auto">
        <span className="block truncate font-medium hover:underline">{a.name}</span>
        <span className="text-xs text-fg-muted">
          {kind} · {formatSize(a.size)}
        </span>
      </a>
      {/audio/.test(a.type) && <audio src={a.url} controls preload="none" className="hidden h-8 max-w-48 sm:block" />}
      <a href={`${a.url}?download=1`} className="hit grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-subtle" aria-label={`הורדת ${a.name}`} title="הורדה">
        <Download className="h-4 w-4" />
      </a>
    </NodeViewWrapper>
  );
}

/** A file on a page (PDF, Word, slides…): a card that opens or downloads it. */
export const NotebookFile = Node.create({
  name: "notebookFile",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      url: { default: "", parseHTML: (el) => el.getAttribute("data-url") ?? "" },
      name: { default: "קובץ", parseHTML: (el) => el.getAttribute("data-name") ?? "קובץ" },
      size: { default: 0, parseHTML: (el) => Number(el.getAttribute("data-size")) || 0 },
      type: { default: "", parseHTML: (el) => el.getAttribute("data-type") ?? "" },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-file]", getAttrs: (el) => (OURS.test((el as HTMLElement).getAttribute("data-url") ?? "") ? null : false) }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const a = node.attrs as FileAttrs;
    return ["div", mergeAttributes(HTMLAttributes, { "data-file": "", "data-url": a.url, "data-name": a.name, "data-size": String(a.size), "data-type": a.type }), a.name];
  },
  addNodeView() {
    return ReactNodeViewRenderer(FileCard);
  },
});

/** Shrinks a photo before upload (max 1600px, JPEG/WebP), so pages stay light. GIFs and small images are kept as they are. */
async function shrinkImage(f: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size < 300_000) return f;
  try {
    const bmp = await createImageBitmap(f);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const type = f.type === "image/png" ? "image/webp" : "image/jpeg";
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, type, 0.85));
    if (!blob || blob.size >= f.size) return f;
    return new File([blob], f.name.replace(/\.\w+$/, type === "image/webp" ? ".webp" : ".jpg"), { type });
  } catch {
    return f;
  }
}

export type Uploaded = { url: string; name: string; size: number; type: string };

/** Uploads one file to the notebook; throws with a message the student can read. */
export async function uploadToNotebook(notebookId: string, raw: File): Promise<Uploaded> {
  const f = raw.type.startsWith("image/") ? await shrinkImage(raw) : raw;
  if (!NOTEBOOK_FILE_TYPES[f.type || ""]) throw new Error(`"${raw.name}": סוג הקובץ לא נתמך`);
  if (f.size > NOTEBOOK_FILE_MAX) throw new Error(`"${raw.name}" גדול מדי (${formatSize(f.size)}). אפשר עד ${formatSize(NOTEBOOK_FILE_MAX)}.`);
  const body = new FormData();
  body.append("file", f);
  const r = await fetch(`/api/notebooks/${notebookId}/files`, { method: "POST", body });
  const j = (await r.json().catch(() => ({}))) as Partial<Uploaded> & { error?: string };
  if (!r.ok || !j.url) throw new Error(j.error ?? "ההעלאה נכשלה. נסו שוב.");
  return j as Uploaded;
}

/** Puts an uploaded file on the page where the cursor is (or at a given position): images inline, other files as a card. */
export function insertUploaded(editor: Editor, u: Uploaded, pos?: number) {
  const node = u.type.startsWith("image/") ? { type: "image", attrs: { src: u.url, alt: u.name } } : { type: "notebookFile", attrs: u };
  const chain = editor.chain().focus();
  (pos !== undefined ? chain.insertContentAt(pos, [node, { type: "paragraph" }]) : chain.insertContent([node, { type: "paragraph" }])).run();
}
