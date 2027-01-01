import type { Block, NoteBlock, Page } from '../types';
import { docBlock } from '../lib/office/app';
import { newId } from '../lib/util';
import { createPage, useNotes } from './notes';

/** A new, empty script page that belongs inside `parentId` (the caller puts its row in the parent's text). */
export function createSubPage(parentId: string, title = ''): Page {
  const note = { id: 'w' + newId().slice(0, 6), type: 'note', style: 'text', x: 0, y: 0, w: 900, h: 600, z: 1, html: '<p></p>', doc: { page: true, parent: parentId } } as unknown as Block;
  const parent = useNotes.getState().pages[parentId];
  return createPage({ title, blocks: [note], arrows: [], sheet: null, groupId: parent?.groupId ?? null });
}

/** The text box of a page, for callers that only have an id. */
export const textBoxOf = (pageId: string): NoteBlock | undefined => docBlock(useNotes.getState().pages[pageId]?.blocks ?? []);
