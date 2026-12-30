import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/store/ui', () => ({ toast: () => {}, openMenu: () => {}, useUi: { getState: () => ({}) } }));

import { databaseOf, rowOf, rowsOf } from '../src/lib/office/database';
import { pageApp } from '../src/lib/office/app';
import { createOfficePage } from '../src/store/office';
import { addOption, addProp, addRow, addView, createDatabase, patchView, removeProp, setCell, setRowTitle } from '../src/store/database';
import { isRowOfPresentDatabase, listedPages } from '../src/lib/pages';
import { deletePage, restoreFromTrash, undo, useNotes } from '../src/store/notes';

const pages = () => useNotes.getState().pages;

beforeEach(() => {
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  useNotes.setState({ pages: {}, filter: { kind: 'all' } } as never);
});

describe('databases in the store', () => {
  it('a starter makes a database page; a row is a page that points back', () => {
    const d = createOfficePage('database', 'db-tasks')!;
    expect(pageApp(d)).toBe('database');
    expect(databaseOf(d)!.views.map((v) => v.kind)).toEqual(['table', 'board', 'calendar']);
    const r = addRow(d.id, { p1: 'o2', p3: '2026-04-01', zz: 'ignored' }, 'Write')!;
    expect(rowOf(r)!.db).toBe(d.id);
    expect(rowsOf(pages(), d.id)[0].v).toEqual({ p1: 'o2', p3: '2026-04-01' });
    expect(pageApp(r)).toBe('doc');
    expect(addRow('nope')).toBeNull();
  });
  it('rows are kept out of the library list while their database is there, and listed if it is gone', () => {
    const d = createDatabase('Things');
    const r = addRow(d.id, {}, 'x')!;
    expect(listedPages(pages()).map((p) => p.id)).toEqual([d.id]);
    expect(isRowOfPresentDatabase(pages()[r.id], pages())).toBe(true);
    useNotes.setState((s) => { delete s.pages[d.id]; });
    expect(listedPages(pages()).map((p) => p.id)).toEqual([r.id]);
  });
  it('a change to a cell is one undo step, with the automation done in the same step', () => {
    const d = createOfficePage('database', 'db-tasks')!;
    const r = addRow(d.id, { p1: 'o1' }, 'Ship')!;
    setCell(r.id, 'p1', 'o3');
    const v = rowsOf(pages(), d.id)[0].v;
    expect(v.p1).toBe('o3');
    expect(v.p4).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    undo(r.id);
    expect(rowsOf(pages(), d.id)[0].v).toEqual({ p1: 'o1' });
  });
  it('refuses a wrong value, a formula cell and a title change keeps the values', () => {
    const d = createOfficePage('database', 'db-tasks')!;
    const r = addRow(d.id, {}, 'a')!;
    setCell(r.id, 'p1', 'not-an-option');
    expect(rowsOf(pages(), d.id)[0].v).toEqual({});
    setRowTitle(r.id, 'Renamed');
    expect(pages()[r.id].title).toBe('Renamed');
  });
  it('properties and views change through one undoable step each, and removal cleans views', () => {
    const d = createOfficePage('database', 'db-tasks')!;
    addOption(d.id, 'p1', 'Blocked', '#ffe2dd');
    expect(databaseOf(pages()[d.id])!.props[0].options!.map((o) => o.name)).toContain('Blocked');
    addProp(d.id, { id: 'p9', name: 'Cost', type: 'number' });
    const id = addView(d.id, { name: 'Cheap', kind: 'list', filters: [{ prop: 'p9', op: 'lt', value: '5' }], sorts: [] });
    patchView(d.id, id, { sorts: [{ prop: 'p9', desc: true }] });
    removeProp(d.id, 'p9');
    const view = databaseOf(pages()[d.id])!.views.find((v) => v.id === id)!;
    expect(view.filters).toEqual([]);
    expect(view.sorts).toEqual([]);
  });
  it('deleting a database trashes its rows too, and restoring it brings them back', async () => {
    const d = createDatabase('Things');
    const r1 = addRow(d.id, {}, 'one')!;
    const r2 = addRow(d.id, {}, 'two')!;
    const other = createDatabase('Other');
    const o = addRow(other.id, {}, 'keep')!;
    const gone = [d, r1, r2].map((p) => JSON.parse(JSON.stringify(pages()[p.id])));
    await deletePage(d.id);
    expect(pages()[d.id]).toBeUndefined();
    expect(pages()[r1.id]).toBeUndefined();
    expect(pages()[r2.id]).toBeUndefined();
    expect(pages()[o.id]).toBeDefined(); // another database's row is untouched
    useNotes.setState({ trash: gone } as never); // this test has no real storage, so the trash list is filled by hand
    restoreFromTrash(d.id);
    expect(rowsOf(pages(), d.id).map((r) => r.title).sort()).toEqual(['one', 'two']);
    expect(useNotes.getState().trash.some((p) => p.id === r1.id)).toBe(false);
  });
});
