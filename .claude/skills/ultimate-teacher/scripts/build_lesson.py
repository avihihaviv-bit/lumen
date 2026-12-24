#!/usr/bin/env python3
"""Build an interactive lesson deck (HTML) from a lesson JSON file.

Usage: python build_lesson.py lesson.json out.html
Validates the lesson so every interactive slide has what it needs to work.
"""
import html, json, sys
from pathlib import Path

TEMPLATE = Path(__file__).resolve().parent.parent / "assets" / "lesson-template.html"
REQUIRED = {
    "title": ["title"], "concept": ["title"], "table": ["title", "headers", "rows"],
    "steps": ["title", "steps"], "mcq": ["question", "options", "answer"],
    "fill": ["title", "items"], "match": ["title", "pairs"],
    "flashcards": ["title", "cards"], "video": ["title"], "summary": ["title", "points"],
    "mistakes": ["title", "items"],
}

def validate(data):
    if "lessons" in data:
        errs = [] if data.get("title") else ["title missing"]
        ids = [l.get("id") for l in data["lessons"]]
        if len(set(ids)) != len(ids) or not all(ids): errs.append("every lesson needs a unique id")
        for l in data["lessons"]: errs += [f"[{l.get('id')}] {e}" for e in validate_one(l)]
        return errs
    return validate_one(data)

def validate_one(lesson):
    errs = []
    if not lesson.get("title"): errs.append("lesson.title missing")
    slides = lesson.get("slides") or []
    if not slides: errs.append("lesson.slides is empty")
    if lesson.get("exam"):
        bad = [i for i, s in enumerate(slides) if s.get("type") not in ("title", "concept", "summary", "mcq", "fill")]
        if bad: errs.append(f"test slides {bad}: a test has only mcq and fill questions (plus title/concept/summary)")
        if any("hint" in s for s in slides if s.get("type") == "mcq"): errs.append("a test has no hints")
    for i, s in enumerate(slides):
        t = s.get("type")
        if t not in REQUIRED: errs.append(f"slide {i}: unknown type {t!r}"); continue
        errs += [f"slide {i} ({t}): missing {k}" for k in REQUIRED[t] if k not in s]
        if t == "mcq" and not (0 <= s.get("answer", -1) < len(s.get("options", []))):
            errs.append(f"slide {i}: answer index out of range")
        if t == "table" and any(len(r) != len(s["headers"]) for r in s.get("rows", [])):
            errs.append(f"slide {i}: a row has a different number of cells than headers")
        if t == "fill": errs += [f"slide {i} item {j}: missing before/answer" for j, x in enumerate(s["items"]) if "before" not in x or "answer" not in x]
        if t == "match":
            if any(len(p) != 2 for p in s["pairs"]): errs.append(f"slide {i}: pairs must be [left, right]")
            if len({p[1] for p in s["pairs"]}) != len(s["pairs"]): errs.append(f"slide {i}: right-hand items must be unique")
        if t == "mistakes": errs += [f"slide {i} item {j}: needs wrong and right" for j, x in enumerate(s["items"]) if "wrong" not in x or "right" not in x]
        if t == "video":
            for l in s.get("links", []):
                if not str(l.get("url", "")).startswith("https://"): errs.append(f"slide {i}: link url must be https")
    return errs

def main():
    src, out = sys.argv[1], sys.argv[2]
    lesson = json.loads(Path(src).read_text(encoding="utf-8"))
    errs = validate(lesson)
    if errs:
        print("Lesson is invalid:\n  " + "\n  ".join(errs)); sys.exit(1)
    data = json.dumps(lesson, ensure_ascii=False).replace("</", "<\\/")
    page = (TEMPLATE.read_text(encoding="utf-8")
            .replace("__TITLE__", html.escape(lesson.get("page_title", lesson["title"])))
            .replace("__SEARCH__", html.escape(lesson.get("search", lesson["title"])))
            .replace("__LESSON_JSON__", data))
    Path(out).write_text(page, encoding="utf-8")
    n = sum(len(l["slides"]) for l in lesson.get("lessons", [lesson]))
    print(f"Built {out}: {len(lesson.get('lessons', [lesson]))} lesson(s), {n} slides")

if __name__ == "__main__":
    main()
