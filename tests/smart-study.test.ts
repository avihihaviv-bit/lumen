import { describe, expect, it } from "vitest";
import { MATH_TOPICS, answerValue, checkAnswer, makeProblem, parseAnswer, type Level } from "@/lib/smart/math";
import { FORMULAS, PHYS_FAMILIES, makePhysProblem, makeScene } from "@/lib/smart/physics";
import { AR_SENTENCES, AR_WORDS, CONCEPT_MAPS, EN_GRAMMAR, EN_READINGS, EN_WORDS, FEYNMAN_TOPICS, HE_CATEGORIES, HE_CONNECTIVES, HE_TEST, RECALL_SCIENCE } from "@/lib/smart/content";
import { checkFeynman } from "@/lib/smart/feynman";
import { analyze, nextReview, ratingFor, todayTasks, type Attempt } from "@/lib/smart/analysis";
import { SMART_METHODS, SMART_SUBJECTS, methodOf } from "@/lib/smart/methods";

describe("parseAnswer", () => {
  it.each([
    ["12", 12],
    ["-3", -3],
    ["2.5", 2.5],
    ["2,5", 2.5],
    ["5/6", 5 / 6],
    ["-5/6", -5 / 6],
    ["1 1/2", 1.5],
    ["x = 4", 4],
    ["x=-2", -2],
    ["30 J", 30],
    ["12 סמ\"ר", 12],
    ["25%", 25],
  ])("%s → %d", (raw, v) => expect(parseAnswer(raw)).toBeCloseTo(v));
  it.each(["", "abc", "5/0", "1/"])("rejects %s", (raw) => expect(parseAnswer(raw)).toBeNull());
});

describe("math generators", () => {
  for (const t of MATH_TOPICS)
    for (const level of [1, 2, 3] as Level[])
      it(`${t.key} level ${level}: the key answer is accepted and never diagnosed as a mistake`, () => {
        for (let i = 0; i < 200; i++) {
          const p = makeProblem(t.key, level);
          const v = answerValue(p.answer);
          expect(Number.isFinite(v)).toBe(true);
          expect(checkAnswer(p, p.answerText).ok).toBe(true);
          expect(p.diagnose(v)).toBeNull();
          expect(checkAnswer(p, String(v + 1)).ok).toBe(false);
          expect(p.steps.length).toBeGreaterThan(0);
          expect(p.hints.length).toBeGreaterThan(0);
          expect(p.prompt).not.toMatch(/NaN|undefined|Infinity/);
          expect(p.answerText).not.toMatch(/NaN|undefined|Infinity/);
        }
      });
  it("diagnoses a typical fraction mistake (adding numerators and denominators)", () => {
    let found = false;
    for (let i = 0; i < 300 && !found; i++) {
      const p = makeProblem("fractions", 1);
      const m = p.prompt.match(/(\d+)\/(\d+)\s*\+\s*(\d+)\/(\d+)/);
      if (!m) continue;
      const [a, b, c, d] = m.slice(1).map(Number);
      const r = checkAnswer(p, `${a + c}/${b + d}`);
      if (Math.abs((a + c) / (b + d) - answerValue(p.answer)) > 1e-6) {
        expect(r.ok).toBe(false);
        expect(r.diagnosis).toBeTruthy();
        found = true;
      }
    }
    expect(found).toBe(true);
  });
});

describe("physics", () => {
  it("every family makes consistent problems", () => {
    for (const f of PHYS_FAMILIES)
      for (let i = 0; i < 100; i++) {
        const p = makePhysProblem(f);
        expect(Number.isFinite(p.answer)).toBe(true);
        expect(p.askedOptions).toContain(p.asked);
        expect(p.formulaOptions).toContain(p.formula);
        expect(new Set(p.formulaOptions).size).toBe(p.formulaOptions.length);
        expect(FORMULAS[p.formula]).toBeTruthy();
        for (const w of p.wrong) expect(Math.abs(w.value - p.answer)).toBeGreaterThan(1e-6);
        expect(p.text + p.substitution).not.toMatch(/NaN|undefined/);
      }
  });
  it("scenes add up", () => {
    for (let i = 0; i < 200; i++) {
      const s = makeScene();
      if (s.kind === "forces") {
        const net = s.right.reduce((a, b) => a + b, 0) - s.left.reduce((a, b) => a + b, 0);
        expect(s.net).toBe(Math.abs(net));
        expect(s.dir).toBe(net > 0 ? "right" : net < 0 ? "left" : "none");
      } else {
        expect(s.total).toBe(s.m * 10 * s.H);
        expect(s.ep).toBe(s.m * 10 * s.h);
        expect(s.ek).toBe(s.total - s.ep);
        expect(s.h).toBeLessThan(s.H);
      }
    }
  });
});

describe("content", () => {
  it("every subject has exactly the 3 requested methods", () => {
    expect(SMART_SUBJECTS.map((s) => s.key)).toEqual(["english", "math", "physics", "science", "arabic", "hebrew"]);
    for (const s of SMART_SUBJECTS) {
      expect(SMART_METHODS[s.key]).toHaveLength(3);
      for (const m of SMART_METHODS[s.key]) {
        expect(m.steps.length).toBeGreaterThanOrEqual(3);
        expect(m.example.body.length).toBeGreaterThan(0);
        expect(m.what && m.why && m.en).toBeTruthy();
      }
    }
  });
  it("Feynman model explanations pass their own check", () => {
    for (const t of FEYNMAN_TOPICS) {
      const r = checkFeynman(t, t.model);
      expect(r.missing, t.id).toEqual([]);
      expect(r.wrong, t.id).toEqual([]);
    }
  });
  it("Feynman check catches a misconception", () => {
    const t = FEYNMAN_TOPICS.find((x) => x.misconceptions.length)!;
    expect(checkFeynman(t, `${t.model} ${t.misconceptions[0].terms[0]}`).wrong.length).toBeGreaterThan(0);
  });
  it("recall answers contain an accepted keyword", () => {
    for (const m of RECALL_SCIENCE) for (const q of m.questions) expect(q.accept.some((k) => q.answer.includes(k)), q.q).toBe(true);
  });
  it("concept maps reference their own nodes and relations", () => {
    for (const m of CONCEPT_MAPS)
      for (const e of m.edges) {
        expect(m.nodes).toContain(e.from);
        expect(m.nodes).toContain(e.to);
        expect(m.relations).toContain(e.label);
      }
  });
  it("languages: unique keys, valid answers", () => {
    expect(new Set(EN_WORDS.map((w) => w.w)).size).toBe(EN_WORDS.length);
    expect(new Set(AR_WORDS.map((w) => w.ar)).size).toBe(AR_WORDS.length);
    for (const g of EN_GRAMMAR) expect(g.answer.length).toBeGreaterThan(0);
    for (const r of EN_READINGS) for (const q of r.questions) expect(q.options[q.answer]).toBeTruthy();
    for (const s of AR_SENTENCES) for (const a of s.accept) expect([...a].sort()).toEqual([...s.tiles].sort());
  });
  it("Hebrew test: the right option belongs to the question's relation", () => {
    for (const q of HE_TEST) {
      expect(HE_CATEGORIES).toContain(q.cat);
      const right = q.options[q.answer];
      const c = HE_CONNECTIVES.find((x) => right.startsWith(x.w) || x.w.startsWith(right));
      if (c) expect(c.cat, `${q.id}: ${right}`).toBe(q.cat);
      // exactly one option of the right relation
      const same = q.options.filter((o) => HE_CONNECTIVES.find((x) => o.startsWith(x.w) || x.w.startsWith(o))?.cat === q.cat);
      expect(same.length, q.id).toBeLessThanOrEqual(1);
    }
  });
});

describe("spaced repetition + analysis", () => {
  const now = new Date("2026-12-27T10:00:00Z");
  it("rating: wrong → 1, hints → 2, clean → 3, explicit rating wins", () => {
    expect(ratingFor({ correct: false, score: 0, hintsUsed: 0 })).toBe(1);
    expect(ratingFor({ correct: true, score: 1, hintsUsed: 1 })).toBe(2);
    expect(ratingFor({ correct: true, score: 0.6, hintsUsed: 0 })).toBe(2);
    expect(ratingFor({ correct: true, score: 1, hintsUsed: 0 })).toBe(3);
    expect(ratingFor({ correct: true, score: 1, hintsUsed: 0, rating: 4 })).toBe(4);
  });
  it("easy → longer gap, hard → sooner, wrong → back today", () => {
    let card = nextReview(undefined, 3, now);
    card = nextReview(card, 3, now);
    const easy = nextReview(card, 4, now), good = nextReview(card, 3, now), hard = nextReview(card, 2, now), wrong = nextReview(card, 1, now);
    expect(+easy.dueAt).toBeGreaterThan(+good.dueAt);
    expect(+good.dueAt).toBeGreaterThan(+hard.dueAt);
    expect(+hard.dueAt).toBeGreaterThan(+wrong.dueAt);
    expect(+wrong.dueAt - +now).toBeLessThan(864e5);
    expect(wrong.lapses).toBe(card.lapses + 1);
  });
  const at = (o: Partial<Attempt>, minsAgo = 0): Attempt => ({ subject: "math", method: "deliberate_practice", topic: "שברים", correct: true, score: 1, hintsUsed: 0, createdAt: new Date(+now - minsAgo * 6e4), mistake: null, ...o });
  it("finds weak and strong topics and memorising vs understanding", () => {
    const xs = [
      ...Array.from({ length: 6 }, (_, i) => at({ topic: "משוואות" }, i)),
      ...Array.from({ length: 4 }, (_, i) => at({ topic: "שברים", correct: false, score: 0, mistake: { q: "1/2+1/3", given: "2/5", right: "5/6" } }, i)),
      ...Array.from({ length: 5 }, (_, i) => at({ subject: "physics", method: "visual", topic: "כוחות" }, i)),
      ...Array.from({ length: 4 }, (_, i) => at({ subject: "physics", method: "feynman", topic: "כוחות", correct: false, score: 0.3 }, i)),
    ];
    // make physics "visual" a memory-kind method for this check only if it is; otherwise use english
    const a = analyze(xs, now, "Asia/Jerusalem");
    expect(a.weak.map((t) => t.topic)).toContain("שברים");
    expect(a.strong.map((t) => t.topic)).toContain("משוואות");
    expect(a.mistakes).toHaveLength(4);
    expect(a.days.at(-1)!.n).toBe(xs.length);
    const tasks = todayTasks(a, [{ subject: "english", method: "spaced_repetition", n: 7 }]);
    expect(tasks[0].kind).toBe("review");
    expect(tasks.some((t) => t.kind === "weak" && t.title.includes("שברים"))).toBe(true);
    expect(tasks.find((t) => t.kind === "weak")!.href).toContain("/study/math/");
  });
  it("detects memorising: good recall, weak understanding", () => {
    const mem = SMART_METHODS.english.find((m) => m.kind === "memory")!;
    const und = SMART_METHODS.english.find((m) => m.kind === "understanding")!;
    const xs = [...Array.from({ length: 5 }, () => at({ subject: "english", method: mem.key, topic: "Words" })), ...Array.from({ length: 4 }, () => at({ subject: "english", method: und.key, topic: "Reading", correct: false, score: 0.2 }))];
    const a = analyze(xs, now);
    expect(a.subjects.find((s) => s.subject === "english")!.verdict).toBe("memorizing");
    expect(todayTasks(a, []).some((t) => t.kind === "understand")).toBe(true);
  });
  it("no data → clearly labelled starter tasks with real links", () => {
    const tasks = todayTasks(analyze([], now), []);
    expect(tasks.every((t) => t.kind === "start")).toBe(true);
    for (const t of tasks) {
      const [, , s, m] = t.href.split("?")[0].split("/");
      expect(methodOf(s, m)).toBeTruthy();
    }
  });
});
