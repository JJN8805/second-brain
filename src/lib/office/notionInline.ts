/**
 * Small pure rules behind the extra blocks of a script page (dates, bookmarks, files, sub-pages). They are kept apart from the editor so
 * they can be tested, and because anything read back from stored text (ids, links) is checked here before it is trusted.
 */
import { isSafeId } from '../../storage/validate';

export const pad2 = (n: number) => String(n).padStart(2, '0');
export const dateKey = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const isDateKey = (s: unknown): boolean => {
  const m = typeof s === 'string' ? DATE.exec(s) : null;
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** The words a date chip shows (and what an older app version shows in its place): "May 1, 2026". */
export function dateLabel(key: string): string {
  const m = DATE.exec(key);
  return m && isDateKey(key) ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : key;
}

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** What a typed word after "@" means as a date: today, tomorrow, yesterday, a weekday (the next one), "next week", or YYYY-MM-DD. */
export function parseDateWord(word: string, now: Date = new Date()): string | null {
  const w = word.trim().toLowerCase();
  if (!w) return null;
  if (isDateKey(w)) return w;
  if (w === 'today' || w === 'now') return dateKey(now);
  if (w === 'tomorrow' || w === 'tmr') return dateKey(addDays(now, 1));
  if (w === 'yesterday') return dateKey(addDays(now, -1));
  if (w === 'next week') return dateKey(addDays(now, 7));
  const day = DAYS.findIndex((n) => n === w || (w.length >= 3 && n.startsWith(w)));
  if (day >= 0) return dateKey(addDays(now, ((day - now.getDay() + 6) % 7) + 1));
  return null;
}

/** The suggestions the "@" menu offers for what was typed: dates that fit first. */
export function dateChoices(query: string, now: Date = new Date()): { label: string; key: string }[] {
  const q = query.trim().toLowerCase();
  const all: { label: string; key: string }[] = [
    { label: 'Today', key: dateKey(now) },
    { label: 'Tomorrow', key: dateKey(addDays(now, 1)) },
    { label: 'Next week', key: dateKey(addDays(now, 7)) },
    { label: 'Yesterday', key: dateKey(addDays(now, -1)) },
  ];
  const typed = parseDateWord(q, now);
  const hit = all.filter((c) => !q || c.label.toLowerCase().startsWith(q));
  if (typed && !hit.some((h) => h.key === typed)) hit.unshift({ label: dateLabel(typed), key: typed });
  return hit;
}

/** An address a bookmark may point at: http(s) only (never script, data or file addresses). */
export function safeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  if (!t || t.length > 2000) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : 'https://' + t);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}
/** "example.com" for a bookmark's title when there is nothing better (no request is made to find the real title). */
export const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

/** Ids of the files a script's text uses (`data-file="…"` on a picture, audio, PDF or file block); only well-formed ids count. */
export function fileIdsInHtml(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/data-file="([^"]{1,64})"/g)) if (isSafeId(m[1])) out.add(m[1]);
  return [...out];
}

/** Ids of the sub-pages a script's text holds (`data-subpage="…"`). */
export function subpageIdsInHtml(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/data-subpage="([^"]{1,64})"/g)) if (isSafeId(m[1])) out.add(m[1]);
  return [...out];
}

/** The [[titles]] in some text, in order. */
export function mentionsIn(text: string): { title: string; index: number }[] {
  return [...text.matchAll(/\[\[([^\[\]\n]{1,120})\]\]/g)].map((m) => ({ title: m[1], index: m.index ?? 0 }));
}
