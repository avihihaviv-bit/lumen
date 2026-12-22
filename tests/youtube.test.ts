import { describe, it, expect } from "vitest";
import { youtubeId } from "@/lib/youtube";

describe("youtubeId", () => {
  it("reads common link forms", () => {
    for (const u of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ?t=3", "https://www.youtube.com/shorts/dQw4w9WgXcQ", "https://m.youtube.com/watch?feature=x&v=dQw4w9WgXcQ"])
      expect(youtubeId(u)).toBe("dQw4w9WgXcQ");
  });
  it("rejects other links", () => {
    expect(youtubeId("https://example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(youtubeId("hello")).toBeNull();
  });
});
