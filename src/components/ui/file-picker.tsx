"use client";
import { useEffect, useRef, useState } from "react";
import { FileText, ImageIcon, Paperclip, X } from "lucide-react";
import { Button } from "./button";
import { UPLOAD_MAX, shrinkImage } from "@/lib/uploads";

export type PickedFile = { name: string; mediaType: string; size: number; data: string };
const ACCEPT = "application/pdf,image/png,image/jpeg,image/webp,image/gif,text/plain,text/markdown,.pdf,.md,.txt,.csv";
const BY_EXT: Record<string, string> = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", md: "text/markdown", txt: "text/plain", csv: "text/csv" };
const OK = new Set(Object.values(BY_EXT));

/** The browser doesn't always know the kind of a file, so the end of its name counts too. */
const kindOf = (f: File) => (OK.has(f.type) ? f.type : (BY_EXT[f.name.split(".").pop()?.toLowerCase() ?? ""] ?? null));

async function readFile(f: File, mediaType: string): Promise<PickedFile> {
  const isText = mediaType.startsWith("text/");
  const data = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(r.error);
    r.onload = () => {
      const res = String(r.result);
      resolve(isText ? res : res.slice(res.indexOf(",") + 1));
    };
    if (isText) r.readAsText(f);
    else r.readAsDataURL(f);
  });
  return { name: f.name.slice(-200), mediaType, size: f.size, data };
}

export function FilePicker({ files, onChange, max = 3, compact }: { files: PickedFile[]; onChange: (f: PickedFile[]) => void; max?: number; compact?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  // Reading takes a moment, and a file may be taken off the list meanwhile.
  const now = useRef(files);
  useEffect(() => void (now.current = files), [files]);
  const pick = async (list: FileList | null) => {
    if (!list?.length) return;
    const picked = Array.from(list);
    if (ref.current) ref.current.value = "";
    setError(null);
    setReading(true);
    const problems: string[] = [];
    for (const raw of picked) {
      if (now.current.length >= max) {
        problems.push(`אפשר לצרף עד ${max} קבצים`);
        break;
      }
      const kind = kindOf(raw);
      if (!kind) {
        problems.push(`"${raw.name}": סוג הקובץ לא נתמך. אפשר PDF, תמונה או טקסט (קובץ Word שומרים קודם כ-PDF)`);
        continue;
      }
      const f = kind.startsWith("image/") ? await shrinkImage(raw) : raw;
      if (!f.size) {
        problems.push(`"${raw.name}" ריק`);
        continue;
      }
      if (now.current.reduce((n, x) => n + x.size, f.size) > UPLOAD_MAX) {
        problems.push(now.current.length ? `אין מקום ל-"${raw.name}": כל הקבצים יחד עד 3MB` : `"${raw.name}" גדול מ-3MB`);
        continue;
      }
      try {
        const file = await readFile(f, f === raw ? kind : f.type);
        now.current = [...now.current, file];
        onChange(now.current);
      } catch {
        problems.push(`לא ניתן לקרוא את "${raw.name}"`);
      }
    }
    setReading(false);
    if (problems.length) setError(problems.join(" · "));
  };
  return (
    <div>
      <input ref={ref} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => pick(e.target.files)} aria-label="העלאת קבצים" />
      {compact ? (
        <button type="button" disabled={reading} onClick={() => ref.current?.click()} className="grid h-9 w-9 place-items-center rounded-lg text-fg-muted hover:bg-subtle" aria-label="צירוף קובץ" title="צירוף PDF / תמונה / טקסט">
          <Paperclip className="h-[18px] w-[18px]" />
        </button>
      ) : (
        <Button type="button" variant="outline" size="sm" loading={reading} onClick={() => ref.current?.click()}>
          <Paperclip className="h-4 w-4" /> צירוף קובץ (PDF, תמונה, טקסט)
        </Button>
      )}
      {files.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {files.map((f, i) => (
            <span key={i} className="flex items-center gap-1.5 rounded-lg bg-subtle px-2.5 py-1 text-xs">
              {f.mediaType.startsWith("image/") ? <ImageIcon className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
              <span className="max-w-40 truncate">{f.name}</span>
              <button type="button" onClick={() => (setError(null), onChange(files.filter((_, j) => j !== i)))} className="hit" aria-label={`הסרת ${f.name}`}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      {error && <p className="mt-1 text-xs text-danger" role="alert">{error}</p>}
    </div>
  );
}
