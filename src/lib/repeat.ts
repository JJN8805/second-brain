/**
 * Checklists that clear themselves in a loop, reminders on items, and the log of finished periods (pure).
 *
 * A repeating list counts periods from an `anchor` day: period k starts at the anchor plus k × (n days / weeks / months), at the
 * time `at`. Every rule lives here and nothing else decides it: the phone's native side is only told *when* to wake (the app puts the
 * coming reset and reminder times in the widget snapshot) and queues "reset" / "remind" actions that the app applies with these functions.
 */
import type { ChecklistBlock, ChecklistItem, ChecklistRepeat, ItemReminder, PeriodEntry, ReminderEvery } from '../types';
import { dateKey } from './daily';

export const MAX_LOG = 400;
const MAX_N = { days: 365, weeks: 52, months: 24 } as const;
const DAY = 86_400_000;

const isKey = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T12:00:00'));
const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const whole = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null);

/* ------------------------------ cleaning (stored data, sync, imports) ------------------------------ */

export const EVERY: readonly ReminderEvery[] = ['day', 'weekdays', 'week', 'month', 'year'];

export function cleanRemind(v: unknown): ItemReminder | undefined {
  if (!isObj(v) || !isTime(v.time)) return undefined;
  const out: ItemReminder = { time: v.time };
  if (v.date !== undefined) {
    if (!isKey(v.date)) return undefined;
    out.date = v.date;
  }
  const off = whole(v.offset, 0, 365);
  if (off && !out.date) out.offset = off;
  if (out.date && typeof v.every === 'string' && (EVERY as readonly string[]).includes(v.every)) out.every = v.every as ReminderEvery;
  return out;
}

function cleanEntry(v: unknown): PeriodEntry | null {
  if (!isObj(v)) return null;
  const k = whole(v.k, 0, 1_000_000);
  const total = whole(v.total, 0, 10_000);
  const done = whole(v.done, 0, 10_000);
  if (k === null || total === null || done === null || !isKey(v.start) || done > total) return null;
  const ids = Array.isArray(v.ids) ? v.ids.filter((x): x is string => typeof x === 'string' && x.length <= 80).slice(0, 10_000) : [];
  return { k, start: v.start, done, total, ids };
}

/** A stored repeat rule brought into shape, or undefined when it is not whole (the list then simply does not repeat). */
export function cleanRepeat(v: unknown): ChecklistRepeat | undefined {
  if (!isObj(v)) return undefined;
  const every = v.every;
  if (every !== 'days' && every !== 'weeks' && every !== 'months') return undefined;
  const n = whole(v.n, 1, MAX_N[every]);
  const k = whole(v.k, 0, 1_000_000);
  if (n === null || k === null || !isTime(v.at) || !isKey(v.anchor)) return undefined;
  const seen = new Set<string>(); // one entry per start day: a list whose period was changed keeps its older entries
  const log: PeriodEntry[] = [];
  for (const e of Array.isArray(v.log) ? v.log : []) {
    const c = cleanEntry(e);
    if (c && !seen.has(c.start)) {
      seen.add(c.start);
      log.push(c);
    }
  }
  log.sort((a, b) => a.start.localeCompare(b.start) || a.k - b.k);
  return { every, n, at: v.at, anchor: v.anchor, k, log: log.slice(-MAX_LOG) };
}

/* ------------------------------ the periods ------------------------------ */

/** The moment period `k` begins (local time). */
export function boundaryOf(r: Pick<ChecklistRepeat, 'every' | 'n' | 'at' | 'anchor'>, k: number): number {
  const [y, m, d] = r.anchor.split('-').map(Number);
  const [hh, mm] = r.at.split(':').map(Number);
  if (r.every === 'days') return new Date(y, m - 1, d + k * r.n, hh, mm).getTime();
  if (r.every === 'weeks') return new Date(y, m - 1, d + k * r.n * 7, hh, mm).getTime();
  const mi = m - 1 + k * r.n;
  const last = new Date(y, mi + 1, 0).getDate(); // a 31st anchor lands on the 28th–30th of a shorter month, never spills over
  return new Date(y, mi, Math.min(d, last), hh, mm).getTime();
}

/** Which period a moment falls in (never below 0: before the first boundary the first period is already running). */
export function periodAt(r: Pick<ChecklistRepeat, 'every' | 'n' | 'at' | 'anchor'>, at: number): number {
  const first = boundaryOf(r, 0);
  const span = r.every === 'days' ? r.n * DAY : r.every === 'weeks' ? r.n * 7 * DAY : r.n * 30 * DAY;
  let k = Math.max(0, Math.floor((at - first) / span));
  for (let guard = 0; guard < 100_000 && boundaryOf(r, k + 1) <= at; guard++) k++;
  for (let guard = 0; guard < 100_000 && k > 0 && boundaryOf(r, k) > at; guard++) k--;
  return k;
}

/** A new rule starting now: the current period began today, and the list clears at `at` when the period is over. */
export function startRepeat(every: ChecklistRepeat['every'], n: number, at: string, now: Date = new Date()): ChecklistRepeat {
  const clean = whole(n, 1, MAX_N[every]) ?? 1;
  return { every, n: clean, at: isTime(at) ? at : '00:00', anchor: dateKey(now), k: 0, log: [] };
}

const written = (items: readonly ChecklistItem[]) => items.filter((i) => i.text.trim() !== '');

/**
 * Closes every period that ended by `at`: each finished period is logged (the first with what was ticked, any skipped ones with nothing,
 * since nobody could tick them) and the ticks are cleared. Nothing changes when no period ended. Applying it twice is harmless.
 */
export function advanceTo(b: ChecklistBlock, at: number): { block: ChecklistBlock; closed: PeriodEntry[] } {
  const r = b.repeat;
  if (!r) return { block: b, closed: [] };
  const now = periodAt(r, at);
  if (now <= r.k) return { block: b, closed: [] };
  const items = written(b.items);
  const ticked = items.filter((i) => i.done);
  const closed: PeriodEntry[] = [];
  for (let k = r.k; k < now && closed.length < MAX_LOG; k++) {
    const first = k === r.k;
    closed.push({ k, start: dateKey(new Date(boundaryOf(r, k))), done: first ? ticked.length : 0, total: items.length, ids: first ? ticked.map((i) => i.id) : [] });
  }
  const log = [...r.log.filter((e) => !closed.some((c) => c.start === e.start)), ...closed].slice(-MAX_LOG);
  return { block: { ...b, items: b.items.map((i) => (i.done ? { ...i, done: false } : i)), repeat: { ...r, k: now, log } }, closed };
}

/* ------------------------------ what the log says ------------------------------ */

export interface PeriodStats {
  periods: number;
  complete: number;
  /** Items done across all finished periods, over items counted. */
  rate: number;
  /** Complete periods in a row, counting back from the latest finished one. */
  streak: number;
  best: number;
}

/** A period counts as complete when every item was done (a list with no items cannot be complete). */
export const isComplete = (e: PeriodEntry) => e.total > 0 && e.done >= e.total;

export function periodStats(log: readonly PeriodEntry[]): PeriodStats {
  let complete = 0;
  let done = 0;
  let total = 0;
  let run = 0;
  let best = 0;
  for (const e of log) {
    done += e.done;
    total += e.total;
    if (isComplete(e)) {
      complete++;
      run++;
      best = Math.max(best, run);
    } else run = 0;
  }
  return { periods: log.length, complete, rate: total ? done / total : 0, streak: run, best };
}

/* ------------------------------ reminders ------------------------------ */

export interface Fire {
  itemId: string;
  text: string;
  at: number;
}

const atOn = (day: Date, time: string) => {
  const [hh, mm] = time.split(':').map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hh, mm).getTime();
};

/** The `k`-th time a repeating reminder comes (k = 0 is the first, on its own date). A month or year anchored on the 29th–31st clamps without drifting. Weekdays: k counts weekdays only. */
function nthOccurrence(rm: ItemReminder, k: number): number {
  const base = new Date(rm.date + 'T12:00:00');
  const y = base.getFullYear(), m = base.getMonth(), d = base.getDate();
  switch (rm.every) {
    case 'week': return atOn(new Date(y, m, d + 7 * k), rm.time);
    case 'month': {
      const first = new Date(y, m + k, 1);
      return atOn(new Date(first.getFullYear(), first.getMonth(), Math.min(d, new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate())), rm.time);
    }
    case 'year': {
      const dim = new Date(y + k, m + 1, 0).getDate();
      return atOn(new Date(y + k, m, Math.min(d, dim)), rm.time);
    }
    case 'weekdays': {
      // the k-th Monday-to-Friday day on or after the date
      let day = new Date(y, m, d), left = k;
      const isWork = (x: Date) => x.getDay() >= 1 && x.getDay() <= 5;
      if (!isWork(day)) day = new Date(y, m, d + (day.getDay() === 6 ? 2 : 1));
      while (left > 0) {
        day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
        if (isWork(day)) left--;
      }
      return atOn(day, rm.time);
    }
    default: return atOn(new Date(y, m, d + k), rm.time);
  }
}

/** The times a dated reminder comes in (from, to], soonest first: one time when it does not repeat. */
export function occurrencesIn(rm: ItemReminder, from: number, to: number, limit = 200): number[] {
  if (!rm.date) return [];
  if (!rm.every) {
    const t = nthOccurrence({ ...rm, every: undefined }, 0);
    return t > from && t <= to ? [t] : [];
  }
  const out: number[] = [];
  // Skip ahead roughly instead of walking from the first day (a daily reminder from years ago).
  const first = nthOccurrence(rm, 0);
  const guess = from > first ? Math.floor((from - first) / (rm.every === 'week' ? 7 * DAY : rm.every === 'month' ? 31 * DAY : rm.every === 'year' ? 366 * DAY : rm.every === 'weekdays' ? 7 * DAY / 5 : DAY)) - 2 : 0;
  for (let k = Math.max(0, guess), n = 0; n < 4000 && out.length < limit; k++, n++) {
    const t = nthOccurrence(rm, k);
    if (t > to) break;
    if (t > from) out.push(t);
  }
  return out;
}

/** The next time a dated reminder comes strictly after `after` (null when it was once and has passed). */
export function nextOccurrence(rm: ItemReminder, after: number): number | null {
  return occurrencesIn(rm, after, after + 400 * DAY, 1)[0] ?? null;
}

/**
 * Reminders that fall in (from, to], soonest first. Items already done are skipped, and an item done in the current period is not
 * reminded again until the list clears. A reminder with no date on a list that does not repeat never fires.
 */
export function remindersIn(b: ChecklistBlock, from: number, to: number, limit = 200): Fire[] {
  const out: Fire[] = [];
  const r = b.repeat;
  for (const item of b.items) {
    const rm = item.remind;
    if (!rm || !item.text.trim()) continue;
    if (rm.date) {
      // A reminder that comes again goes on until it is taken away: ticking it does not stop the next one (the Reminders screen moves it on).
      if (rm.every) {
        for (const t of occurrencesIn(rm, from, to, 20)) out.push({ itemId: item.id, text: item.text.trim(), at: t });
        continue;
      }
      if (item.done) continue;
      const t = atOn(new Date(rm.date + 'T12:00:00'), rm.time);
      if (t > from && t <= to) out.push({ itemId: item.id, text: item.text.trim(), at: t });
      continue;
    }
    if (!r) continue;
    const startK = periodAt(r, from);
    for (let k = startK, n = 0; n < 400; k++, n++) {
      const begin = boundaryOf(r, k);
      if (begin > to) break; // a reminder never comes before its period begins
      const day = new Date(begin);
      day.setDate(day.getDate() + (rm.offset ?? 0));
      const t = atOn(day, rm.time);
      if (t >= boundaryOf(r, k + 1)) continue; // an offset past the end of its period
      if (t > to) break;
      if (t <= from) continue;
      if (k === r.k && item.done) continue;
      out.push({ itemId: item.id, text: item.text.trim(), at: t });
    }
  }
  return out.sort((a, b) => a.at - b.at || a.itemId.localeCompare(b.itemId)).slice(0, limit);
}

/** When the list will clear next, within `to` (at most `limit`), for the phone to wake at. */
export function resetsIn(b: ChecklistBlock, from: number, to: number, limit = 60): number[] {
  const r = b.repeat;
  if (!r) return [];
  const out: number[] = [];
  for (let k = periodAt(r, from) + 1; out.length < limit; k++) {
    const t = boundaryOf(r, k);
    if (t > to) break;
    if (t > from) out.push(t);
  }
  return out;
}

/* ------------------------------ typing a reminder ------------------------------ */

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * Reads what a person typed into "Remind me at…": a time (`9:30`, `9am`, `17:00`), optionally with `today`, `tomorrow` or a date
 * (`2026-12-05 09:00`) for one reminder on that day, or, on a repeating list, `day 3 9am` for the third day of every period. A time alone
 * repeats every period on a repeating list and means the next time it is that time on a list that does not repeat. Null when it is not understood.
 */
export function parseReminder(input: string, repeating: boolean, now: Date = new Date()): ItemReminder | null {
  let s = input.trim().toLowerCase();
  if (!s) return null;
  let date: string | undefined;
  let offset = 0;
  const iso = s.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso) {
    if (!isKey(iso[1])) return null;
    date = iso[1];
    s = s.replace(iso[0], ' ');
  }
  const word = s.match(/\b(today|tomorrow)\b/);
  if (word) {
    if (date) return null;
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (word[1] === 'tomorrow' ? 1 : 0));
    date = dateKey(d);
    s = s.replace(word[0], ' ');
  }
  const day = s.match(/\bday\s+(\d{1,3})\b/);
  if (day) {
    if (date || !repeating) return null;
    offset = Number(day[1]) - 1;
    if (offset < 0 || offset > 365) return null;
    s = s.replace(day[0], ' ');
  }
  const t = s.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!t) return null;
  let h = Number(t[1]);
  const m = t[2] ? Number(t[2]) : 0;
  if (m > 59) return null;
  if (t[3]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (t[3] === 'pm' ? 12 : 0);
  } else if (h > 23) return null;
  const time = `${pad2(h)}:${pad2(m)}`;
  if (date) return { time, date };
  if (repeating) return offset ? { time, offset } : { time };
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
  return { time, date: dateKey(next.getTime() > now.getTime() ? next : new Date(next.getFullYear(), next.getMonth(), next.getDate() + 1)) };
}

export const EVERY_WORDS: Record<ReminderEvery, string> = { day: 'every day', weekdays: 'Monday to Friday', week: 'every week', month: 'every month', year: 'every year' };

/** A reminder in words, for the item's button and the menu: "every period at 09:00", "on 2026-12-05 at 09:00". */
export function describeReminder(r: ItemReminder): string {
  if (r.date) return `${r.every ? `${EVERY_WORDS[r.every]} from ` : 'on '}${r.date} at ${r.time}`;
  return r.offset ? `day ${r.offset + 1} of each period at ${r.time}` : `each period at ${r.time}`;
}
