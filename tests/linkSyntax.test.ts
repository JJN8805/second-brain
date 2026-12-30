import { describe, expect, it } from 'vitest';
import type { Page } from '../src/types';
import { findPlain, formatLink, linkFirstMention, nameIndex, parseLinkTarget, renameInText, renameLinksIn, resolveWiki, unlinkedMentions } from '../src/lib/linkSyntax';
import { backlinksOf, outgoingLinks, resolveTitle } from '../src/lib/links';
import { previewOf } from '../src/lib/linkPreview';

let n = 0;
const note = (html: string, extra: object = {}) => ({ id: 'b' + ++n, type: 'note' as const, style: 'text' as const, x: 0, y: 0, w: 300, h: 100, z: 1, html, ...extra });
const page = (id: string, title: string, html = '', aliases?: string[], created = 1): Page =>
  ({ id, title, groupId: null, blocks: [note(html, aliases ? { doc: { page: true, aliases } } : {})], arrows: [], created, updated: created, rev: 0 }) as never;
const map = (...ps: Page[]) => Object.fromEntries(ps.map((p) => [p.id, p]));

describe('reading a link', () => {
  it('splits title, heading, box and the words shown', () => {
    expect(parseLinkTarget('Plans')).toEqual({ title: 'Plans' });
    expect(parseLinkTarget('Plans#Budget')).toEqual({ title: 'Plans', heading: 'Budget' });
    expect(parseLinkTarget('Plans#^abc123')).toEqual({ title: 'Plans', block: 'abc123' });
    expect(parseLinkTarget('Plans#Budget|the budget')).toEqual({ title: 'Plans', heading: 'Budget', alias: 'the budget' });
    expect(parseLinkTarget('Plans#^../etc')).toEqual({ title: 'Plans' }); // an unsafe box id is dropped
  });
  it('writes links that cannot end early', () => {
    expect(formatLink('A [b] c', { heading: 'X#Y' })).toBe('[[A b c#XY]]');
    expect(formatLink('Plans', { block: 'k1' })).toBe('[[Plans#^k1]]');
  });
});

describe('finding the page a link means', () => {
  const a = page('a', 'Plans');
  const b = page('b', 'C# notes');
  const c = page('c', 'New York', '', ['NYC']);
  const idx = nameIndex([a, b, c]);
  it('works with places, words shown, aliases and a title that has a #', () => {
    expect(resolveWiki('plans#Budget', idx).page?.id).toBe('a');
    expect(resolveWiki('Plans|my plans', idx).page?.id).toBe('a');
    expect(resolveWiki('C# notes', idx).page?.id).toBe('b');
    expect(resolveWiki('nyc', idx).page?.id).toBe('c');
    expect(resolveWiki('Nothing', idx).page).toBeNull();
  });
  it('lets a title beat an alias, and the oldest page win between equals', () => {
    const d = page('d', 'NYC');
    expect(resolveWiki('NYC', nameIndex([c, d])).page?.id).toBe('d');
    const e = page('e', 'Plans', '', undefined, 0);
    expect(resolveWiki('Plans', nameIndex([a, e])).page?.id).toBe('e');
  });
  it('counts a link with a place or an alias as a link to the page', () => {
    const src = page('s', 'Source', 'See [[Plans#Budget]] and [[NYC|the city]]');
    const pages = map(a, c, src);
    expect(backlinksOf('a', pages).map((x) => x.pageId)).toEqual(['s']);
    expect(backlinksOf('c', pages).map((x) => x.pageId)).toEqual(['s']);
    expect(outgoingLinks(src, pages).map((o) => [o.page?.id, o.heading])).toEqual([['a', 'Budget'], ['c', undefined]]);
    expect(resolveTitle('NYC', pages)?.id).toBe('c');
  });
});

describe('renaming a page', () => {
  it('rewrites the links to it, with their places and words, and leaves others alone', () => {
    expect(renameInText('[[Old]] [[old#Part|x]] [[ Old ]] [[Older]] [[Other]]', 'Old', 'New')).toBe('[[New]] [[New#Part|x]] [[ New ]] [[Older]] [[Other]]');
  });
  it('finds links inside stored JSON, including html with & in the title', () => {
    const blocks = [{ id: 'x', html: '<p>see [[Tom &amp; Jerry]] and [[Tom &amp; Jerry#Cat]]</p>', items: [{ text: 'a [[Tom & Jerry]]' }], n: 3 }];
    const out = renameLinksIn(blocks, 'Tom & Jerry', 'Cartoons') as typeof blocks;
    expect(out[0].html).toBe('<p>see [[Cartoons]] and [[Cartoons#Cat]]</p>');
    expect(out[0].items[0].text).toBe('a [[Cartoons]]');
    expect(renameLinksIn(blocks, 'Nope', 'Z')).toBe(blocks); // untouched = the very same object
  });
});

describe('plain mentions', () => {
  it('finds whole words only, skips what is already linked', () => {
    expect(findPlain('We met in Paris today', 'Paris')?.matched).toBe('Paris');
    expect(findPlain('Parisian cafés', 'Paris')).toBeNull();
    expect(findPlain('[[Paris]] only', 'Paris')).toBeNull();
    expect(findPlain('[[Paris]] and paris again', 'Paris')?.matched).toBe('paris');
    expect(findPlain('ab', 'ab')).toBeNull(); // too short to mean anything
  });
  it('lists the other pages that write the name, and links the first one', () => {
    const target = page('t', 'Paris', '', ['City of Light']);
    const src = page('s', 'Trip', '<p>We went to paris and then <b>Paris</b> again, the City of Light.</p>');
    const done = page('d', 'Done', '<p>Already [[Paris]]</p>');
    const ms = unlinkedMentions('t', map(target, src, done));
    expect(ms.map((m) => m.pageId)).toEqual(['s']);
    expect(ms[0].matched).toBe('paris');
    const html = (src.blocks[0] as { html: string }).html;
    expect(linkFirstMention(html, 'paris', 'Paris')).toBe('<p>We went to [[Paris|paris]] and then <b>Paris</b> again, the City of Light.</p>');
    expect(linkFirstMention('<p>x <i>Paris</i></p>', 'Paris', 'Paris')).toBe('<p>x <i>[[Paris]]</i></p>');
    expect(linkFirstMention('<p class="Paris">nothing</p>', 'Paris', 'Paris')).toBe('<p class="Paris">nothing</p>'); // never inside a tag
  });
});

describe('the hover card', () => {
  it('shows the name and the first words, cut at a word', () => {
    const p = previewOf(page('p', 'Plans', '<p>' + 'word '.repeat(100) + '</p>'));
    expect(p.title).toBe('Plans');
    expect(p.words.endsWith('…')).toBe(true);
    expect(p.words.length).toBeLessThanOrEqual(281);
  });
});
