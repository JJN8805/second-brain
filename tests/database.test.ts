import { describe, expect, it } from 'vitest';
import type { DatabaseDef, Page } from '../src/types';
import { blankDatabase, boardColumns, cleanDatabase, cleanRow, cleanValue, defaultsFor, formulaValue, monthGrid, passes, rollupValue, rowsOf, runAutomations, showValue, undated, viewRows, withoutProp, type Row } from '../src/lib/office/database';
import { cleanDocMeta } from '../src/lib/office/docLook';
import { pageApp } from '../src/lib/office/app';

const note = (id: string, doc: object) => ({ id, type: 'note', style: 'text', x: 0, y: 0, w: 1, h: 1, z: 0, html: '', doc }) as never;
const page = (id: string, title: string, doc: object, created = 1): Page => ({ id, title, created, updated: created, blocks: [note('b' + id, doc)], arrows: [] }) as never;
const row = (id: string, v: Row['v'], title = id): Row => ({ id, title, v, created: 1, updated: 1 });

describe('repairing a stored database', () => {
  it('drops what is wrong and always keeps a view', () => {
    const d = cleanDatabase({ props: [{ id: 'a b', type: 'text' }, { id: 'p1', type: 'nonsense' }, { id: 'p2', type: 'select', options: [{ id: 'o1', name: 'x', color: 'red' }] }], views: [{ id: 'v', kind: 'bad' }] })!;
    expect(d.props.map((p) => p.id)).toEqual(['p2']);
    expect(d.props[0].options![0].color).toMatch(/^#/);
    expect(d.views).toHaveLength(1);
    expect(cleanDatabase('x')).toBeNull();
  });
  it('keeps only values of the right kind', () => {
    const [, , sel] = [0, 0, { id: 'p', name: 's', type: 'select' as const, options: [{ id: 'o1', name: 'A', color: '#ffffff' }] }];
    expect(cleanValue(sel, 'o1')).toBe('o1');
    expect(cleanValue(sel, 'zz')).toBeUndefined();
    expect(cleanValue({ id: 'n', name: 'n', type: 'number' }, 'x')).toBeUndefined();
    expect(cleanValue({ id: 'n', name: 'n', type: 'number' }, 5)).toBe(5);
    expect(cleanValue({ id: 'd', name: 'd', type: 'date' }, '2026-02-30x')).toBeUndefined();
    expect(cleanValue({ id: 'f', name: 'f', type: 'formula' }, 3)).toBeUndefined();
  });
  it('is read through the page marker, with hostile ids refused', () => {
    expect(cleanRow({ db: '<script>', v: {} }, null)).toBeNull();
    const m = cleanDocMeta({ page: true, db: blankDatabase(), row: { db: 'd1', v: { p1: 'o1' } } })!;
    expect(m.db!.views).toHaveLength(3);
    expect(m.row!.db).toBe('d1');
    expect(pageApp(page('x', 't', m))).toBe('database');
    expect(pageApp(page('y', 't', { page: true }))).toBe('doc');
  });
});

describe('rows, filters, sorts, boards and the calendar', () => {
  const db = blankDatabase();
  const pages: Record<string, Page> = {
    d: page('d', 'Tasks', { page: true, db }),
    r1: page('r1', 'Write', { page: true, row: { db: 'd', v: { p1: 'o1', p2: '2026-03-02' } } }, 1),
    r2: page('r2', 'Ship', { page: true, row: { db: 'd', v: { p1: 'o3', p2: '2026-03-15' } } }, 2),
    r3: page('r3', 'Plan', { page: true, row: { db: 'd', v: { p1: 'bogus' } } }, 3),
    other: page('other', 'Elsewhere', { page: true, row: { db: 'zz', v: {} } }),
  };
  const rows = rowsOf(pages, 'd');
  it('lists the rows of a database in order, dropping bad values', () => {
    expect(rows.map((r) => r.id)).toEqual(['r1', 'r2', 'r3']);
    expect(rows[2].v.p1).toBeUndefined();
  });
  it('filters, then sorts with empty values last', () => {
    const v = { ...db.views[0], filters: [{ prop: 'p1', op: 'isnot' as const, value: 'o3' }], sorts: [{ prop: 'p2', desc: true as const }] };
    expect(viewRows(db, rows, v).map((r) => r.id)).toEqual(['r1', 'r3']);
    expect(viewRows(db, rows, { ...v, filters: [], sorts: [{ prop: 'title' }] }).map((r) => r.title)).toEqual(['Plan', 'Ship', 'Write']);
    expect(passes(db, rows[0], { prop: 'title', op: 'contains', value: 'wri' })).toBe(true);
    expect(passes(db, rows[2], { prop: 'p2', op: 'empty' })).toBe(true);
    expect(passes(db, rows[0], { prop: 'p2', op: 'before', value: '2026-03-10' })).toBe(true);
  });
  it('makes board columns, with a last one for no value', () => {
    const cols = boardColumns(db, rows, 'p1');
    expect(cols.map((c) => c.rows.length)).toEqual([1, 0, 1, 1]);
    expect(cols[3].name).toBe('No status');
    expect(boardColumns(db, rows, undefined)).toHaveLength(1);
  });
  it('lays a month out Monday first with rows on their days', () => {
    const weeks = monthGrid(db, rows, 'p2', 2026, 2);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0][0].key).toBe('2026-02-23');
    expect(weeks.flat().find((c) => c.key === '2026-03-15')!.rows.map((r) => r.id)).toEqual(['r2']);
    expect(undated(db, rows, 'p2').map((r) => r.id)).toEqual(['r3']);
  });
  it('starts a new row from what the view asks for', () => {
    expect(defaultsFor(db, { ...db.views[1] }, 'o2')).toEqual({ p1: 'o2' });
    expect(defaultsFor(db, { ...db.views[0], filters: [{ prop: 'p1', op: 'is', value: 'o3' }] })).toEqual({ p1: 'o3' });
  });
  it('removing a property removes what pointed at it', () => {
    const out = withoutProp(db, 'p1');
    expect(out.views[1].group).toBeUndefined();
    expect(out.props.map((p) => p.id)).toEqual(['p2']);
  });
});

describe('formulas, relations and rollups', () => {
  const tasks: DatabaseDef = { props: [{ id: 'p1', name: 'Price', type: 'number' }, { id: 'p2', name: 'Qty', type: 'number' }, { id: 'p3', name: 'Total', type: 'formula', formula: '=[Price]*[Qty]' }, { id: 'p4', name: 'Bad', type: 'formula', formula: '=[Nope]+1' }], views: [] };
  it('works a formula out from the row’s own properties', () => {
    const r = row('a', { p1: 4, p2: 3 });
    expect(formulaValue(tasks, r, tasks.props[2])).toBe(12);
    expect(formulaValue(tasks, r, tasks.props[3])).toEqual({ err: '#REF!' });
    expect(showValue(tasks.props[2], formulaValue(tasks, r, tasks.props[2]))).toBe('12');
  });
  it('sums a related database’s numbers', () => {
    const proj: DatabaseDef = { props: [{ id: 'p1', name: 'Tasks', type: 'relation', target: 'T' }, { id: 'p2', name: 'Hours', type: 'rollup', rel: 'p1', of: 'p1', fn: 'sum' }], views: [] };
    const taskDb: DatabaseDef = { props: [{ id: 'p1', name: 'Hours', type: 'number' }, { id: 'p2', name: 'Done', type: 'checkbox' }], views: [] };
    const pages: Record<string, Page> = {
      T: page('T', 'Tasks', { page: true, db: taskDb }),
      t1: page('t1', 'a', { page: true, row: { db: 'T', v: { p1: 2, p2: true } } }, 1),
      t2: page('t2', 'b', { page: true, row: { db: 'T', v: { p1: 5 } } }, 2),
    };
    const p = row('x', { p1: ['t1', 't2'] });
    expect(rollupValue(proj, p, proj.props[1], { pages })).toBe(7);
    expect(rollupValue(proj, p, { ...proj.props[1], fn: 'count' }, { pages })).toBe(2);
    expect(rollupValue(proj, p, { ...proj.props[1], of: 'p2', fn: 'checked' }, { pages })).toBe(50);
    expect(rollupValue(proj, p, proj.props[1])).toBeNull();
  });
});

describe('automations', () => {
  it('set a date when the status becomes Done', () => {
    const db: DatabaseDef = { ...blankDatabase(), auto: [{ id: 'a1', when: 'p1', becomes: 'o3', then: 'p2', set: 'today' }] };
    expect(runAutomations(db, 'p1', 'o3', '2026-05-05')).toEqual({ p2: '2026-05-05' });
    expect(runAutomations(db, 'p1', 'o1', '2026-05-05')).toEqual({});
  });
});
