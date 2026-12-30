/** Moving a page under another page, or back out. Both pages change, so each is saved as one undo step of its own. */
import type { NoteBlock } from '../types';
import { docBlock } from '../lib/office/app';
import { canNest, parentIdOf, withSubpageRow, withoutSubpageRow } from '../lib/office/subpages';
import { updateBlock, useNotes } from './notes';
import { toast } from './ui';

const setParent = (pageId: string, parent: string | null) => {
  const note = docBlock(useNotes.getState().pages[pageId]?.blocks ?? []);
  if (!note) return;
  updateBlock<NoteBlock>(pageId, note.id, (b) => {
    if (!b.doc) return;
    const next = { ...b.doc };
    if (parent) next.parent = parent;
    else delete next.parent;
    b.doc = next;
  });
};
const editHtml = (pageId: string, change: (html: string) => string) => {
  const note = docBlock(useNotes.getState().pages[pageId]?.blocks ?? []);
  if (note) updateBlock<NoteBlock>(pageId, note.id, (b) => { b.html = change(b.html); });
};

/** Puts `childId` inside `parentId` (a row in the parent's text, the parent named in the child). Only script pages can hold or be sub-pages. */
export function nestPage(childId: string, parentId: string): boolean {
  const pages = useNotes.getState().pages;
  if (!docBlock(pages[childId]?.blocks ?? []) || !docBlock(pages[parentId]?.blocks ?? [])) {
    toast('Only script pages can be put inside each other.');
    return false;
  }
  if (!canNest(pages, childId, parentId)) {
    toast('A page can’t be put inside itself or inside one of its own sub-pages.');
    return false;
  }
  const old = parentIdOf(pages[childId]);
  if (old === parentId) return true;
  if (old && pages[old]) editHtml(old, (h) => withoutSubpageRow(h, childId));
  editHtml(parentId, (h) => withSubpageRow(h, childId));
  setParent(childId, parentId);
  return true;
}

/** Takes a sub-page out of its parent, back to the library. */
export function unnestPage(childId: string) {
  const pages = useNotes.getState().pages;
  const parent = parentIdOf(pages[childId]);
  if (parent && pages[parent]) editHtml(parent, (h) => withoutSubpageRow(h, childId));
  setParent(childId, null);
}
