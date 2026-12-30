import { describe, expect, it } from 'vitest';
import { actionMatches, closeWord, forgivingSearch, quickSearch, typos } from '../src/lib/quickSearch';
import type { Block, Page } from '../src/types';

const note = (html: string): Block => ({ id: 'n', type: 'note', style: 'text', x: 0, y: 0, w: 200, h: 40, z: 1, html }) as Block;
const list = (texts: string[]): Block => ({ id: 'c', type: 'checklist', x: 0, y: 0, w: 200, h: 40, z: 1, items: texts.map((t, i) => ({ id: 'i' + i, text: t, done: false })) }) as Block;
const page = (id: string, title: string, blocks: Block[] = [], extra: Partial<Page> = {}): Page => ({ id, title, groupId: null, blocks, arrows: [], created: 1, updated: 1, rev: 1, sheet: null, ...extra });

const pages = [
  page('holiday', 'Holiday plans', [note('<p>Book the flights to Lisbon before Friday</p>')], { updated: 5 }),
  page('work', 'Work notes', [list(['Email the accountant', 'Renew passport'])], { updated: 9 }),
  page('lisbon', 'Lisbon food', [note('<p>Pastel de nata</p>')], { updated: 2 }),
  page('empty', ''),
];
const ids = (q: string) => quickSearch(pages, q).map((h) => h.page.id);

describe('finding a page', () => {
  it('finds words that are inside the page, and shows where', () => {
    const hit = quickSearch(pages, 'flights')[0];
    expect(hit.page.id).toBe('holiday');
    expect(hit.snippet).toContain('flights to Lisbon');
    expect(ids('passport')).toEqual(['work']); // inside a checklist too
  });
  it('starts the preview just before the word found, on a whole word, so a narrow screen still shows it', () => {
    const long = page('long', 'Languages', [note('<p>Can use dead languages for naming of concepts, special attacks, etc. Latin is one</p>')]);
    const s = quickSearch([long], 'latin')[0].snippet!;
    expect(s.indexOf('Latin')).toBeLessThanOrEqual(16);
    expect(s).toMatch(/^…[A-Za-z]/);
    expect(s).toBe('…attacks, etc. Latin is one');
  });
  it('puts a title match above a word in the text', () => {
    expect(ids('lisbon')).toEqual(['lisbon', 'holiday']);
    expect(quickSearch(pages, 'lisbon')[0].snippet).toBeNull();
  });
  it('forgives a typo, in the title or in the text', () => {
    expect(ids('holliday')).toEqual(['holiday']);
    expect(ids('lisbno')).toContain('lisbon');
    expect(ids('accountnat')).toEqual(['work']);
    expect(ids('fligts')).toEqual(['holiday']);
  });
  it('needs every word, in any order, and does not invent matches', () => {
    expect(ids('friday flights')).toEqual(['holiday']);
    expect(ids('friday passport')).toEqual([]);
    expect(ids('zebra')).toEqual([]);
  });
  it('still matches initials of a title', () => {
    expect(ids('#trav')).toEqual([]); // tags are gone: a # word is just a word
    expect(ids('hp')[0]).toBe('holiday');
  });
  it('finds an untitled page by that name, and returns nothing for an empty box', () => {
    expect(ids('untitled')).toEqual(['empty']);
    expect(quickSearch(pages, '   ')).toEqual([]);
  });
});

describe('typo tolerance', () => {
  it('counts wrong, missing, extra and swapped letters as one slip each', () => {
    expect(typos('plan', 'plan', 2)).toBe(0);
    for (const [a, b] of [['plsn', 'plan'], ['pla', 'plan'], ['plann', 'plan'], ['paln', 'plan']]) expect(typos(a, b, 2)).toBe(1);
    expect(typos('abc', 'xyz', 1)).toBeGreaterThan(1);
  });
  it('leaves short words alone', () => {
    expect(closeWord('cat', ['car'])).toBeNull();
    expect(closeWord('fligh', ['flights'])).toBe('flights'); // still being typed
  });
});

describe('finding an action by name', () => {
  it('matches the start of its words', () => {
    expect(actionMatches('New page', 'new pa')).toBe(true);
    expect(actionMatches('Open settings', 'sett')).toBe(true);
    expect(actionMatches('Open settings', 'ettings')).toBe(false);
    expect(actionMatches('New page', 'n')).toBe(false); // one letter matches everything
  });
});

describe('the search box of the library', () => {
  const found = (q: string) => forgivingSearch([...pages], q).map((p) => p.id);
  it('gives the exact matches when there are any', () => {
    expect(found('lisbon')).toEqual(['holiday', 'lisbon']); // in the order the pages came
  });
  it('falls back to the nearest ones for a typo', () => {
    expect(found('holliday')).toEqual(['holiday']);
    expect(found('fligts')).toEqual(['holiday']);
  });
  it('keeps filters strict: a # word or a quoted phrase that matches nothing stays empty', () => {
    expect(found('#nothing')).toEqual([]);
    expect(found('"flights Lisbon"')).toEqual([]);
  });
});

import { filterPages, hasQuickFilter, splitFilters } from '../src/lib/quickSearch';

describe('filters typed in the search box', () => {
  const now = Date.UTC(2026, 4, 10);
  it('pulls out is: and edited: and leaves the rest alone', () => {
    const r = splitFilters('is:database edited:week sprint plan', now);
    expect(r.text).toBe('sprint plan');
    expect(r.filter.kinds).toEqual(['database']);
    expect(r.filter.since).toBe(now - 7 * 86400000);
    expect(splitFilters('is:banana edited:never hello').text).toBe('is:banana edited:never hello');
    expect(hasQuickFilter(splitFilters('hello').filter)).toBe(false);
  });
  it('filters pages by what they are and when they were edited', () => {
    const pages = [{ id: 'a', updated: now }, { id: 'b', updated: now - 40 * 86400000 }] as never[];
    const kind = (p: { id: string }) => (p.id === 'a' ? 'script' : 'page') as 'script' | 'page';
    expect(filterPages(pages, splitFilters('is:script', now).filter, kind).map((p: { id: string }) => p.id)).toEqual(['a']);
    expect(filterPages(pages, splitFilters('edited:month', now).filter, kind).map((p: { id: string }) => p.id)).toEqual(['a']);
    expect(filterPages(pages, splitFilters('', now).filter, kind)).toHaveLength(2);
  });
});
