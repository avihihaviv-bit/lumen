"use client";
import { useMemo } from "react";
import { createRoot } from "react-dom/client";
import { EditorContent, useEditor } from "@tiptap/react";
import { cn } from "@/lib/cn";
import { splitLayer, toEditorHtml } from "@/lib/notebook-content";
import { pageBreaks, picturesToPdf, type Block, type PdfPicture } from "@/lib/pdf";
import { PageShapes, W, box, type Shape } from "./drawing-node";
import { pageExtensions } from "./rich-page";

export type SheetLook = { width: number; paper: string; textClass: string; bodyClass: string };
type SheetPage = { title: string; content: string };

/** A page exactly as it looks in the notebook, only to be photographed: light paper, nothing to edit. */
function Sheet({ page, look }: { page: SheetPage; look: SheetLook }) {
  const parts = useMemo(() => splitLayer(page.content), [page.content]);
  const editor = useEditor({
    immediatelyRender: false,
    editable: false,
    extensions: pageExtensions(),
    content: toEditorHtml(parts.html),
    editorProps: { attributes: { class: "nb-doc", dir: "rtl" } },
  });
  return (
    <article
      className={cn("paper", look.paper !== "blank" && `paper-${look.paper}`)}
      // Also in dark mode, what is handed in is on white paper.
      style={{ width: look.width, ["--paper-bg" as string]: "#ffffff", ["--paper-rule" as string]: "#cddcf0", ["--paper-margin" as string]: "#f2a7a7", ["--paper-ink" as string]: "#1f2937" }}
    >
      <div className={look.bodyClass}>
        <div dir="auto" data-title="" className="h-[calc(var(--lh)*2)] w-full overflow-hidden text-2xl font-bold pt-[var(--lh)] leading-[var(--lh)]">
          {page.title}
        </div>
        {editor && (
          <PageShapes readOnly initial={parts.shapes as Shape[]} onChange={() => {}} open={false} setOpen={() => {}}>
            <EditorContent editor={editor} className={look.textClass} />
          </PageShapes>
        )}
      </div>
    </article>
  );
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(test: () => boolean, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(40)) if (test()) return true;
  return false;
}

async function photograph(page: SheetPage, look: SheetLook, last: () => boolean): Promise<PdfPicture[]> {
  const { domToCanvas } = await import("modern-screenshot");
  const frame = document.createElement("div");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = `position:fixed;top:0;left:-20000px;width:${look.width}px;pointer-events:none;overflow:hidden;background:#fff`;
  document.body.append(frame);
  const root = createRoot(frame);
  try {
    root.render(<Sheet page={page} look={look} />);
    const shapes = splitLayer(page.content).shapes as Shape[];
    const ready = await until(() => !!frame.querySelector(".nb-doc") && (!shapes.length || !!frame.querySelector(".nb-page-shapes svg")));
    if (!ready) throw new Error("הדף לא נטען. נסו שוב.");
    const images = [...frame.querySelectorAll("img")];
    images.forEach((x) => (x.loading = "eager"));
    await until(() => images.every((x) => x.complete), 15000);
    await document.fonts.ready;
    await wait(120);

    const article = frame.querySelector("article")!;
    const doc = frame.querySelector<HTMLElement>(".nb-doc")!;
    const top = article.getBoundingClientRect().top;
    const y = (n: number) => n - top;
    const lh = parseFloat(getComputedStyle(article).getPropertyValue("--lh")) * parseFloat(getComputedStyle(document.documentElement).fontSize) || 32;
    const pageH = Math.round(look.width * Math.SQRT2);

    // The empty lines at the end of the page are not handed in, unless something is drawn on them.
    let end = page.title.trim() ? y(frame.querySelector("[data-title]")!.getBoundingClientRect().bottom) : 0;
    for (const el of doc.children) if (el.textContent?.trim() || el.matches(":not(p)") || el.querySelector("img")) end = Math.max(end, y(el.getBoundingClientRect().bottom));
    const area = doc.closest(".nb-doc")!.parentElement!.getBoundingClientRect();
    for (const s of shapes) end = Math.max(end, y(area.top) + ((box(s).y + box(s).h) / W) * area.width + 6);

    const blocks: Block[] = [...doc.querySelectorAll("p,h2,h3,pre,tr,img,.node-drawing,[data-file]")]
      .filter((el) => el.matches("tr,img,.node-drawing,[data-file]") || !el.closest("tr"))
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { top: y(r.top), bottom: y(r.bottom), text: el.matches("p,h2,h3,pre") };
      });
    const breaks = pageBreaks(end, pageH, lh, blocks);
    article.style.minHeight = `${breaks[breaks.length - 1].to}px`;

    const scale = Math.min(3, 1600 / look.width);
    const out: PdfPicture[] = [];
    for (const [i, b] of breaks.entries()) {
      if (last()) break;
      const h = Math.ceil(b.to - b.from);
      frame.style.height = `${h}px`;
      article.style.marginTop = `${-b.from}px`;
      const shot = await domToCanvas(frame, { width: look.width, height: h, scale, backgroundColor: "#ffffff", style: { position: "static", left: "0" }, fetch: { requestInit: { cache: "force-cache", credentials: "same-origin" } } });
      const sheet = document.createElement("canvas");
      sheet.width = Math.round(look.width * scale);
      sheet.height = Math.round(pageH * scale);
      const g = sheet.getContext("2d")!;
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, sheet.width, sheet.height);
      g.drawImage(shot, 0, i ? Math.round(lh * scale) : 0);
      const blob = await new Promise<Blob | null>((r) => sheet.toBlob(r, "image/jpeg", 0.88));
      if (!blob) throw new Error("לא הצלחנו להכין את הקובץ. נסו עם פחות דפים.");
      out.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), w: sheet.width, h: sheet.height });
      shot.width = sheet.width = 0;
    }
    return out;
  } finally {
    root.unmount();
    frame.remove();
  }
}

/** The chosen notebook pages as one PDF file. */
export async function pagesToPdf(pages: SheetPage[], look: SheetLook, name: string, onPage: (done: number) => void, stopped: () => boolean): Promise<{ file: File; sheets: number }> {
  const pictures: PdfPicture[] = [];
  for (const [i, p] of pages.entries()) {
    if (stopped()) break;
    onPage(i);
    pictures.push(...(await photograph(p, look, stopped)));
  }
  const file = new File([picturesToPdf(pictures, name)], `${name}.pdf`, { type: "application/pdf" });
  return { file, sheets: pictures.length };
}
