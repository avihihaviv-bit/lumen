import { describe, expect, it } from "vitest";
import { checkFeynman } from "@/lib/smart/feynman";
import { FEYNMAN_TOPICS } from "@/lib/smart/content";
import { usesWord } from "@/lib/smart/words";
import { normalizeSlide, questionsOf, sanitizeTest, slideProblems, type Lesson } from "@/lib/lessons/types";
import { renderLessonPage } from "@/lib/lessons/render";
import { builtinLesson } from "@/lib/lessons/builtin";
import { markdownToHtml } from "@/lib/notebook-content";
import { analyze, type Attempt } from "@/lib/smart/analysis";
import { contentDisposition } from "@/lib/filename";
import { notebookFileType } from "@/lib/notebooks";

const topic = (id: string) => FEYNMAN_TOPICS.find((t) => t.id === id)!;

describe("Feynman check without AI", () => {
  it("does not count CO2 as oxygen", () => {
    const r = checkFeynman(topic("photosynthesis"), "הצמח קולט CO2 ואור");
    expect(r.missing).toContain("החמצן משתחרר לאוויר");
    expect(checkFeynman(topic("photosynthesis"), "הצמח משחרר O2").covered).toContain("החמצן משתחרר לאוויר");
  });
  it("needs a short word to stand alone", () => {
    const idea = "מילות סיבה: כי, מפני ש, בגלל, משום ש";
    expect(checkFeynman(topic("cause-vs-purpose"), "אנחנו צריכים לישון").missing).toContain(idea);
    expect(checkFeynman(topic("cause-vs-purpose"), "ישנתי כי הייתי עייף").covered).toContain(idea);
  });
  it("does not punish a rejected misconception", () => {
    const t = topic("concession-vs-contrast");
    expect(checkFeynman(t, "לא נכון שוויתור וניגוד זה אותו דבר").wrong).toHaveLength(0);
    expect(checkFeynman(t, "ויתור וניגוד זה אותו דבר").wrong).toHaveLength(1);
  });
});

it("recognises a word and its regular forms only", () => {
  expect(usesWord("I feel good today", "go")).toBe(false);
  for (const [s, w] of [["She achieved it", "achieve"], ["He is achieving", "achieve"], ["He carries it", "carry"], ["We stopped", "stop"], ["Suddenly, it rained", "suddenly"]]) expect(usesWord(s, w)).toBe(true);
});

describe("lesson decks", () => {
  it("repairs an answer index sent as text, rejects broken ones", () => {
    const q = { type: "mcq", question: "?", options: ["a", "b"], answer: "1" };
    expect(normalizeSlide(q).answer).toBe(1);
    expect(slideProblems({ ...q, answer: 0.5 })).not.toEqual([]);
    expect(slideProblems({ ...q, answer: 0, options: ["a", " "] })).not.toEqual([]);
    expect(slideProblems({ type: "fill", title: "x", items: [] })).not.toEqual([]);
    expect(slideProblems({ type: "fill", title: "x", items: [{ before: "a", answer: [] }] })).not.toEqual([]);
  });
  it("makes a test from the lesson's own questions, without hints", () => {
    const deck = builtinLesson("simple-tenses")!;
    const qs = questionsOf(deck);
    expect(JSON.stringify(qs)).not.toContain('"hint"');
    expect(sanitizeTest({ id: "t", title: "t", slides: qs })).not.toBeNull();
    expect(JSON.stringify(deck)).toContain('"hint"');
  });
  it("keeps a title with $& as it is", () => {
    const l: Lesson = { id: "x", title: "מחיר $& ו-$1", slides: [{ type: "title", title: "x" }] };
    expect(renderLessonPage(l)).toContain("<title>מחיר $&amp; ו-$1");
  });
});

describe("markdown to notebook", () => {
  it("keeps the numbers of a list that was interrupted", () => {
    expect(markdownToHtml("1. a\n   - x\n2. b")).toContain('<ol start="2">');
    expect(markdownToHtml("1. a\n2. b")).not.toContain("start");
  });
  it("reads an indented code block", () => {
    expect(markdownToHtml("  ```js\n  a\n  ```\nb")).toMatch(/^<pre><code>[\s\S]*<\/code><\/pre><p>b<\/p>$/);
  });
});

it("keeps topics with a line and never repeats a day", () => {
  const a = (t: string): Attempt => ({ subject: "math", method: "deliberate_practice", topic: t, correct: true, score: 1, hintsUsed: 0, createdAt: new Date("2026-10-20T10:00:00Z"), mistake: null });
  expect(analyze([a("a|b")]).topics[0].topic).toBe("a|b");
  // Israel leaves summer time on 25.10.2026; 23:30 local on the 25th.
  const days = analyze([], new Date("2026-10-25T21:30:00Z")).days.map((d) => d.date);
  expect(new Set(days).size).toBe(14);
  expect(days.at(-1)).toBe("2026-10-25");
});

it("writes a safe file header for any name", () => {
  const h = contentDisposition("inline", `שיעור "א" (1)'*${"😀".slice(0, 1)}.pdf`);
  expect(h).toMatch(/^[\x20-\x7e]+$/);
  expect(h.split("UTF-8''")[1]).not.toMatch(/['()*]/);
});

it("finds a file's type from its name when the system gives none", () => {
  expect(notebookFileType({ name: "a.md", type: "" })).toBe("text/plain");
  expect(notebookFileType({ name: "a.md", type: "text/markdown" })).toBe("text/plain");
  expect(notebookFileType({ name: "a.zip", type: "application/x-zip-compressed" })).toBe("application/zip");
  expect(notebookFileType({ name: "a.exe", type: "application/x-msdownload" })).toBeNull();
  expect(notebookFileType({ name: "a.html", type: "text/html" })).toBeNull();
});
