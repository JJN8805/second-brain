import { describe, expect, it } from 'vitest';
import { filterPages, groupPathOf, hasQuickFilter, quickSearch, splitFilters } from '../src/lib/quickSearch';
import { MAX_SAVED, parseSaved, withSaved, withoutSaved } from '../src/lib/savedSearch';
import type { Block, Group, Page } from '../src/types';

const note = (html: string): Block => ({ id: 'n', type: 'note', style: 'text', x: 0, y: 0, w: 200, h: 40, z: 1, html }) as Block;
const page = (id: string, title: string, html = '', extra: Partial<Page> = {}): Page => ({ id, title, groupId: null, blocks: html ? [note(html)] : [], arrows: [], created: 1, updated: 1, rev: 1, sheet: null, ...extra });
const group = (id: string, name: string, parentId: string | null = null): Group => ({ id, name, parentId }) as Group;

const pages = [
  page('a', 'Trip', '<p>flights to Lisbon</p>', { groupId: 'g2' }),
  page('b', 'Budget', '<p>flights cost 120</p>'),
  page('c', 'Recipes', '<p>pasta</p>', { groupId: 'g1' }),
];
const groups = [group('g1', 'Home'), group('g2', 'Travel', 'g1')];
const run = (q: string) => {
  const { text, filter } = splitFilters(q);
  const pool = filterPages(pages, filter, () => 'page', (p) => groupPathOf(p, groups));
  return { text, ids: (text ? quickSearch(pool, text) : pool.map((p) => ({ page: p }))).map((h) => h.page.id) };
};

describe('search operators', () => {
  it('excludes a word with a minus', () => {
    const r = splitFilters('flights -lisbon');
    expect(r.text).toBe('flights');
    expect(r.filter.exclude).toEqual(['lisbon']);
    expect(run('flights -lisbon').ids).toEqual(['b']);
  });
  it('requires a quoted phrase as written', () => {
    expect(run('"to lisbon"').ids).toEqual(['a']);
    expect(run('"lisbon to"').ids).toEqual([]);
  });
  it('filters by group path, including parents', () => {
    expect(groupPathOf(pages[0], groups)).toBe('home / travel');
    expect(run('path:travel').ids).toEqual(['a']);
    expect(run('path:home').ids.sort()).toEqual(['a', 'c']);
    expect(run('in:home').ids.sort()).toEqual(['a', 'c']);
  });
  it('matches a regular expression, and ignores an invalid one', () => {
    expect(run('/cost \\d+/').ids).toEqual(['b']);
    expect(run('/PASTA/i').ids).toEqual(['c']);
    expect(splitFilters('/(/').filter.regex).toBeNull();
  });
  it('refuses an over-long pattern', () => {
    expect(splitFilters('/' + 'a'.repeat(250) + '/').filter.regex).toBeNull();
  });
  it('reports whether any operator is present', () => {
    expect(hasQuickFilter(splitFilters('hello').filter)).toBe(false);
    expect(hasQuickFilter(splitFilters('-xy').filter)).toBe(true);
  });
});

describe('saved searches', () => {
  it('repairs stored data', () => {
    expect(parseSaved('nonsense')).toEqual([]);
    expect(parseSaved(JSON.stringify([{ id: 'x', name: 'N', q: 'a' }, { bad: 1 }]))).toEqual([{ id: 'x', name: 'N', q: 'a' }]);
  });
  it('replaces by name, removes by id and is capped', () => {
    let l = withSaved([], 'Trips', 'path:travel', '1');
    l = withSaved(l, 'Trips', 'path:home', '2');
    expect(l).toHaveLength(1);
    expect(l[0].q).toBe('path:home');
    expect(withoutSaved(l, l[0].id)).toEqual([]);
    let many: ReturnType<typeof withSaved> = [];
    for (let i = 0; i < MAX_SAVED + 5; i++) many = withSaved(many, 'n' + i, 'q', 'id' + i);
    expect(many.length).toBeLessThanOrEqual(MAX_SAVED);
  });
});

import { cleanQuery, runQuery } from '../src/lib/queryRun';

describe('the live search block', () => {
  const kind = () => 'page' as const;
  it('lists the pages that match, without the page that shows it', () => {
    const r = runQuery(pages, groups, 'flights', kind, 'a');
    expect(r.map((p) => p.id)).toEqual(['b']);
  });
  it('lists newest first when only operators are used, and nothing for an empty search', () => {
    const p2 = [page('x', 'X', '', { updated: 1 }), page('y', 'Y', '', { updated: 9 })];
    expect(runQuery(p2, [], '-zz', kind).map((p) => p.id)).toEqual(['y', 'x']);
    expect(runQuery(p2, [], '  ', kind)).toEqual([]);
  });
  it('cleans a stored query', () => {
    expect(cleanQuery('a\u0000b')).toBe('a b');
    expect(cleanQuery(5)).toBe('');
    expect(cleanQuery('x'.repeat(500))).toHaveLength(200);
  });
});

import { cleanColorGroups, cleanGraphPrefs } from '../src/lib/graphPrefs';
import { matchingIds } from '../src/lib/queryRun';

describe('graph colour groups', () => {
  it('finds every page a search matches, with no cap', () => {
    const many = Array.from({ length: 80 }, (_, i) => page('m' + i, 'Note ' + i, '<p>needle</p>'));
    expect(matchingIds(many, [], 'needle', () => 'page').size).toBe(80);
    expect(matchingIds(pages, groups, 'path:travel', () => 'page')).toEqual(new Set(['a']));
    expect(matchingIds(pages, groups, '', () => 'page').size).toBe(0);
  });
  it('repairs stored colour groups', () => {
    expect(cleanColorGroups('x')).toEqual([]);
    const r = cleanColorGroups([{ q: 'a\u0000b', color: 'nope' }, 5, { q: 'x'.repeat(300), color: 'moss' }]);
    expect(r[0].q).toBe('a b');
    expect(['teal', 'ochre', 'plum', 'moss', 'brick', 'ultra', 'slate']).toContain(r[0].color);
    expect(r[1].q).toBe('');
    expect(r[2]).toEqual({ q: 'x'.repeat(200), color: 'moss' });
    expect(cleanColorGroups(Array.from({ length: 20 }, () => ({ q: 'a', color: 'teal' })))).toHaveLength(8);
    expect(cleanGraphPrefs({ colorGroups: [{ q: 'a', color: 'plum' }] }).colorGroups).toEqual([{ q: 'a', color: 'plum' }]);
  });
});
