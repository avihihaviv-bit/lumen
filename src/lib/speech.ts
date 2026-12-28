/** Browser speech helpers (no server, no keys): read text aloud and dictate. */

export type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

export function recognitionCtor(): (new () => Rec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Markdown → plain text that sounds right when read. */
export function speakableText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^\s*\|?[-:| ]+\|?\s*$/gm, " ")
    .replace(/[|*_#>`~]/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[→←⇒]/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Splits mixed Hebrew/English text into runs so each is read with the right voice. */
export function languageRuns(text: string): { lang: "he-IL" | "en-US"; text: string }[] {
  const out: { lang: "he-IL" | "en-US"; text: string }[] = [];
  // Numbers and signs before the first letter are read with what comes after them (or in Hebrew, when there are no letters).
  for (const m of text.matchAll(/^[^\u0590-\u05FFA-Za-z]+$|(?:^[^\u0590-\u05FFA-Za-z]+)?(?:[\u0590-\u05FF][^A-Za-z]*|[A-Za-z][^\u0590-\u05FF]*)/g)) {
    const lang = /^[^\u0590-\u05FFA-Za-z]*[A-Za-z]/.test(m[0]) ? "en-US" : "he-IL";
    const t = m[0].trim();
    if (!t) continue;
    const last = out[out.length - 1];
    if (last && last.lang === lang) last.text += " " + t;
    else out.push({ lang, text: t });
  }
  return out;
}

/** Who is speaking now: when something else starts, or it is stopped, its button goes back. */
let ended: (() => void) | null = null;
function release() {
  const f = ended;
  ended = null;
  f?.();
}

/** Reads text aloud, Hebrew parts in Hebrew and English parts in English. Calls onEnd when done or stopped. */
export function speakMixed(md: string, onEnd?: () => void) {
  if (!canSpeak()) return;
  const synth = window.speechSynthesis;
  release();
  synth.cancel();
  const runs = languageRuns(speakableText(md));
  if (!runs.length) return onEnd?.();
  const mine = () => onEnd?.();
  ended = mine;
  runs.forEach((r, i) => {
    const u = new SpeechSynthesisUtterance(r.text);
    u.lang = r.lang;
    u.rate = r.lang === "en-US" ? 0.92 : 1;
    if (i === runs.length - 1) u.onend = u.onerror = () => ended === mine && release();
    synth.speak(u);
  });
}

export function stopSpeaking() {
  if (!canSpeak()) return;
  window.speechSynthesis.cancel();
  release();
}
