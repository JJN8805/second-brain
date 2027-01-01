/** Making and changing databases and their rows. Every change goes through `updateBlock`, so undo, saving and sync work as for any page. */
import type { Block, DatabaseDef, NoteBlock, Page, PropDef, PropValue, ViewDef } from '../types';
import { docBlock } from '../lib/office/app';
import { blankDatabase, cleanDatabase, cleanValue, databaseOf, newKey, rowOf, runAutomations, withoutProp } from '../lib/office/database';
import { newId } from '../lib/util';
import { createPage, mutatePage, updateBlock, useNotes } from './notes';

const pageOf = (id: string): Page | undefined => useNotes.getState().pages[id];
const noteOf = (id: string): NoteBlock | undefined => docBlock(pageOf(id)?.blocks ?? []);
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const docNote = (doc: NoteBlock['doc'], html = '<p></p>'): Block => ({ id: 'w' + newId().slice(0, 6), type: 'note', style: 'text', x: 0, y: 0, w: 900, h: 600, z: 1, html, doc }) as Block;

/** A new database: a page with the three starter views (table, board, calendar) and no rows yet. */
export function createDatabase(title = 'Untitled database', def: DatabaseDef = blankDatabase()): Page {
  return createPage({ title, blocks: [docNote({ page: true, db: def })], arrows: [], sheet: null });
}

/** Changes a database's definition with a pure function of it; the result is repaired before it is stored. `key` joins consecutive edits into one undo step. */
export function updateDb(dbId: string, change: (d: DatabaseDef) => DatabaseDef, key?: string) {
  const note = noteOf(dbId);
  const cur = note?.doc?.db;
  if (!note || !cur) return;
  updateBlock<NoteBlock>(dbId, note.id, (b) => {
    const next = cleanDatabase(change(JSON.parse(JSON.stringify(cur)) as DatabaseDef));
    if (next && b.doc) b.doc = { ...b.doc, db: next };
  }, key ? { history: { key } } : undefined);
}

let lastCreated = 0;

/** A new row (a page in the database). `values` are repaired against the properties. */
export function addRow(dbId: string, values: Record<string, PropValue> = {}, title = '', html = '<p></p>'): Page | null {
  const db = databaseOf(pageOf(dbId));
  if (!db) return null;
  const v: Record<string, PropValue> = {};
  for (const p of db.props) {
    const c = cleanValue(p, values[p.id]);
    if (c !== undefined) v[p.id] = c;
  }
  // rows are listed oldest first, so two made in the same millisecond must still keep the order they were made in
  const now = Math.max(Date.now(), lastCreated + 1);
  lastCreated = now;
  return createPage({ title, blocks: [docNote({ page: true, row: { db: dbId, v } }, html)], arrows: [], sheet: null, groupId: null, created: now, updated: now });
}

export function setRowTitle(rowId: string, title: string) {
  mutatePage(rowId, (p) => {
    p.title = title;
  }, { history: { key: 'title:' + rowId } });
}

/** Sets one property of a row, then applies the database's automations for that change, all as one undo step. */
export function setCell(rowId: string, propId: string, value: PropValue | undefined, key?: string) {
  const note = noteOf(rowId);
  const meta = rowOf(pageOf(rowId));
  const db = meta ? databaseOf(pageOf(meta.db)) : null;
  const prop = db?.props.find((p) => p.id === propId);
  if (!note || !meta || !db || !prop || prop.type === 'formula' || prop.type === 'rollup') return;
  const clean = value === undefined ? undefined : cleanValue(prop, value);
  updateBlock<NoteBlock>(rowId, note.id, (b) => {
    const r = b.doc?.row;
    if (!r || !b.doc) return;
    const v = { ...r.v };
    if (clean === undefined) delete v[propId];
    else v[propId] = clean;
    if (clean !== undefined && v[propId] !== meta.v[propId]) Object.assign(v, runAutomations(db, propId, clean, today()));
    b.doc = { ...b.doc, row: { db: r.db, v } };
  }, key ? { history: { key } } : undefined);
}

/* ---------------- properties and views ---------------- */

export function addProp(dbId: string, prop: PropDef) {
  updateDb(dbId, (d) => ({ ...d, props: [...d.props, prop] }));
}
export function patchProp(dbId: string, propId: string, patch: Partial<PropDef>, key?: string) {
  updateDb(dbId, (d) => ({ ...d, props: d.props.map((p) => (p.id === propId ? { ...p, ...patch } : p)) }), key);
}
/** Replaces a property whole (changing its kind), keeping its place and id. */
export function replaceProp(dbId: string, prop: PropDef) {
  updateDb(dbId, (d) => ({ ...d, props: d.props.map((p) => (p.id === prop.id ? prop : p)) }));
}
export function removeProp(dbId: string, propId: string) {
  updateDb(dbId, (d) => withoutProp(d, propId));
}
export function addView(dbId: string, view: Omit<ViewDef, 'id'>): string {
  const id = newKey('v', databaseOf(pageOf(dbId))?.views.map((v) => v.id) ?? []);
  updateDb(dbId, (d) => ({ ...d, views: [...d.views, { ...view, id }] }));
  return id;
}
export function patchView(dbId: string, viewId: string, patch: Partial<ViewDef>, key?: string) {
  updateDb(dbId, (d) => ({ ...d, views: d.views.map((v) => (v.id === viewId ? { ...v, ...patch } : v)) }), key);
}
export function removeView(dbId: string, viewId: string) {
  updateDb(dbId, (d) => (d.views.length > 1 ? { ...d, views: d.views.filter((v) => v.id !== viewId) } : d));
}
export function addOption(dbId: string, propId: string, name: string, color: string): string {
  const p = databaseOf(pageOf(dbId))?.props.find((x) => x.id === propId);
  const id = newKey('o', (p?.options ?? []).map((o) => o.id));
  patchProp(dbId, propId, { options: [...(p?.options ?? []), { id, name, color }] });
  return id;
}
