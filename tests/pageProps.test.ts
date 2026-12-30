import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/store/ui', () => ({ toast: () => {}, openMenu: () => {}, useUi: { getState: () => ({}) } }));

import { cleanDocMeta, cleanPageProps, cleanPropName } from '../src/lib/office/docLook';
import { isVirtualProp, pageValue, sourceDatabase, sourceRows } from '../src/lib/office/baseRows';
import { cleanDatabase } from '../src/lib/office/database';
import { createOfficePage } from '../src/store/office';
import { parsePropText, propsOf, setPageProp } from '../src/store/pageProps';
import { useNotes } from '../src/store/notes';
import { docBlock } from '../src/lib/office/app';
import type { Page } from '../src/types';

beforeEach(() => {
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  useNotes.setState({ pages: {}, groups: [], filter: { kind: 'all' } } as never);
});

describe('page properties', () => {
  it('cleans names and values', () => {
    expect(cleanPropName('  a<b>\n c ')).toBe('a b  c'.replace('  ', ' '));
    const r = cleanPageProps({ Status: 'Draft', status: 'dup', n: 5, bad: NaN, ok: true, no: false, list: ['a', '', 5, 'b'], __proto__: 'x', '': 'x', big: 'y'.repeat(900) });
    expect(Object.keys(r).sort()).toEqual(['Status', 'big', 'list', 'n', 'ok']);
    expect(r.list).toEqual(['a', 'b']);
    expect((r.big as string).length).toBe(500);
    expect(Object.keys(cleanPageProps(Object.fromEntries(Array.from({ length: 60 }, (_, i) => ['k' + i, 'v'])))).length).toBe(30);
    expect(cleanPageProps('x')).toEqual({});
  });
  it('is kept in the marker, and nothing else is added when there is none', () => {
    expect(cleanDocMeta({ page: true, props: { a: 'b' } })?.props).toEqual({ a: 'b' });
    expect(cleanDocMeta({ page: true, props: {} })).toEqual({ page: true });
  });
  it('reads typed text as a number or text', () => {
    expect(parsePropText(' 12.5 ')).toBe(12.5);
    expect(parsePropText('12 apples')).toBe('12 apples');
    expect(parsePropText('  ')).toBeUndefined();
  });
  it('is set, renamed and removed on a page, one name once', () => {
    const p = createOfficePage('doc', 'doc-blank')!;
    expect(setPageProp(p.id, 'Status', 'Draft')).toBe(true);
    expect(setPageProp(p.id, 'status', 'Done')).toBe(true);
    expect(propsOf(p.id)).toEqual({ status: 'Done' });
    expect(setPageProp(p.id, 'status', 'Done', 'State')).toBe(true);
    expect(propsOf(p.id)).toEqual({ State: 'Done' });
    expect(setPageProp(p.id, 'State', undefined)).toBe(true);
    expect(docBlock(useNotes.getState().pages[p.id].blocks)!.doc!.props).toBeUndefined();
    expect(setPageProp(p.id, '   ', 'x')).toBe(false);
  });
});

describe('a database over pages', () => {
  const mk = (id: string, title: string, props: Record<string, unknown> | null, extra: Partial<Page> = {}): Page => {
    const p = createOfficePage('doc', 'doc-blank')!;
    useNotes.setState((s) => {
      const page = s.pages[p.id];
      delete s.pages[p.id];
      s.pages[id] = { ...page, id, title, ...extra };
      const n = docBlock(s.pages[id].blocks);
      if (n?.doc && props) n.doc.props = props as never;
    });
    return useNotes.getState().pages[id];
  };
  it('keeps the search, drops an empty one', () => {
    expect(cleanDatabase({ props: [], views: [], source: { q: ' path:x ' } })?.source).toEqual({ q: 'path:x' });
    expect(cleanDatabase({ props: [], views: [], source: { q: '   ' } })?.source).toBeUndefined();
    expect(cleanDatabase({ props: [], views: [], source: 5 })?.source).toBeUndefined();
  });
  it('lists the pages the search matches with their properties, and the built-in values', () => {
    mk('a', 'Alpha', { Status: 'Draft' });
    mk('b', 'Beta', { Status: 'Done' });
    const db = { ...sourceDatabase('alpha'), props: [...sourceDatabase('alpha').props, { id: 'p5', name: 'status', type: 'text' as const }] };
    const pages = useNotes.getState().pages;
    const rows = sourceRows(pages, [], 'dbx', db);
    expect(rows.map((r) => r.title)).toEqual(['Alpha']);
    expect(rows[0].v.p5).toBe('Draft');
    expect(typeof rows[0].v.p1).toBe('string');
    expect(isVirtualProp('Words')).toBe(true);
    expect(pageValue(pages.a, [], { id: 'x', name: 'Kind', type: 'text' })).toBe('script');
  });
  it('leaves out the database itself, templates and other databases', () => {
    mk('a', 'Alpha', null);
    const rows = sourceRows(useNotes.getState().pages, [], 'a', sourceDatabase('alpha'));
    expect(rows).toEqual([]);
  });
  it('matches a select property by option name', () => {
    mk('a', 'Alpha', { Status: 'done' });
    const db = { ...sourceDatabase('alpha'), props: [{ id: 'p9', name: 'Status', type: 'select' as const, options: [{ id: 'o1', name: 'Done', color: '#fff' }] }] };
    expect(sourceRows(useNotes.getState().pages, [], 'dbx', db)[0].v.p9).toBe('o1');
  });
});
