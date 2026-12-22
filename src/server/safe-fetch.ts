import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { UserFacingError } from "./action";

function privateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
    const m = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return m ? privateAddress(m[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function check(url: URL) {
  if (url.protocol !== "https:") throw new UserFacingError("הקישור צריך להתחיל ב-https://");
  if (url.username || url.password) throw new UserFacingError("קישור לא תקין");
  const addrs = await lookup(url.hostname, { all: true }).catch(() => []);
  if (!addrs.length) throw new UserFacingError("לא הצלחתי למצוא את האתר בקישור");
  if (addrs.some((a) => privateAddress(a.address))) throw new UserFacingError("אי אפשר לטעון את הכתובת הזו");
}

/**
 * Fetches a public https URL as text for the user (e.g. a school calendar), refusing internal
 * addresses, following at most 3 redirects (each re-checked), with a size and time cap.
 */
export async function fetchPublicText(raw: string, maxBytes = 2_000_000): Promise<string> {
  let url: URL;
  try {
    url = new URL(raw.trim().replace(/^webcals?:\/\//i, "https://"));
  } catch {
    throw new UserFacingError("קישור לא תקין");
  }
  for (let hop = 0; hop < 4; hop++) {
    await check(url);
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(12_000), headers: { Accept: "text/calendar, text/plain;q=0.9, */*;q=0.1", "User-Agent": "Lumen-Calendar/1.0" } }).catch(() => {
      throw new UserFacingError("לא הצלחתי לטעון את הקישור");
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location")!, url);
      continue;
    }
    if (!res.ok) throw new UserFacingError(`האתר החזיר שגיאה (${res.status}). בדקו שהיומן ציבורי או שהקישור הוא קישור ה-iCal הסודי.`);
    const reader = res.body?.getReader();
    if (!reader) return "";
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        await reader.cancel();
        throw new UserFacingError("היומן גדול מדי");
      }
      chunks.push(value);
    }
    return new TextDecoder().decode(Buffer.concat(chunks));
  }
  throw new UserFacingError("יותר מדי הפניות בקישור");
}

export const __test = { privateAddress };
