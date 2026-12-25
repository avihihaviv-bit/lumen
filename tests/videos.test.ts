import { describe, it, expect } from "vitest";
import { SHORT_VIDEOS } from "@/lib/videos";

describe("short videos", () => {
  it("are well-formed, unique YouTube ids from known channels", () => {
    const ids = SHORT_VIDEOS.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const v of SHORT_VIDEOS) {
      expect(v.id).toMatch(/^[A-Za-z0-9_-]{11}$/);
      expect(["Khan Academy", "FuseSchool", "BBC Learning English", "Numberphile", "TED-Ed"]).toContain(v.channel);
      expect(v.about.length).toBeGreaterThan(5);
    }
  });
});
