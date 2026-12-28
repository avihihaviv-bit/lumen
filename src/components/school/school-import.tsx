"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Camera, Link2, School } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Alert, Badge } from "@/components/ui/misc";
import { Tabs } from "@/components/ui/tabs";
import { FilePicker, type PickedFile } from "@/components/ui/file-picker";
import { importExams, previewSchoolExams, type ExamCandidate } from "@/server/actions/school";
import { formatDateHe } from "@/lib/dates";

type Mode = "photo" | "calendar";
const URL_KEY = "lumen:school-ics";
const CLASS_KEY = "lumen:school-class";

/** Brings the school's tests into the exam calendar from a photo/PDF of the test schedule or from a calendar link. */
export function SchoolImport({ subjects, aiReady }: { subjects: { id: string; name: string }[]; aiReady: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("photo");
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [className, setClassName] = useState("");
  const [busy, setBusy] = useState<"read" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [items, setItems] = useState<(ExamCandidate & { pick: boolean })[] | null>(null);

  // The calendar link is remembered on this device only, for "sync again".
  useEffect(() => {
    try {
      const v = localStorage.getItem(URL_KEY);
      if (v) setUrl(v);
      const k = localStorage.getItem(CLASS_KEY);
      if (k) setClassName(k);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const read = async () => {
    setError(null);
    setDone(null);
    setBusy("read");
    try {
      localStorage.setItem(CLASS_KEY, className);
    } catch {
      /* ignore */
    }
    const r = await previewSchoolExams(mode === "calendar" ? { url } : { files, text, className });
    setBusy(null);
    if (!r.ok) return setError(r.error);
    if (mode === "calendar")
      try {
        localStorage.setItem(URL_KEY, url);
      } catch {
        /* ignore */
      }
    setItems(r.data.map((c) => ({ ...c, pick: !c.exists })));
    if (!r.data.length) setError("לא נמצאו מבחנים עתידיים.");
  };

  const save = async () => {
    const chosen = (items ?? []).filter((i) => i.pick);
    const broken = chosen.find((i) => !i.title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(i.date));
    if (broken) return setError(broken.title.trim() ? `חסר תאריך למבחן "${broken.title}"` : "יש מבחן בלי שם. כתבו לו שם, או הסירו את הסימון שלו.");
    setError(null);
    setBusy("save");
    const r = await importExams({ items: chosen.map((i) => ({ title: i.title, date: i.date, subjectId: i.subjectId, notes: i.notes })) });
    setBusy(null);
    if (!r.ok) return setError(r.error);
    setDone(r.data.added ? r.data.added === 1 ? "נוסף מבחן אחד ללוח" : `נוספו ${r.data.added} מבחנים ללוח` : "כל המבחנים כבר היו בלוח");
    setItems(null);
    setFiles([]);
    setText("");
    router.refresh();
  };

  const set = (i: number, patch: Partial<ExamCandidate & { pick: boolean }>) => setItems((list) => list!.map((x, k) => (k === i ? { ...x, ...patch } : x)));

  return (
    <section className="card mb-4 p-4" aria-labelledby="school-title">
      <h2 id="school-title" className="flex items-center gap-2 text-base font-semibold">
        <School className="h-4 w-4 text-primary" /> מבחנים מבית הספר
      </h2>
      <p className="mt-1 text-sm text-fg-muted">
        מצלמים את לוח המבחנים של הכיתה (או מעלים PDF), או מחברים את יומן הכיתה. רואים את הרשימה, מאשרים, והמבחנים נכנסים ללוח ולתוכנית הלימוד.
      </p>
      <Tabs
        className="mt-3"
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError(null);
          setItems(null);
        }}
        items={[
          { value: "photo", label: <span className="inline-flex items-center gap-1.5"><Camera className="h-4 w-4" /> תמונה או קובץ</span> },
          { value: "calendar", label: <span className="inline-flex items-center gap-1.5"><Link2 className="h-4 w-4" /> יומן הכיתה</span> },
        ]}
      />
      <div className="mt-3 space-y-3">
        {mode === "photo" ? (
          <>
            <details className="rounded-xl bg-subtle p-3 text-sm">
              <summary className="cursor-pointer font-medium">איך לוקחים את לוח המבחנים מ-Webtop?</summary>
              <ol className="mt-2 list-decimal space-y-1 ps-5 text-fg-muted">
                <li>נכנסים ל-Webtop (באתר או באפליקציה) ופותחים את לוח המבחנים או את לוח השנה.</li>
                <li>מצלמים מסך (בטלפון, או במחשב Win+Shift+S), או מסמנים את הטבלה ומעתיקים.</li>
                <li>מצרפים כאן את הצילום או מדביקים את הטקסט, ולוחצים &quot;קריאת המבחנים&quot;.</li>
              </ol>
              <p className="mt-2 text-xs">ל-Webtop אין חיבור פתוח לאפליקציות אחרות, ולכן Lumen לא מתחבר עם הסיסמה שלך. כך הסיסמה נשארת רק אצלך.</p>
            </details>
            <Field label="הכיתה שלי (לא חובה)" htmlFor="cls" hint="כשהלוח הוא של כל השכבה, יישארו רק המבחנים של הכיתה שלך ושל כל השכבה.">
              <Input id="cls" value={className} onChange={(e) => setClassName(e.target.value)} placeholder="למשל ח6" maxLength={30} className="max-w-40" />
            </Field>
            <FilePicker files={files} onChange={setFiles} max={3} />
            <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="או הדביקו כאן את לוח המבחנים (מ-Webtop, מהודעה בווטסאפ וכו׳)" aria-label="לוח מבחנים כטקסט" />
            {!aiReady && (
              <Alert tone="warning">
                קריאה מתמונה או מקובץ צריכה מפתח AI. <a href="/ai-keys" className="font-medium underline">לעמוד מפתחות AI</a>
              </Alert>
            )}
          </>
        ) : (
          <Field label="קישור iCal ליומן" htmlFor="ics" hint="ב-Google Calendar: הגדרות היומן ← 'כתובת סודית בפורמט iCal'. עובד עם כל יומן שמייצא iCal, למשל יומן כיתה ב-Google. ל-Webtop אין קישור כזה. משם משתמשים בצילום או בהדבקה.">
            <Input id="ics" value={url} onChange={(e) => setUrl(e.target.value)} dir="ltr" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" inputMode="url" />
          </Field>
        )}
        <Button onClick={read} loading={busy === "read"} disabled={mode === "calendar" ? !url.trim() : !aiReady || (!files.length && text.trim().length < 10)} variant="soft">
          {mode === "calendar" ? "סנכרון מהיומן" : "קריאת המבחנים"}
        </Button>
        {error && <Alert tone="warning">{error}</Alert>}
        {done && <Alert tone="success">{done}</Alert>}

        {items && items.length > 0 && (
          <div className="space-y-2">
            <div className="text-sm font-medium">{items.length === 1 ? "נמצא מבחן אחד" : `נמצאו ${items.length} מבחנים`}. בדקו ותקנו לפני השמירה:</div>
            <ul className="space-y-2">
              {items.map((it, i) => (
                <li key={i} className={`grid gap-2 rounded-xl border p-2 sm:grid-cols-[auto_1fr_9.5rem_10rem] sm:items-center ${it.pick ? "border-primary/40" : "border-border opacity-60"}`}>
                  <input type="checkbox" checked={it.pick} onChange={(e) => set(i, { pick: e.target.checked })} aria-label={`לייבא ${it.title}`} className="h-4 w-4" />
                  <div className="min-w-0">
                    <Input value={it.title} onChange={(e) => set(i, { title: e.target.value })} aria-label={`שם מבחן ${i + 1}`} maxLength={160} />
                    {it.exists && <Badge className="mt-1">כבר בלוח</Badge>}
                  </div>
                  <Input type="date" value={it.date} onChange={(e) => set(i, { date: e.target.value })} aria-label={`תאריך מבחן ${i + 1}`} title={it.date ? formatDateHe(it.date) : undefined} />
                  <Select value={it.subjectId ?? ""} onChange={(e) => set(i, { subjectId: e.target.value || null })} aria-label={`מקצוע מבחן ${i + 1}`}>
                    <option value="">{it.subjectName ? `${it.subjectName} (לא ברשימה)` : "ללא מקצוע"}</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </Select>
                </li>
              ))}
            </ul>
            <Button onClick={save} loading={busy === "save"} disabled={!items.some((i) => i.pick)}>
              <CalendarPlus className="h-4 w-4" /> {items.filter((i) => i.pick).length === 1 ? "הוספת מבחן אחד ללוח" : `הוספת ${items.filter((i) => i.pick).length} מבחנים ללוח`}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
