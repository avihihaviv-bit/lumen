import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "@/components/markdown";

const html = (text: string) => renderToStaticMarkup(createElement(Markdown, { text })).replace(/ (dir|class)="[^"]*"/g, "").replace(/^<div>|<\/div>$/g, "");

describe("markdown", () => {
  it("goes on counting after a list was interrupted", () => {
    expect(html("1. a\n\nטקסט\n\n2. b")).toBe('<ol start="1"><li>a</li></ol><p>טקסט</p><ol start="2"><li>b</li></ol>');
  });
  it("keeps one list when there are blank lines between items", () => {
    expect(html("1. a\n\n2. b")).toBe('<ol start="1"><li>a</li><li>b</li></ol>');
  });
  it("nests lists", () => {
    expect(html("1. a\n   - x\n   - y\n2. b")).toBe('<ol start="1"><li>a<ul><li>x</li><li>y</li></ul></li><li>b</li></ol>');
  });
  it("knows separators and deep headings", () => {
    expect(html("a\n\n---\n##### b")).toContain("<hr/><h3>b</h3>");
  });
  it("doesn't eat the signs of a calculation", () => {
    expect(html("2*3*4 = 24")).toBe("<p>2*3*4 = 24</p>");
    expect(html("זה *חשוב* מאוד")).toBe("<p>זה <em>חשוב</em> מאוד</p>");
  });
  it("bold with a star inside", () => expect(html("**2*3**")).toBe("<p><strong>2*3</strong></p>"));
  it("ends on every odd input", () => {
    for (const t of ["|", "| a |", "- ", "1.", "#", "> ", "```", "***", "|a|\n|-|", "  - a\n- b\n      - c", "* * *", "\u0001"]) expect(typeof html(t)).toBe("string");
  });
  it("table cells can hold a bar", () => expect(html("|a|b|\n|-|-|\n|x\\|y|z|")).toContain("<td>x|y</td>"));
});
