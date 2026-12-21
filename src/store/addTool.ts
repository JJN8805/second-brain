import { create } from 'zustand';
import type { Draft } from 'immer';
import type { AddKind, Block, ChecklistBlock, FrameBlock, NoteBlock, NoteColor, TableBlock } from '../types';
import type { GroupColor } from '../types';
import { newId } from '../lib/util';
import { mutatePage, updateBlock, useNotes } from './notes';
import { closeDraw } from './draw';

/**
 * The options box of the tool you add things with (Note, List, Table, Frame), like the one a drawing tool has. Picking the tool still adds
 * the box in one click; the box beside the rail then changes THAT box (while it is on the page) and sets what the next one starts as.
 * `select` is the pointer's own box (helpers for picking boxes). Nothing here is stored with the page: what is chosen is remembered
 * for this window only, and every change to a box goes through `updateBlock` / `mutatePage`, so undo and sync are as usual.
 */
export type AddToolId = 'text' | 'sticky' | 'checklist' | 'table' | 'frame' | 'select';
type RailAdd = Exclude<AddToolId, 'select'>;

interface AddState {
  tool: AddToolId | null;
  /** The box the tool added last: the options change it while it is still on the page. */
  last: { pageId: string; id: string } | null;
  /** The colour of the next text box and of the next note (sticky): each tool has its own. */
  text: { tint: NoteColor | null };
  sticky: { tint: NoteColor | null };
  list: { items: number };
  table: { rows: number; cols: number };
  frame: { color: GroupColor | NoteColor; title: string };
}

export const useAddTool = create<AddState>(() => ({
  tool: null,
  last: null,
  text: { tint: null },
  sticky: { tint: null },
  list: { items: 1 },
  table: { rows: 3, cols: 3 },
  frame: { color: 'slate', title: 'Frame' },
}));

export const closeAddTool = () => useAddTool.setState({ tool: null, last: null });

/** Open the box of a tool without adding anything (Select). */
export function openAddTool(tool: AddToolId) {
  closeDraw();
  useAddTool.setState({ tool, last: null });
}

/** Say what kind of box to add, and with what, for the tool's rail button. */
export function addKindFor(tool: RailAdd): AddKind {
  return tool;
}

/** The fields of the next box of this tool. */
export function extraFor(tool: RailAdd): Record<string, unknown> {
  const s = useAddTool.getState();
  if (tool === 'text' || tool === 'sticky') return s[tool].tint ? { tint: s[tool].tint } : {};
  if (tool === 'checklist') return { items: Array.from({ length: s.list.items }, () => ({ id: newId(), text: '', done: false })), h: 24 + 28 * s.list.items };
  if (tool === 'table') return { rows: gridOf(s.table.rows, s.table.cols), h: 24 * s.table.rows };
  return { title: s.frame.title, color: s.frame.color };
}

/** A box was just added by the rail: open that tool's box and remember which box it is. */
export function chooseAdd(tool: RailAdd, pageId: string, id: string) {
  closeDraw();
  useAddTool.setState({ tool, last: { pageId, id } });
}

const gridOf = (rows: number, cols: number): string[][] =>
  Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (r === 0 ? `Column ${c + 1}` : '')));

/** The box the tool added last, if it is still on the page. */
function lastBlock<T extends Block>(type: T['type']): { pageId: string; block: T } | null {
  const { last } = useAddTool.getState();
  const block = last ? useNotes.getState().pages[last.pageId]?.blocks.find((b) => b.id === last.id) : undefined;
  return last && block && block.type === type ? { pageId: last.pageId, block: block as T } : null;
}

/** The colour of a text box or a note: changes the one just added and sets the next. */
export function changeTint(tool: 'text' | 'sticky', tint: NoteColor | null) {
  useAddTool.setState({ [tool]: { tint } } as Partial<AddState>);
  const l = lastBlock<NoteBlock>('note');
  if (!l) return;
  updateBlock<NoteBlock>(l.pageId, l.block.id, (b) => void (tint ? (b.tint = tint) : delete b.tint));
}

/** More or fewer items: only empty ones at the end are ever taken away, so nothing typed is lost. */
export function changeListItems(count: number) {
  const items = Math.min(12, Math.max(1, Math.round(count)));
  useAddTool.setState({ list: { items } });
  const l = lastBlock<ChecklistBlock>('checklist');
  if (!l) return;
  updateBlock<ChecklistBlock>(l.pageId, l.block.id, (b) => {
    while (b.items.length < items) b.items.push({ id: newId(), text: '', done: false });
    while (b.items.length > items && !b.items[b.items.length - 1].text.trim()) b.items.pop();
  });
}

/** More or fewer rows and columns: only empty trailing ones are taken away, so nothing typed is lost. */
export function changeTable(change: { rows?: number; cols?: number }) {
  const t = useAddTool.getState().table;
  const rows = Math.min(30, Math.max(1, Math.round(change.rows ?? t.rows)));
  const cols = Math.min(12, Math.max(1, Math.round(change.cols ?? t.cols)));
  useAddTool.setState({ table: { rows, cols } });
  const l = lastBlock<TableBlock>('table');
  if (!l) return;
  const empty = (cells: string[]) => cells.every((c) => !c.trim());
  mutatePage(l.pageId, (p) => {
    const b = p.blocks.find((x) => x.id === l.block.id) as Draft<TableBlock> | undefined;
    if (!b) return;
    while (b.rows.length < rows) b.rows.push(Array.from({ length: b.rows[0]?.length ?? cols }, () => ''));
    while (b.rows.length > rows && empty(b.rows[b.rows.length - 1])) b.rows.pop();
    const width = () => b.rows.reduce((m, r) => Math.max(m, r.length), 0);
    while (width() < cols) for (const r of b.rows) if (r.length < cols) r.push(r === b.rows[0] ? `Column ${r.length + 1}` : '');
    while (width() > cols && b.rows.every((r) => r.length <= cols || !(r[r.length - 1] ?? '').trim() || /^Column \d+$/.test(r[r.length - 1]))) for (const r of b.rows) if (r.length > cols) r.pop();
  });
}

export function changeFrame(change: { color?: GroupColor | NoteColor; title?: string }) {
  const frame = { ...useAddTool.getState().frame, ...change };
  useAddTool.setState({ frame });
  const l = lastBlock<FrameBlock>('frame');
  if (!l) return;
  updateBlock<FrameBlock>(l.pageId, l.block.id, (b) => {
    if (change.color) b.color = change.color;
    if (change.title !== undefined) b.title = change.title;
  }, change.title !== undefined ? { history: { key: 'frame-title' } } : undefined);
}
