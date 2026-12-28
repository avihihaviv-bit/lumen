"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, ClipboardCheck, Layers, Link2, Plus, Search, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Alert, Badge } from "@/components/ui/misc";
import { FilePicker, type PickedFile } from "@/components/ui/file-picker";
import { Spinner } from "@/components/ui/spinner";
import { runResearch } from "@/server/actions/research";

type Opt = { id: string; name: string; subjectId?: string };
type Result = { materialId: string; sources: number; searches: number; searchAvailable: boolean; cards: number; quizAttemptId: string | null; droppedVideos: number };

const STAGES = ["מנתח את הבקשה ומזהה נושאים…", "מחפש מקורות חינוכיים אמינים…", "משווה בין מקורות…", "בונה שיעור מובנה בעברית…", "יוצר כרטיסיות ושאלות תרגול…"];

export function ResearchClient({ subjects, topics, aiReady, recent }: { subjects: Opt[]; topics: Opt[]; aiReady: boolean; recent: { id: string; title: string; createdAt: string }[] }) {
  const [request, setRequest] = useState("");
  const [links, setLinks] = useState<string[]>([]);
  const [link, setLink] = useState("");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [subjectId, setSubjectId] = useState("");
  const [topicId, setTopicId] = useState("");
  const [makeCards, setMakeCards] = useState(true);
  const [makeQuiz, setMakeQuiz] = useState(true);
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!loading) return;
    setStage(0);
    // Indicative progress only — the server runs these steps in sequence.
    const i = setInterval(() => setStage((s) => Math.min(STAGES.length - 1, s + 1)), 22000);
    return () => clearInterval(i);
  }, [loading]);

  /** The list with the typed link added, or null when it isn't a link. */
  const withLink = () => {
    const raw = link.trim();
    if (!raw) return links;
    try {
      const u = new URL(/^[a-z]+:/i.test(raw) ? raw : `https://${raw}`);
      if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) throw new Error();
      return [...new Set([...links, u.toString()])];
    } catch {
      setError("הקישור שכתבתם לא תקין");
      return null;
    }
  };
  const addLink = () => {
    const next = withLink();
    if (!next) return;
    if (next.length > 8) return setError("אפשר לצרף עד 8 קישורים");
    setError(null);
    setLinks(next);
    setLink("");
  };

  const go = async () => {
    // A link that was typed but not added with the plus still counts.
    const all = withLink();
    if (!all) return;
    if (all.length > 8) return setError("אפשר לצרף עד 8 קישורים");
    setLinks(all);
    setLink("");
    setLoading(true);
    setError(null);
    setResult(null);
    const r = await runResearch({ request, links: all, text, files, subjectId: subjectId || null, topicId: topicId || null, makeCards, makeQuiz });
    setLoading(false);
    if (!r.ok) return setError(r.error);
    setResult(r.data);
  };

  if (!aiReady)
    return (
      <Alert tone="warning" title="מרכז המחקר אינו זמין">
        מרכז המחקר מבצע חיפוש אמיתי ברשת ובונה שיעור עם מקורות — זה דורש מפתח AI עם חיפוש ברשת (Gemini) בעמוד מפתחות AI שבתפריט. בלי זה לא נבצע &quot;מחקר&quot; ולא נציג מקורות שלא נבדקו. בינתיים אפשר לשמור קישורים וסרטונים בספרייה ולסכם אותם בעצמכם.
      </Alert>
    );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
      <div className="space-y-4">
        {error && <Alert tone="danger" title={error} />}
        {result ? (
          <div className="card p-6 animate-pop">
            <div className="flex items-center gap-2 text-success font-semibold">
              <ShieldCheck className="h-5 w-5" /> השיעור מוכן ונשמר בספרייה
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge tone={result.sources ? "success" : "warning"}>{result.sources} מקורות</Badge>
              <Badge>{result.searches} חיפושים</Badge>
              {result.cards > 0 && <Badge tone="primary">{result.cards} כרטיסיות</Badge>}
              {result.quizAttemptId && <Badge tone="primary">בוחן מוכן</Badge>}
            </div>
            {!result.searchAvailable && (
              <Alert tone="warning" title="החיפוש ברשת מושבת בשרת" className="mt-3">
                השיעור נבנה ללא מקורות חיצוניים.
              </Alert>
            )}
            {result.searchAvailable && result.sources === 0 && (
              <Alert tone="warning" title="לא נמצאו מקורות" className="mt-3">
                התייחסו לתוכן כהסבר כללי ובדקו אותו.
              </Alert>
            )}
            {result.droppedVideos > 0 && <p className="mt-3 text-xs text-fg-muted">{result.droppedVideos} קישורי סרטונים הוסרו כי לא הופיעו בתוצאות החיפוש בפועל.</p>}
            <div className="mt-5 flex flex-wrap gap-2">
              <LinkButton href={`/library/${result.materialId}`}>
                <BookOpen className="h-4 w-4" /> לשיעור
              </LinkButton>
              {result.quizAttemptId && (
                <LinkButton href={`/practice/attempt/${result.quizAttemptId}`} variant="outline">
                  <ClipboardCheck className="h-4 w-4" /> לבוחן
                </LinkButton>
              )}
              {result.cards > 0 && (
                <LinkButton href="/flashcards/review" variant="outline">
                  <Layers className="h-4 w-4" /> לכרטיסיות
                </LinkButton>
              )}
              <Button variant="ghost" onClick={() => setResult(null)}>
                מחקר חדש
              </Button>
            </div>
          </div>
        ) : loading ? (
          <div className="card p-10 text-center">
            <Spinner className="mx-auto h-8 w-8 text-primary" />
            <p className="mt-4 font-medium">{STAGES[stage]}</p>
            <p className="mt-1 text-xs text-fg-muted">מחקר אמיתי לוקח זמן — בדרך כלל 1-3 דקות. אפשר להישאר בעמוד.</p>
          </div>
        ) : (
          <div className="card p-5 space-y-4">
            <Field label="מה תרצו ללמוד?" hint='למשל: "למד אותי כל מה שצריך לדעת על משוואות ריבועיות למבחן הבא"'>
              <Textarea value={request} onChange={(e) => setRequest(e.target.value)} className="min-h-28" dir="auto" />
            </Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="מקצוע">
                <Select value={subjectId} onChange={(e) => (setSubjectId(e.target.value), setTopicId(""))}>
                  <option value="">—</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="נושא">
                <Select value={topicId} onChange={(e) => (setTopicId(e.target.value), setSubjectId((s) => s || (topics.find((t) => t.id === e.target.value)?.subjectId ?? "")))}>
                  <option value="">—</option>
                  {topics
                    .filter((t) => !subjectId || t.subjectId === subjectId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </Select>
              </Field>
            </div>
            <details className="rounded-xl border border-border p-4">
              <summary className="cursor-pointer text-sm font-medium">הוספת חומרים משלכם (קישורים, YouTube, טקסט, קבצים)</summary>
              <div className="mt-3 space-y-3">
                <div className="flex gap-2">
                  <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" dir="ltr" onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addLink())} aria-label="קישור" />
                  <Button variant="secondary" onClick={addLink} aria-label="הוספת קישור">
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
                {links.map((l) => (
                  <div key={l} className="flex items-center gap-2 text-xs">
                    <Link2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate flex-1" dir="ltr">
                      {l}
                    </span>
                    <button type="button" className="hit" onClick={() => setLinks(links.filter((x) => x !== l))} aria-label={`הסרת הקישור ${l}`}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                <p className="text-xs text-fg-muted">קישורים לאתרים נקראים ישירות. בסרטוני YouTube נשמור את הקישור ונשלב אותו כמקור — תמליל הסרטון לא תמיד זמין לקריאה.</p>
                <Textarea value={text} onChange={(e) => setText(e.target.value)} aria-label="טקסט משלכם" placeholder="הדבקת טקסט / סיכום / הערות" className="min-h-24" dir="auto" />
                <FilePicker files={files} onChange={setFiles} />
              </div>
            </details>
            <div className="flex flex-wrap gap-4">
              <Checkbox checked={makeCards} onChange={setMakeCards} label="ליצור כרטיסיות" />
              <Checkbox checked={makeQuiz} onChange={setMakeQuiz} label="ליצור בוחן" />
            </div>
            <Button size="lg" className="w-full" onClick={go} disabled={request.trim().length < 5}>
              <Search className="h-4 w-4" /> התחלת מחקר
            </Button>
          </div>
        )}
        <div className="card p-4 text-xs text-fg-muted space-y-1">
          <p className="font-semibold text-fg">איך זה עובד ומה מובטח</p>
          <p>• החיפוש מתבצע בפועל ברשת; כל מקור שמוצג מגיע מתוצאות החיפוש או מהקישורים שסיפקתם.</p>
          <p>• סרטונים מוצעים רק אם נמצאו בחיפוש — קישורים שלא אומתו מוסרים.</p>
          <p>• מידע שלא אומת או שנוי במחלוקת מסומן בנפרד בשיעור.</p>
          <p>• AI עלול לטעות בסיכום — המקורות זמינים לבדיקה.</p>
        </div>
      </div>
      <aside aria-label="מחקרים אחרונים" className="card p-4 h-fit">
        <h2 className="text-sm font-semibold mb-2 flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-primary" /> מחקרים אחרונים
        </h2>
        {recent.length ? (
          <ul className="space-y-1">
            {recent.map((r) => (
              <li key={r.id}>
                <Link href={`/library/${r.id}`} className="block rounded-lg px-2 py-1.5 text-sm hover:bg-subtle truncate">
                  {r.title}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-fg-muted">עוד אין מחקרים.</p>
        )}
      </aside>
    </div>
  );
}
