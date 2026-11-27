"use client";
import { useRef, useState } from "react";
import { FileText, ImageIcon, Paperclip, X } from "lucide-react";
import { Button } from "./button";

export type PickedFile = { name: string; mediaType: string; size: number; data: string };
const MAX = 8 * 1024 * 1024;
const ACCEPT = "application/pdf,image/png,image/jpeg,image/webp,image/gif,text/plain,text/markdown,.md,.txt,.csv";

async function readFile(f: File): Promise<PickedFile> {
  const isText = f.type.startsWith("text/") || /\.(md|txt|csv)$/i.test(f.name);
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
  return { name: f.name, mediaType: f.type || (isText ? "text/plain" : "application/octet-stream"), size: f.size, data };
}

export function FilePicker({ files, onChange, max = 3, compact }: { files: PickedFile[]; onChange: (f: PickedFile[]) => void; max?: number; compact?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const pick = async (list: FileList | null) => {
    if (!list) return;
    setError(null);
    const next = [...files];
    for (const f of Array.from(list)) {
      if (next.length >= max) {
        setError(`עד ${max} קבצים`);
        break;
      }
      if (f.size > MAX) {
        setError(`"${f.name}" גדול מ-8MB`);
        continue;
      }
      try {
        next.push(await readFile(f));
      } catch {
        setError(`לא ניתן לקרוא את "${f.name}"`);
      }
    }
    onChange(next);
    if (ref.current) ref.current.value = "";
  };
  return (
    <div>
      <input ref={ref} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => pick(e.target.files)} aria-label="העלאת קבצים" />
      {compact ? (
        <button type="button" onClick={() => ref.current?.click()} className="grid h-9 w-9 place-items-center rounded-lg text-fg-muted hover:bg-subtle" aria-label="צירוף קובץ" title="צירוף PDF / תמונה / טקסט">
          <Paperclip className="h-[18px] w-[18px]" />
        </button>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={() => ref.current?.click()}>
          <Paperclip className="h-4 w-4" /> צירוף קובץ (PDF, תמונה, טקסט)
        </Button>
      )}
      {files.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {files.map((f, i) => (
            <span key={i} className="flex items-center gap-1.5 rounded-lg bg-subtle px-2.5 py-1 text-xs">
              {f.mediaType.startsWith("image/") ? <ImageIcon className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
              <span className="max-w-40 truncate">{f.name}</span>
              <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} aria-label={`הסרת ${f.name}`}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
