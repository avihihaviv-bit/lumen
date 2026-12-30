"use client";
import { useEffect } from "react";
import { useToast } from "@/components/ui/toast";
import { allBooks, allDrafts, dropBook, dropDraft, openBooks, saveBook, sendPage, setOwner, type StoredPage } from "@/lib/notebook-store";

/** Refused by the server (the page was deleted, for example): not sent again until the app is opened anew. */
const refused = new Set<string>();
let sending = false;

/** Sends the notebook changes that wait on this device. Returns how many arrived. */
async function sendWaiting() {
  if (sending) return 0;
  sending = true;
  let n = 0;
  try {
    for (const d of await allDrafts()) {
      if (refused.has(`${d.id}:${d.at}`) || (d.nb && openBooks.has(d.nb))) continue;
      const r = await sendPage(d, { background: true });
      if (r.ok) {
        n++;
        await dropDraft(d.id, d.at);
      } else if (r.offline) break;
      else refused.add(`${d.id}:${d.at}`);
    }
  } finally {
    sending = false;
  }
  return n;
}

type Listed = { uid: string; books: { id: string; stamp: string; cover: unknown }[] };
/** Keeps a copy of the notebooks on the device, so they open without internet. Only what changed is downloaded. */
async function copyBooks(alive: () => boolean) {
  const conn = (navigator as { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  const r = await fetch("/api/notebooks", { cache: "no-store" });
  if (!r.ok) return;
  const { uid, books } = (await r.json()) as Listed;
  const have = new Map((await allBooks()).map((b) => [b.id, b]));
  for (const id of have.keys()) if (!books.some((b) => b.id === id) && !openBooks.has(id)) await dropBook(id);
  for (const b of books.slice(0, 40)) {
    if (!alive()) return;
    if (have.get(b.id)?.stamp === b.stamp || openBooks.has(b.id)) continue;
    const p = await fetch(`/api/notebooks/${b.id}/pages`, { cache: "no-store" });
    if (!p.ok) continue;
    const { pages } = (await p.json()) as { pages: StoredPage[] };
    if (!openBooks.has(b.id)) await saveBook({ id: b.id, uid, cover: b.cover, pages, at: Date.now(), stamp: b.stamp });
  }
}

/** Runs on every page of the app: what was written without internet is sent from wherever the student is. */
export function NotebookSync({ userId }: { userId: string }) {
  const toast = useToast();
  useEffect(() => {
    setOwner(userId);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register(`/sw.js?v=${process.env.NEXT_PUBLIC_BUILD}`).catch(() => {});
    let on = true;
    let copied = 0;
    const work = async () => {
      if (!navigator.onLine) return;
      const n = await sendWaiting().catch(() => 0);
      if (n && on) toast({ tone: "success", title: n === 1 ? "דף שחיכה במכשיר נשמר בשרת" : `${n} דפים שחיכו במכשיר נשמרו בשרת` });
      if (Date.now() - copied > 10 * 60_000 && on && document.visibilityState === "visible") {
        copied = Date.now();
        await copyBooks(() => on).catch(() => (copied = 0));
      }
    };
    const first = setTimeout(() => void work(), 2500);
    const every = setInterval(() => void work(), 20_000);
    const now = () => void work();
    window.addEventListener("online", now);
    return () => {
      on = false;
      clearTimeout(first);
      clearInterval(every);
      window.removeEventListener("online", now);
    };
  }, [userId, toast]);
  return null;
}
