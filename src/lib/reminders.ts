/**
 * The Reminders screen's rules (pure): which items are reminders, when each is due, how they group, and what ticking one does.
 *
 * A reminder is an ordinary checklist item with `remind.date` (and optionally `remind.every`), so the phone's alarms, the computer's
 * notifications (`remindersBetween`), sync, backups and search already carry it. The screen lists every such item of the open workspace,
 * wherever it was made; the ones it makes itself go to one list per workspace marked `ChecklistBlock.reminders`.
 */
import type { ChecklistBlock, ItemReminder, Page, ReminderEvery } from '../types';
import { dateKey } from './daily';
import { isArchived } from './pages';
import { EVERY_WORDS, nextOccurrence, occurrencesIn } from './repeat';

export const EVERY_CHOICES: { id: ReminderEvery | ''; label: string }[] = [
  { id: '', label: 'Never' },
  { id: 'day', label: 'Every day' },
  { id: 'weekdays', label: 'Monday to Friday' },
  { id: 'week', label: 'Every week' },
  { id: 'month', label: 'Every month' },
  { id: 'year', label: 'Every year' },
];

export interface ReminderEntry {
  pageId: string;
  blockId: string;
  itemId: string;
  text: string;
  remind: ItemReminder & { date: string };
  done: boolean;
  /** The page it lives on, for "from …" when it is not on the Reminders list itself. */
  pageTitle: string;
  /** On the list the Reminders screen adds to. */
  own: boolean;
}

export type ReminderGroup = 'overdue' | 'today' | 'tomorrow' | 'later' | 'done';
export const GROUP_LABEL: Record<ReminderGroup, string> = { overdue: 'Overdue', today: 'Today', tomorrow: 'Tomorrow', later: 'Later', done: 'Done' };
export const GROUP_ORDER: ReminderGroup[] = ['overdue', 'today', 'tomorrow', 'later', 'done'];

const atOf = (r: ItemReminder & { date: string }): number => {
  const [h, m] = r.time.split(':').map(Number);
  const d = new Date(r.date + 'T12:00:00');
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime();
};

/** Every item with a dated reminder on these pages (not archived), in no particular order. */
export function collectReminders(pages: readonly Page[]): ReminderEntry[] {
  const out: ReminderEntry[] = [];
  for (const p of pages) {
    if (isArchived(p) || p.kind === 'template') continue;
    for (const b of p.blocks) {
      if (b.type !== 'checklist') continue;
      for (const i of (b as ChecklistBlock).items) {
        if (i.remind?.date && i.text.trim()) out.push({ pageId: p.id, blockId: b.id, itemId: i.id, text: i.text.trim(), remind: i.remind as ReminderEntry['remind'], done: i.done, pageTitle: p.title, own: (b as ChecklistBlock).reminders === true });
      }
    }
  }
  return out;
}

/** When it is (next) due: a once-only reminder at its own time; one that repeats at the date the screen keeps moved on. */
export const dueAt = (e: ReminderEntry): number => atOf(e.remind);

/** Whether the item counts as finished: a repeating one never does (ticking it moves it on). */
export const isDone = (e: ReminderEntry): boolean => e.done && !e.remind.every;

export function groupOf(e: ReminderEntry, now: number): ReminderGroup {
  if (isDone(e)) return 'done';
  const due = dueAt(e);
  const today = new Date(now);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  if (due < now) return 'overdue';
  if (due < start + 86_400_000) return 'today';
  if (due < start + 2 * 86_400_000) return 'tomorrow';
  return 'later';
}

/** Sorted into the screen's sections: overdue and the rest soonest first, done last-due first. Empty sections are left out. */
export function groupReminders(entries: readonly ReminderEntry[], now: number): { group: ReminderGroup; items: ReminderEntry[] }[] {
  const by = new Map<ReminderGroup, ReminderEntry[]>();
  for (const e of entries) {
    const g = groupOf(e, now);
    by.set(g, [...(by.get(g) ?? []), e]);
  }
  return GROUP_ORDER.filter((g) => by.has(g)).map((g) => ({
    group: g,
    items: by.get(g)!.sort((a, b) => (g === 'done' ? dueAt(b) - dueAt(a) : dueAt(a) - dueAt(b)) || a.text.localeCompare(b.text)),
  }));
}

/** "Today 14:53", "Tomorrow 09:00", "Mon 22 Dec 09:00", with the year when it is not this one. */
export function describeWhen(e: ReminderEntry, now: number): string {
  const due = new Date(dueAt(e));
  const g = groupOf(e, now);
  const day = g === 'today' ? 'Today' : g === 'tomorrow' ? 'Tomorrow' : due.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: due.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric' });
  return `${day} ${e.remind.time}`;
}

export const describeEvery = (e: ReminderEntry): string => (e.remind.every ? EVERY_WORDS[e.remind.every] : '');

/** What ticking a reminder does: a once-only one is marked done; one that repeats moves to its next time (and stays unticked). */
export function tick(e: ReminderEntry, now: number): { done: boolean; remind: ItemReminder } {
  if (!e.remind.every) return { done: !e.done, remind: e.remind };
  const next = nextOccurrence(e.remind, Math.max(now, dueAt(e)));
  return { done: false, remind: next === null ? e.remind : { ...e.remind, date: dateKey(new Date(next)) } };
}

/** A reminder from the form's three answers; null when the date or time is missing or not real. */
export function buildRemind(date: string, time: string, every: ReminderEvery | ''): ItemReminder | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + 'T12:00:00')) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  return every ? { time, date, every } : { time, date };
}

/** A time a few minutes ahead, rounded up to the next five, for the form to start with. */
export function defaultWhen(now: Date = new Date()): { date: string; time: string } {
  const t = new Date(Math.ceil((now.getTime() + 60_000) / 300_000) * 300_000);
  return { date: dateKey(t), time: `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}` };
}

export { occurrencesIn };
