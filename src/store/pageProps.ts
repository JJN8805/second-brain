/** Properties on an ordinary script page (name and value), kept in the page's `DocMeta.props`. */
import type { NoteBlock, PropValue } from '../types';
import { cleanPageProps, cleanPropName, MAX_PAGE_PROPS } from '../lib/office/docLook';
import { docBlock } from '../lib/office/app';
import { updateBlock, useNotes } from './notes';

export const propsOf = (pageId: string): Record<string, PropValue> => docBlock(useNotes.getState().pages[pageId]?.blocks ?? [])?.doc?.props ?? {};

/** What was typed, as a value: a number when it is one, else the text. Empty = no value. */
export function parsePropText(text: string): PropValue | undefined {
  const t = text.trim();
  if (!t) return undefined;
  return /^-?\d{1,15}(\.\d{1,10})?$/.test(t) ? Number(t) : t;
}

/** Sets a property (undefined removes it). `rename` moves a value to a new name. Returns false when it was refused (bad name, too many). */
export function setPageProp(pageId: string, name: string, value: PropValue | undefined, rename?: string): boolean {
  const note = docBlock(useNotes.getState().pages[pageId]?.blocks ?? []);
  const key = cleanPropName(name);
  const to = rename === undefined ? key : cleanPropName(rename);
  if (!note?.doc || !key || !to) return false;
  const cur = note.doc.props ?? {};
  const next: Record<string, PropValue> = { ...cur };
  const existing = Object.keys(next).find((k) => k.toLowerCase() === key.toLowerCase());
  if (existing) delete next[existing];
  if (value !== undefined) {
    if (!existing && Object.keys(next).length >= MAX_PAGE_PROPS) return false;
    if (to.toLowerCase() !== key.toLowerCase() && Object.keys(next).some((k) => k.toLowerCase() === to.toLowerCase())) return false;
    next[to] = value;
  }
  const clean = cleanPageProps(next);
  updateBlock<NoteBlock>(pageId, note.id, (b) => {
    if (!b.doc) return;
    const d = { ...b.doc };
    if (Object.keys(clean).length) d.props = clean;
    else delete d.props;
    b.doc = d;
  }, { history: { key: `prop:${pageId}:${key.toLowerCase()}` } });
  return true;
}
