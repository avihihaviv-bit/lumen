/** A PDF whose pages are pictures (JPEG), one picture on each A4 page. No library needed: the format holds JPEG files as they are. */
export type PdfPicture = { jpeg: Uint8Array; w: number; h: number };

export const A4 = { w: 595.28, h: 841.89 };

/** Text for the PDF's details, in UTF-16 so that Hebrew works. */
const pdfText = (s: string) => `<FEFF${[...Array(s.length).keys()].map((i) => s.charCodeAt(i).toString(16).padStart(4, "0")).join("").toUpperCase()}>`;

export function picturesToPdf(pictures: PdfPicture[], title: string): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const put = (x: string | Uint8Array) => {
    const b = typeof x === "string" ? enc.encode(x) : x;
    chunks.push(b);
    size += b.length;
  };
  const object = (n: number, ...body: (string | Uint8Array)[]) => {
    offsets[n] = size;
    put(`${n} 0 obj\n`);
    body.forEach(put);
    put("\nendobj\n");
  };
  put("%PDF-1.4\n");
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  // 1: catalog, 2: pages, 3: details; then page, drawing and picture for each page.
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${pictures.length} /Kids [${pictures.map((_, i) => `${4 + i * 3} 0 R`).join(" ")}] >>`);
  object(3, `<< /Title ${pdfText(title)} /Producer (Lumen) >>`);
  pictures.forEach((p, i) => {
    const n = 4 + i * 3;
    const scale = Math.min(A4.w / p.w, A4.h / p.h);
    const [w, h] = [p.w * scale, p.h * scale];
    const draw = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((A4.w - w) / 2).toFixed(2)} ${(A4.h - h).toFixed(2)} cm /P Do Q`;
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /XObject << /P ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    object(n + 1, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    object(n + 2, `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`, p.jpeg, "\nendstream");
  });
  const start = size;
  put(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
  put(`trailer\n<< /Size ${offsets.length} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

export type Block = { top: number; bottom: number; /** Text can be cut between its lines; a picture or a table row can't be cut. */ text: boolean };

/** Where each paper page starts and ends (after the first page, one line is left empty at the top).
 * Cut so that no line of text, picture or table row is cut in two when it can be helped. */
export function pageBreaks(end: number, pageH: number, lineH: number, blocks: Block[]): { from: number; to: number }[] {
  const pages: { from: number; to: number }[] = [];
  let from = 0;
  while (pages.length < 200) {
    const room = pages.length ? pageH - lineH : pageH;
    let to = from + Math.floor(room / lineH) * lineH;
    if (to >= end - 1) {
      pages.push({ from, to: from + room });
      break;
    }
    for (const b of blocks) {
      if (b.top >= to - 1 || b.bottom <= to + 1 || b.top < from) {
        // A long text that began on an earlier page is still cut between its lines.
        if (!(b.text && b.top < from && b.bottom > to + 1)) continue;
      }
      const cut = b.text ? b.top + Math.floor((to - b.top + 1) / lineH) * lineH : b.top;
      if (cut > from + pageH * 0.4) to = Math.min(to, cut);
    }
    pages.push({ from, to });
    from = to;
  }
  return pages;
}
