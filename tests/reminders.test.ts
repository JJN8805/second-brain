import { describe, expect, it } from 'vitest';
import type { ChecklistBlock, ItemReminder, Page } from '../src/types';
import { buildRemind, collectReminders, defaultWhen, groupOf, groupReminders, describeWhen, tick, type ReminderEntry } from '../src/lib/reminders';
import { cleanRemind, nextOccurrence, occurrencesIn, remindersIn } from '../src/lib/repeat';

const at = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const rm = (date: string, every?: ItemReminder['every'], time = '09:00'): ItemReminder => ({ date, time, ...(every ? { every } : {}) });
const entry = (remind: ItemReminder, done = false, text = 'Call mum'): ReminderEntry => ({ pageId: 'p', blockId: 'b', itemId: 'i' + text, text, remind: remind as ReminderEntry['remind'], done, pageTitle: 'P', own: true });

describe('a reminder that comes again', () => {
  it('every day, every week, every month and every year', () => {
    expect(occurrencesIn(rm('2026-12-21', 'day'), at(2026, 12, 21, 9, 0), at(2026, 12, 24, 23), 10)).toEqual([at(2026, 12, 22), at(2026, 12, 23), at(2026, 12, 24)]);
    expect(occurrencesIn(rm('2026-12-21', 'week'), 0, at(2027, 1, 12, 23), 10)).toEqual([at(2026, 12, 21), at(2026, 12, 28), at(2027, 1, 4), at(2027, 1, 11)]);
    expect(occurrencesIn(rm('2026-01-31', 'month'), at(2026, 1, 31), at(2026, 4, 30, 23), 10)).toEqual([at(2026, 2, 28), at(2026, 3, 31), at(2026, 4, 30)]); // clamps without drifting
    expect(occurrencesIn(rm('2024-02-29', 'year'), at(2024, 2, 29), at(2028, 3, 1), 10)).toEqual([at(2025, 2, 28), at(2026, 2, 28), at(2027, 2, 28), at(2028, 2, 29)]);
  });
  it('Monday to Friday skips the weekend', () => {
    // 2026-12-24 is a Thursday
    expect(occurrencesIn(rm('2026-12-24', 'weekdays'), 0, at(2026, 12, 29, 23), 10)).toEqual([at(2026, 12, 24), at(2026, 12, 25), at(2026, 12, 28), at(2026, 12, 29)]);
    // a weekend start moves to Monday
    expect(occurrencesIn(rm('2026-12-26', 'weekdays'), 0, at(2026, 12, 29, 23), 10)).toEqual([at(2026, 12, 28), at(2026, 12, 29)]);
  });
  it('skips ahead for a reminder that began long ago', () => {
    const t = Date.now();
    const next = nextOccurrence(rm('2020-01-01', 'day'), t);
    expect(next).not.toBeNull();
    expect(next! - t).toBeLessThanOrEqual(86_400_000);
  });
  it('a once-only reminder is one time, or none after it has passed', () => {
    expect(occurrencesIn(rm('2026-12-21'), 0, at(2027, 1, 1))).toEqual([at(2026, 12, 21)]);
    expect(nextOccurrence(rm('2026-12-21'), at(2026, 12, 22))).toBeNull();
  });
  it('is read from storage only when whole', () => {
    expect(cleanRemind({ time: '09:00', date: '2026-12-21', every: 'week' })?.every).toBe('week');
    expect(cleanRemind({ time: '09:00', date: '2026-12-21', every: 'fortnight' })?.every).toBeUndefined();
    expect(cleanRemind({ time: '09:00', every: 'week' })?.every).toBeUndefined(); // needs a date
  });
  it('keeps coming when the item is ticked, and is found by the phone and the computer', () => {
    const b = { id: 'b', type: 'checklist', items: [{ id: 'i1', text: 'Water plants', done: true, remind: rm('2026-12-21', 'day') }] } as unknown as ChecklistBlock;
    expect(remindersIn(b, at(2026, 12, 21), at(2026, 12, 23, 23)).map((f) => f.at)).toEqual([at(2026, 12, 22), at(2026, 12, 23)]);
    const once = { ...b, items: [{ ...b.items[0], remind: rm('2026-12-22') }] } as ChecklistBlock;
    expect(remindersIn(once, 0, at(2027, 1, 1))).toEqual([]); // done and once-only: never
  });
});

describe('the Reminders screen', () => {
  const now = at(2026, 12, 21, 12, 0);
  it('sorts into overdue, today, tomorrow, later and done', () => {
    const es = [
      entry(rm('2026-12-21', undefined, '08:00'), false, 'a'),
      entry(rm('2026-12-21', undefined, '18:00'), false, 'b'),
      entry(rm('2026-12-22'), false, 'c'),
      entry(rm('2027-01-05'), false, 'd'),
      entry(rm('2026-12-20'), true, 'e'),
    ];
    expect(es.map((e) => groupOf(e, now))).toEqual(['overdue', 'today', 'tomorrow', 'later', 'done']);
    expect(groupReminders(es, now).map((g) => g.group)).toEqual(['overdue', 'today', 'tomorrow', 'later', 'done']);
    expect(describeWhen(es[1], now)).toBe('Today 18:00');
    expect(describeWhen(es[2], now)).toBe('Tomorrow 09:00');
  });
  it('ticking a once-only reminder marks it done, ticking again undoes it', () => {
    const e = entry(rm('2026-12-21'));
    expect(tick(e, now).done).toBe(true);
    expect(tick({ ...e, done: true }, now).done).toBe(false);
  });
  it('ticking a repeating reminder moves it to its next time and leaves it unticked', () => {
    const e = entry(rm('2026-12-21', 'day', '09:00'));
    const t = tick(e, now);
    expect(t.done).toBe(false);
    expect(t.remind.date).toBe('2026-12-22');
    expect(t.remind.every).toBe('day');
    // ticked a day late: the next one is still in the future
    expect(tick(entry(rm('2026-12-10', 'week')), now).remind.date).toBe('2026-12-24');
  });
  it('collects every dated reminder of the pages it is given, wherever it was made, and skips archived pages', () => {
    const list = (items: ChecklistBlock['items']) => ({ id: 'b', type: 'checklist', x: 0, y: 0, w: 1, h: 1, z: 1, items }) as ChecklistBlock;
    const pages = [
      { id: 'p1', title: 'Shopping', blocks: [list([{ id: 'i1', text: 'Milk', done: false, remind: { time: '08:00', date: '2026-12-22' } }, { id: 'i2', text: 'No time', done: false }, { id: 'i3', text: 'Each period', done: false, remind: { time: '08:00' } }])] },
      { id: 'p2', title: 'Old', archived: true, blocks: [list([{ id: 'i4', text: 'Gone', done: false, remind: { time: '08:00', date: '2026-12-22' } }])] },
    ] as unknown as Page[];
    expect(collectReminders(pages).map((e) => e.text)).toEqual(['Milk']);
  });
  it('builds a reminder from the form only when the day and time are real', () => {
    expect(buildRemind('2026-12-21', '09:30', '')).toEqual({ time: '09:30', date: '2026-12-21' });
    expect(buildRemind('2026-12-21', '09:30', 'week')).toEqual({ time: '09:30', date: '2026-12-21', every: 'week' });
    expect(buildRemind('', '09:30', '')).toBeNull();
    expect(buildRemind('2026-13-40', '09:30', '')).toBeNull();
    expect(buildRemind('2026-12-21', '25:00', '')).toBeNull();
  });
  it('starts the form a little ahead, on a five-minute mark', () => {
    const w = defaultWhen(new Date(2026, 11, 21, 14, 52));
    expect(w).toEqual({ date: '2026-12-21', time: '14:55' });
  });
});
