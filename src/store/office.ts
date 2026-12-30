/** Making and changing Workspace pages (documents and spreadsheets). Every change goes through `mutatePage`/`updateBlock`, so undo, saving and sync work as for any page. */
import type { Block, CalcMeta, NoteBlock, Page, TableBlock } from '../types';
import { sheetBlock, docBlock, type OfficeApp } from '../lib/office/app';
import type { GridState } from '../lib/office/sheetModel';
import { starterById, startersFor, type Starter } from '../lib/office/starters';
import { withLook, type DocLook } from '../lib/office/docLook';
import { newId } from '../lib/util';
import { createPage, updateBlock, useNotes } from './notes';

/** A new page from a starter (a blank one when none is named). Workspace pages have no edges: the screen is the page. */
export function createOfficePage(app: OfficeApp, starterId?: string): Page | null {
  const starter: Starter | undefined = (starterId ? starterById(starterId) : undefined) ?? startersFor(app)[0];
  if (!starter || starter.app !== app) return null;
  const built = starter.build('w' + newId().slice(0, 6));
  return createPage({ title: built.title, blocks: built.blocks as Block[], arrows: built.arrows ?? [], sheet: null });
}

/** A Word, Excel or CSV file opened as a new page. Throws a message fit to show when the file can't be read. */
export async function importOfficeFile(file: File): Promise<Page> {
  const { openOfficeFile } = await import('../export/officeImport');
  const opened = await openOfficeFile(file);
  return createPage({ title: opened.title, blocks: opened.blocks, arrows: [], sheet: null });
}

/* ---------------- spreadsheets ---------------- */

const stateOf = (b: TableBlock): GridState => ({ rows: b.rows, fmt: b.calc?.fmt ?? {}, colW: b.calc?.colW ?? {} });

/** The sheet of a page as the model sees it, or null. */
export function gridOf(page: Pick<Page, 'blocks'> | undefined): GridState | null {
  const b = page ? sheetBlock(page.blocks) : undefined;
  return b ? stateOf(b) : null;
}

/**
 * Change the cells with a pure function of the grid (insert, sort, paste, format…). `key` joins consecutive edits of one kind (typing in
 * a cell) into one undo step; leave it out for a step of its own.
 */
export function editSheet(pageId: string, change: (s: GridState) => GridState, key?: string) {
  updateBlock<TableBlock>(
    pageId,
    sheetBlock(useNotes.getState().pages[pageId]?.blocks ?? [])?.id ?? '',
    (b) => {
      const next = change(stateOf(b as TableBlock));
      b.rows = next.rows;
      const calc: CalcMeta = { page: true, ...(b.calc?.freeze ? { freeze: b.calc.freeze } : {}) };
      if (Object.keys(next.fmt).length) calc.fmt = next.fmt;
      if (Object.keys(next.colW).length) calc.colW = next.colW;
      b.calc = calc;
    },
    key ? { history: { key } } : undefined,
  );
}

/** How many of the top rows stay in view (0 = none). */
export function setFreeze(pageId: string, rows: number) {
  updateBlock<TableBlock>(pageId, sheetBlock(useNotes.getState().pages[pageId]?.blocks ?? [])?.id ?? '', (b) => {
    if (!b.calc) return;
    if (rows > 0) b.calc.freeze = rows;
    else delete b.calc.freeze;
  });
}

/* ---------------- documents ---------------- */

/** Changes how a script page looks (full width, small text, font); the other choices stay. */
export function setDocLook(pageId: string, change: Partial<DocLook>) {
  const doc = docBlock(useNotes.getState().pages[pageId]?.blocks ?? []);
  if (!doc) return;
  updateBlock<NoteBlock>(pageId, doc.id, (b) => {
    b.doc = withLook(b.doc ?? { page: true }, change);
  }, { history: 'none' });
}

/** Locks or unlocks a script page (read only while locked). Kept out of undo: it is a choice about the page, not an edit of it. */
export function setDocLocked(pageId: string, locked: boolean) {
  const doc = docBlock(useNotes.getState().pages[pageId]?.blocks ?? []);
  if (!doc) return;
  updateBlock<NoteBlock>(pageId, doc.id, (b) => {
    if (!b.doc) return;
    const next = { ...b.doc };
    if (locked) next.locked = true;
    else delete next.locked;
    b.doc = next;
  }, { history: 'none' });
}
