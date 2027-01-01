/**
 * The Reminders screen's actions. A reminder is a checklist item with a dated `remind` (see lib/reminders.ts), so everything goes through
 * `updateBlock` / `mutatePage`: undo, saving, sync and the phone's alarms are the ones every list already has.
 */
import { create } from 'zustand';
import type { ChecklistBlock, ItemReminder, Page } from '../types';
import { collectReminders, tick, type ReminderEntry } from '../lib/reminders';
import { isArchived } from '../lib/pages';
import { newId } from '../lib/util';
import { createPage, updateBlock, useNotes } from './notes';
import { toast } from './ui';

/** Which reminder the screen is editing (its item id), '' for the form that makes a new one, null for none. */
export const useReminderForm = create<{ editing: string | null }>(() => ({ editing: null }));
export const openReminderForm = (editing: string = '') => useReminderForm.setState({ editing });
export const closeReminderForm = () => useReminderForm.setState({ editing: null });

/** The Reminders list of the open workspace, if it has one yet. */
export function remindersList(pages: Record<string, Page> = useNotes.getState().pages): { page: Page; block: ChecklistBlock } | null {
  for (const p of Object.values(pages)) {
    if (isArchived(p) || p.kind === 'template') continue;
    const block = p.blocks.find((b): b is ChecklistBlock => b.type === 'checklist' && b.reminders === true);
    if (block) return { page: p, block };
  }
  return null;
}

/** The page and list new reminders go to, made the first time one is added. */
function ensureList(): { pageId: string; blockId: string } {
  const have = remindersList();
  if (have) return { pageId: have.page.id, blockId: have.block.id };
  const blockId = newId();
  const page = createPage({
    title: 'Reminders list',
    blocks: [{ id: blockId, type: 'checklist', x: 40, y: 40, w: 360, h: 120, z: 1, items: [], reminders: true } as ChecklistBlock],
  });
  return { pageId: page.id, blockId };
}

/** Adds a reminder. Returns the item's id, or '' when there is nothing to remind about. */
export function addReminder(text: string, remind: ItemReminder): string {
  const t = text.trim().slice(0, 500);
  if (!t) return '';
  const { pageId, blockId } = ensureList();
  const id = newId();
  updateBlock<ChecklistBlock>(pageId, blockId, (b) => {
    b.items.push({ id, text: t, done: false, remind });
    b.h = Math.max(b.h, 24 + 28 * (b.items.length + 1));
  });
  return id;
}

const find = (itemId: string): ReminderEntry | undefined => collectReminders(Object.values(useNotes.getState().pages)).find((e) => e.itemId === itemId);

export function editReminder(itemId: string, change: { text?: string; remind?: ItemReminder }) {
  const e = find(itemId);
  if (!e) return;
  updateBlock<ChecklistBlock>(e.pageId, e.blockId, (b) => {
    const item = b.items.find((i) => i.id === itemId);
    if (!item) return;
    if (change.text !== undefined && change.text.trim()) item.text = change.text.trim().slice(0, 500);
    if (change.remind) {
      item.remind = change.remind;
      item.done = false; // a new time means it is a live reminder again
    }
  });
}

/** Ticks a once-only reminder (or un-ticks it); a repeating one moves to its next time. */
export function tickReminder(itemId: string, now: number = Date.now()) {
  const e = find(itemId);
  if (!e) return;
  const next = tick(e, now);
  updateBlock<ChecklistBlock>(e.pageId, e.blockId, (b) => {
    const item = b.items.find((i) => i.id === itemId);
    if (!item) return;
    item.done = next.done;
    item.remind = next.remind;
  });
  if (e.remind.every && !e.done) toast('Done. The next one is set.');
}

/** A repeating reminder ticked elsewhere (a notification's Done, a list) moves on to its next time, as if it had been ticked here. */
export function settleReminders(now: number = Date.now()) {
  for (const e of collectReminders(Object.values(useNotes.getState().pages))) if (e.done && e.remind.every) tickReminder(e.itemId, now);
}

/** Removes the reminder but leaves the item (it may be on a list you use); on the Reminders list itself the item goes. */
export function removeReminder(itemId: string) {
  const e = find(itemId);
  if (!e) return;
  updateBlock<ChecklistBlock>(e.pageId, e.blockId, (b) => {
    if (e.own) b.items = b.items.filter((i) => i.id !== itemId);
    else {
      const item = b.items.find((i) => i.id === itemId);
      if (item) delete item.remind;
    }
  });
}
