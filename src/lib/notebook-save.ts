/** The last change that arrived from each tab. Only the latest tabs are kept. */
export type Seen = Record<string, number>;

export function remember(seen: Seen, tab: string | undefined, seq: number | undefined): Seen {
  if (!tab || seq === undefined) return seen;
  return Object.fromEntries(Object.entries({ ...seen, [tab]: seq }).sort((a, b) => b[1] - a[1]).slice(0, 12));
}

type Saved = { title: string; content: string; updatedAt: Date; savedBy: string | null; seen: Seen };
type Change = { title: string; content: string; base?: string; tab?: string; seq?: number; background?: boolean };

/**
 * What to do with a change that arrived:
 * - "had": it (or a newer one from the same tab) is already here. Its answer got lost on the way, or it came late;
 * - "save": it goes on the page;
 * - "keep-both": the page was changed elsewhere meanwhile. The change goes on the page, the other version beside it;
 * - "add-copy": the same, but the page has the newer version, so the change goes beside it.
 */
export function decideSave(old: Saved, c: Change): "had" | "save" | "keep-both" | "add-copy" {
  if (c.tab && c.seq !== undefined && (old.seen[c.tab] ?? 0) >= c.seq) return "had";
  if (old.content === c.content && old.title === c.title) return c.background ? "had" : "save";
  const older = !!c.background && c.seq !== undefined && c.seq <= +old.updatedAt;
  // A leftover from before changes were numbered: it can't be told if it arrived, and the page is newer.
  if (older && !c.tab) return "had";
  const elsewhere = !!c.base && old.updatedAt > new Date(c.base) && old.savedBy !== (c.tab ?? null);
  if (!elsewhere || !old.content.trim() || old.content === c.content) return "save";
  if (older) return c.content.trim() ? "add-copy" : "had";
  return "keep-both";
}
