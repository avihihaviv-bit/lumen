import { LESSON_TEMPLATE } from "./template";
import type { Lesson } from "./types";

const escAttr = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A complete HTML page for one lesson deck (also used for the downloadable file). */
export function renderLessonPage(lesson: Lesson) {
  const data = JSON.stringify(lesson).replace(/</g, "\\u003c");
  const page = LESSON_TEMPLATE.replace("__TITLE__", () => escAttr(lesson.title))
    .replace("__SEARCH__", () => escAttr(lesson.title))
    .replace('<meta name="claude:viewport-fit-sides" content="cover">\n', "")
    .replace("__LESSON_JSON__", () => data);
  const i = page.indexOf("<header>");
  return `<!doctype html>\n<html lang="he" dir="rtl">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<meta name="robots" content="noindex">\n${page.slice(0, i)}</head>\n<body>\n${page.slice(i)}\n</body>\n</html>\n`;
}
