import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addKindFor, changeFrame, changeListItems, changeTint, changeTable, chooseAdd, closeAddTool, extraFor, useAddTool } from '../src/store/addTool';
import { addBlock, createPage, updateBlock, useNotes } from '../src/store/notes';
import type { ChecklistBlock, FrameBlock, NoteBlock, TableBlock } from '../src/types';

const first = (pageId: string) => useNotes.getState().pages[pageId].blocks[0];

describe('the options box of the add tools', () => {
  let pageId = '';
  beforeEach(() => {
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useNotes.setState({ filter: { kind: 'all' }, pages: {}, groups: [], cardFolders: [] });
    closeAddTool();
    useAddTool.setState({ text: { tint: null }, sticky: { tint: null }, list: { items: 1 }, table: { rows: 3, cols: 3 }, frame: { color: 'slate', title: 'Frame' } });
    pageId = createPage({ title: 'T' }).id;
  });

  it('Text and Note each add their own kind and colour', () => {
    changeTint('sticky', 'blue');
    expect(addKindFor('sticky')).toBe('sticky');
    expect(extraFor('sticky')).toEqual({ tint: 'blue' });
    expect(extraFor('text')).toEqual({}); // the text box keeps its own colour
    changeTint('text', null);
    expect(extraFor('text')).toEqual({});
  });

  it('the list, table and frame boxes set what the next box starts as', () => {
    changeListItems(4);
    expect((extraFor('checklist').items as unknown[]).length).toBe(4);
    changeTable({ rows: 5, cols: 2 });
    const rows = extraFor('table').rows as string[][];
    expect(rows.length).toBe(5);
    expect(rows[0].length).toBe(2);
    changeFrame({ title: 'Plan', color: 'teal' });
    expect(extraFor('frame')).toEqual({ title: 'Plan', color: 'teal' });
  });

  it('changing the box changes the box just added, and never throws away what was typed', () => {
    const id = addBlock(pageId, 'checklist', { x: 0, y: 0 }, extraFor('checklist'));
    chooseAdd('checklist', pageId, id);
    changeListItems(3);
    expect((first(pageId) as ChecklistBlock).items.length).toBe(3);
    changeListItems(1);
    expect((first(pageId) as ChecklistBlock).items.length).toBe(1);
  });

  it('a note takes a colour, and none again', () => {
    const id = addBlock(pageId, 'sticky', { x: 0, y: 0 });
    chooseAdd('sticky', pageId, id);
    changeTint('sticky', 'pink');
    expect((first(pageId) as NoteBlock).tint).toBe('pink');
    changeTint('sticky', null);
    expect((first(pageId) as NoteBlock).tint).toBeUndefined();
  });

  it('a table grows and shrinks only through empty cells', () => {
    const id = addBlock(pageId, 'table', { x: 0, y: 0 }, extraFor('table'));
    chooseAdd('table', pageId, id);
    changeTable({ rows: 6 });
    expect((first(pageId) as TableBlock).rows.length).toBe(6);
    updateBlock<TableBlock>(pageId, id, (b) => void (b.rows[5][0] = 'keep'));
    changeTable({ rows: 2 });
    expect((first(pageId) as TableBlock).rows.length).toBe(6); // the typed row stays
  });

  it('a frame takes a title and colour', () => {
    const id = addBlock(pageId, 'frame', { x: 0, y: 0 });
    chooseAdd('frame', pageId, id);
    changeFrame({ title: 'Ideas', color: 'plum' });
    const f = first(pageId) as FrameBlock;
    expect([f.title, f.color]).toEqual(['Ideas', 'plum']);
  });

  it('once the box is gone the options only set the next one', () => {
    const id = addBlock(pageId, 'text', { x: 0, y: 0 });
    chooseAdd('text', pageId, id);
    useNotes.setState((st) => ({ pages: { ...st.pages, [pageId]: { ...st.pages[pageId], blocks: [] } } }));
    expect(() => changeTint('text', 'blue')).not.toThrow();
    expect(extraFor('text')).toEqual({ tint: 'blue' });
  });
});
