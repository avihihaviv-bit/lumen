/**
 * What the notebooks keep on this device, so writing works with bad internet or none:
 * - drafts: changes the server has not confirmed yet. Written to localStorage at once on every change
 *   (IndexedDB when localStorage is full), and removed only when the server has them;
 * - books: a copy of each notebook, to open it without a connection.
 * Browser only.
 */
export type StoredPage = {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
  /** Order of the change: a late save never replaces a newer one. */
  at?: number;
  /** The tab that wrote a restored change. */
  tab?: string;
  /** Written here and not on the server yet. */
  create?: boolean;
};
export type Draft = { id: string; title: string; content: string; at: number; base?: string; tab?: string; nb?: string; create?: boolean };
export type StoredBook<C = unknown> = { id: string; uid: string; cover: C; pages: StoredPage[]; at: number; /** What the server had when it was copied. */ stamp?: string };

const PRE = "lumen:nb-page:";
const UID = "lumen:uid";

export const setOwner = (uid: string) => {
  try {
    localStorage.setItem(UID, uid);
  } catch {}
};
export const owner = () => {
  try {
    return localStorage.getItem(UID) ?? "";
  } catch {
    return "";
  }
};

/** This tab, so that its own saves are not taken for changes made on another device. */
export function tabId() {
  try {
    const k = "lumen:tab";
    const v = sessionStorage.getItem(k) ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
    sessionStorage.setItem(k, v);
    return v;
  } catch {
    return undefined;
  }
}

let last = 0;
/** The time, but always growing within a tab, also when the device's clock is moved back. */
export function nextSeq() {
  try {
    last = Math.max(last, Number(sessionStorage.getItem("lumen:seq")) || 0);
  } catch {}
  last = Math.max(Date.now(), last + 1);
  try {
    sessionStorage.setItem("lumen:seq", String(last));
  } catch {}
  return last;
}

/* ---------- IndexedDB ---------- */
let opening: Promise<IDBDatabase> | null = null;
function database() {
  opening ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("lumen", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("books", { keyPath: "id" });
      r.result.createObjectStore("drafts", { keyPath: "id" });
    };
    r.onsuccess = () => {
      // The browser may close it (iPhone, after a long time in the background): it is opened again when needed.
      r.result.onclose = () => (opening = null);
      ok(r.result);
    };
    r.onerror = () => no(r.error);
  }).catch((e) => {
    opening = null;
    throw e;
  });
  return opening;
}
async function run<T>(store: "books" | "drafts", mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const once = async () => {
    const db = await database();
    return new Promise<T>((ok, no) => {
      const tx = db.transaction(store, mode);
      const r = f(tx.objectStore(store));
      tx.oncomplete = () => ok(r.result as T);
      tx.onerror = tx.onabort = () => no(tx.error);
    });
  };
  return once().catch(() => {
    opening = null;
    return once();
  });
}

/* ---------- drafts ---------- */
const parse = (s: string | null, id: string): Draft | null => {
  try {
    const d = JSON.parse(s ?? "null") as Draft | null;
    return d && typeof d.content === "string" && typeof d.title === "string" && typeof d.at === "number" ? { ...d, id } : null;
  } catch {
    return null;
  }
};
/** Resolves to false when the device could not keep it either. */
export async function putDraft(d: Draft): Promise<boolean> {
  try {
    localStorage.setItem(PRE + d.id, JSON.stringify(d));
    return true;
  } catch {
    return run("drafts", "readwrite", (s) => s.put(d)).then(
      () => true,
      () => false,
    );
  }
}
export async function getDraft(id: string): Promise<Draft | null> {
  let a: Draft | null = null;
  try {
    a = parse(localStorage.getItem(PRE + id), id);
  } catch {}
  const b = (await run<Draft | undefined>("drafts", "readonly", (s) => s.get(id)).catch(() => undefined)) ?? null;
  return a && b ? (b.at > a.at ? b : a) : (a ?? b);
}
export async function allDrafts(): Promise<Draft[]> {
  const ids = new Set<string>();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PRE)) ids.add(k.slice(PRE.length));
    }
  } catch {}
  for (const k of await run<string[]>("drafts", "readonly", (s) => s.getAllKeys()).catch(() => [])) ids.add(k);
  return (await Promise.all([...ids].map(getDraft))).filter((d): d is Draft => !!d);
}
/** Removes the change once the server has it. With `at`: only if nothing newer was written meanwhile. */
export async function dropDraft(id: string, at = Infinity) {
  try {
    const d = parse(localStorage.getItem(PRE + id), id);
    if (!d || d.at <= at) localStorage.removeItem(PRE + id);
  } catch {}
  const d = await run<Draft | undefined>("drafts", "readonly", (s) => s.get(id)).catch(() => undefined);
  if (d && d.at <= at) await run("drafts", "readwrite", (s) => s.delete(id)).catch(() => {});
}

/* ---------- books ---------- */
export const saveBook = (b: StoredBook) => run("books", "readwrite", (s) => s.put(b)).then(() => true, () => false);
export const getBook = <C>(id: string) => run<StoredBook<C> | undefined>("books", "readonly", (s) => s.get(id)).catch(() => undefined);
export const allBooks = <C>() => run<StoredBook<C>[]>("books", "readonly", (s) => s.getAll()).then((l) => l.filter((b) => b.uid === owner()), () => []);
export async function dropBook(id: string) {
  await run("books", "readwrite", (s) => s.delete(id)).catch(() => {});
  for (const d of await allDrafts()) if (d.nb === id) await dropDraft(d.id);
}
/** Notebooks open in this tab: their editor sends its own changes. */
export const openBooks = new Set<string>();

/**
 * The pages to show: the server's (or the device's copy of them), with the changes kept here on top.
 * `queue`: changes to send. `behind`: changes older than what the server has now; they must not cover it.
 */
export function mergeDrafts(base: StoredPage[], drafts: Draft[], notebookId: string) {
  const by = new Map(drafts.map((d) => [d.id, d]));
  const queue: StoredPage[] = [];
  const behind: Draft[] = [];
  const pages = base.map((p) => {
    const d = by.get(p.id);
    if (!d) return p;
    by.delete(p.id);
    if (d.at <= new Date(p.updatedAt).getTime()) {
      behind.push(d);
      return p;
    }
    const q: StoredPage = { id: p.id, title: d.title, content: d.content, updatedAt: d.base ?? p.updatedAt, at: d.at, tab: d.tab, ...(d.create ? { create: true } : {}) };
    queue.push(q);
    return q;
  });
  // Pages added here that the server doesn't have yet, in the order they were added.
  for (const d of [...by.values()].filter((d) => d.create && d.nb === notebookId).sort((a, b) => (a.base ?? "").localeCompare(b.base ?? ""))) {
    const q: StoredPage = { id: d.id, title: d.title, content: d.content, updatedAt: d.base ?? new Date(d.at).toISOString(), at: d.at, tab: d.tab, create: true };
    pages.push(q);
    queue.push(q);
  }
  return { pages, queue, behind };
}

/* ---------- sending ---------- */
export type SendResult =
  | { ok: true; savedAt?: string; other?: StoredPage; xp: number }
  /** `offline`: no answer (or a passing server fault), worth trying again. Otherwise the server refused it. */
  | { ok: false; offline: boolean; status: number; error: string };

const NO_NET = "אין חיבור לשרת כרגע";

export async function sendPage(d: Draft, o: { leaving?: boolean; background?: boolean } = {}): Promise<SendResult> {
  const body = JSON.stringify({ title: d.title, content: d.content, base: d.base, tab: d.tab ?? (o.background ? undefined : tabId()), seq: d.at, background: o.background || undefined, create: d.create && d.nb ? d.nb : undefined });
  const size = new Blob([body]).size;
  const stop = new AbortController();
  // With bad internet a request can hang for minutes. It gets time by its size, and then it is tried again.
  const timer = o.leaving ? null : setTimeout(() => stop.abort(), 15_000 + size / 4);
  try {
    const r = await fetch(`/api/notebooks/pages/${d.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal: stop.signal,
      // keepalive bodies are limited to 64 KB (Hebrew is 2 bytes a letter); bigger pages go as a normal request.
      keepalive: !!o.leaving && size < 60_000,
    });
    const j = (await r.json().catch(() => null)) as { savedAt?: string; other?: StoredPage; xp?: number; error?: string } | null;
    // An answer that isn't ours (a Wi-Fi sign-in page, a cut connection) is not a save.
    if (r.ok && j?.savedAt) return { ok: true, savedAt: j.savedAt, other: j.other, xp: j.xp ?? 0 };
    const refused = !r.ok && !!j?.error && r.status < 500 && r.status !== 429;
    return { ok: false, offline: !refused, status: r.status, error: (refused && j?.error) || NO_NET };
  } catch {
    return { ok: false, offline: true, status: 0, error: NO_NET };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
