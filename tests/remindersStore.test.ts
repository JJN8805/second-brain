import { beforeEach, describe, expect, it, vi } from 'vitest';

const toasts: string[] = [];
vi.mock('../src/store/ui', () => ({ toast: (m: string) => toasts.push(m), openMenu: () => {}, useUi: { getState: () => ({}) } }));

import { addReminder, editReminder, remindersList, removeReminder, settleReminders, tickReminder } from '../src/store/reminders';
import { createPage, useNotes } from '../src/store/notes';
import { collectReminders } from '../src/lib/reminders';
import type { ChecklistBlock } from '../src/types';

const all = () => collectReminders(Object.values(useNotes.getState().pages));

beforeEach(() => {
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  toasts.length = 0;
  useNotes.setState({ filter: { kind: 'all' }, pages: {}, groups: [], cardFolders: [], workspace: null } as never);
});

describe('adding and changing reminders', () => {
  it('the first reminder makes the Reminders list, the next ones join it', () => {
    expect(remindersList()).toBeNull();
    const a = addReminder('Call mum', { time: '09:00', date: '2026-12-22' });
    const b = addReminder('Pay rent', { time: '10:00', date: '2026-12-23', every: 'month' });
    expect(a && b).toBeTruthy();
    const l = remindersList()!;
    expect(l.page.title).toBe('Reminders list');
    expect(l.block.items.map((i) => i.text)).toEqual(['Call mum', 'Pay rent']);
    expect(Object.keys(useNotes.getState().pages).length).toBe(1);
  });
  it('refuses a reminder with no words', () => {
    expect(addReminder('   ', { time: '09:00', date: '2026-12-22' })).toBe('');
    expect(remindersList()).toBeNull();
  });
  it('finds reminders made on other lists, and removing one there leaves the item', () => {
    const p = createPage({ title: 'Shopping', blocks: [{ id: 'b1', type: 'checklist', x: 0, y: 0, w: 300, h: 100, z: 1, items: [{ id: 'm', text: 'Milk', done: false, remind: { time: '08:00', date: '2026-12-22' } }] } as ChecklistBlock] });
    expect(all().map((e) => e.text)).toEqual(['Milk']);
    removeReminder('m');
    expect(all()).toEqual([]);
    expect((useNotes.getState().pages[p.id].blocks[0] as ChecklistBlock).items.map((i) => i.text)).toEqual(['Milk']);
  });
  it('removing one on the Reminders list deletes it', () => {
    const id = addReminder('Call mum', { time: '09:00', date: '2026-12-22' });
    removeReminder(id);
    expect(remindersList()!.block.items).toEqual([]);
  });
  it('editing sets the words and the time, and makes a done reminder live again', () => {
    const id = addReminder('Call mum', { time: '09:00', date: '2026-12-22' });
    tickReminder(id);
    expect(remindersList()!.block.items[0].done).toBe(true);
    editReminder(id, { text: 'Call dad', remind: { time: '11:00', date: '2026-12-30', every: 'week' } });
    const item = remindersList()!.block.items[0];
    expect([item.text, item.done, item.remind?.every]).toEqual(['Call dad', false, 'week']);
  });
  it('ticking a repeating reminder moves it on and says so', () => {
    const id = addReminder('Water plants', { time: '09:00', date: '2020-01-01', every: 'day' });
    tickReminder(id, new Date(2026, 11, 21, 12).getTime());
    expect(remindersList()!.block.items[0].remind?.date).toBe('2026-12-22');
    expect(toasts.some((t) => /next one/.test(t))).toBe(true);
  });
  it('a repeating reminder ticked on the phone or in a list moves on when the screen settles it', () => {
    addReminder('Water plants', { time: '09:00', date: '2020-01-01', every: 'week' });
    useNotes.setState((s) => {
      const l = remindersList(s.pages)!;
      return { pages: { ...s.pages, [l.page.id]: { ...l.page, blocks: [{ ...l.block, items: l.block.items.map((i) => ({ ...i, done: true })) }] } } } as never;
    });
    settleReminders(new Date(2026, 11, 21, 12).getTime());
    const item = remindersList()!.block.items[0];
    expect(item.done).toBe(false);
    expect(item.remind!.date! > '2026-12-21').toBe(true);
  });
});
