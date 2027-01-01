import { describe, expect, it } from 'vitest';
import { BLOCKS, filterBlocks, slashTrigger, turnChoices } from '../src/lib/office/notionBlocks';
import { DEFAULT_LOOK, cleanDocMeta, docLook, withLook } from '../src/lib/office/docLook';
import { normalizePage } from '../src/storage/types';

const kinds = (q: string) => filterBlocks(q).map((b) => b.kind);

describe('the / menu list', () => {
  it('offers every block when nothing is typed, in Notion’s order', () => {
    expect(kinds('')).toEqual(BLOCKS.map((b) => b.kind));
    expect(kinds('')[0]).toBe('text');
  });
  it('finds a block by its name, a keyword, or part of either', () => {
    expect(kinds('todo')[0]).toBe('todo');
    expect(kinds('to-do')[0]).toBe('todo');
    expect(kinds('h2')[0]).toBe('h2');
    expect(kinds('call')[0]).toBe('callout');
    expect(kinds('ul')[0]).toBe('bullet');
    expect(kinds('---')[0]).toBe('divider');
  });
  it('ignores spaces and case, and puts a name that starts with it first', () => {
    expect(kinds('Heading 1')[0]).toBe('h1');
    expect(kinds('head').slice(0, 3)).toEqual(['h1', 'h2', 'h3']);
    expect(kinds('list').slice(0, 2)).toEqual(['bullet', 'number']); // keyword matches first, then names that contain it
    expect(kinds('list')).toContain('todo');
  });
  it('gives nothing for words that match nothing', () => {
    expect(kinds('zzzz')).toEqual([]);
  });
  it('turn-into leaves out blocks that have no text of their own', () => {
    const t = turnChoices().map((b) => b.kind);
    expect(t).toContain('h1');
    expect(t).not.toContain('divider');
    expect(t).not.toContain('link');
  });
});

describe('where a / was typed', () => {
  it('opens at the start of a line or after a space, with what follows as the query', () => {
    expect(slashTrigger('/')).toEqual({ at: 0, query: '' });
    expect(slashTrigger('/head')).toEqual({ at: 0, query: 'head' });
    expect(slashTrigger('some words /to')).toEqual({ at: 11, query: 'to' });
    expect(slashTrigger('/heading 1')).toEqual({ at: 0, query: 'heading 1' });
  });
  it('does not open inside a word, a web address or after a second slash', () => {
    expect(slashTrigger('and/or')).toBeNull();
    expect(slashTrigger('https://x.test')).toBeNull();
    expect(slashTrigger('a /b/c')).toBeNull();
    expect(slashTrigger('nothing here')).toBeNull();
  });
  it('closes once the query is long', () => {
    expect(slashTrigger('/' + 'a'.repeat(30))).toBeNull();
  });
});

describe('a script page’s look', () => {
  it('reads a stored marker and repairs anything wrong', () => {
    expect(docLook(undefined)).toEqual(DEFAULT_LOOK);
    expect(docLook({ page: true, full: true, small: true, font: 'mono' })).toEqual({ full: true, small: true, font: 'mono' });
    expect(docLook({ page: true, full: 'yes', font: 'comic' })).toEqual(DEFAULT_LOOK);
  });
  it('stores only the choices that differ from the default', () => {
    expect(cleanDocMeta({ page: true })).toEqual({ page: true });
    expect(cleanDocMeta({ page: true, size: 'a4', full: true, font: 'serif', junk: 1 })).toEqual({ page: true, size: 'a4', full: true, font: 'serif' });
    expect(cleanDocMeta({ full: true })).toBeNull();
    expect(cleanDocMeta('x')).toBeNull();
  });
  it('changes one choice and keeps the rest, and going back to default stores nothing', () => {
    const a = withLook({ page: true }, { small: true });
    expect(a).toEqual({ page: true, small: true });
    expect(withLook(a, { font: 'serif' })).toEqual({ page: true, small: true, font: 'serif' });
    expect(withLook(a, { small: false })).toEqual({ page: true });
  });
  it('is repaired when a page is read', () => {
    const p = normalizePage({ id: 'p', blocks: [{ id: 'b', type: 'note', style: 'text', x: 0, y: 0, w: 5, h: 5, z: 1, html: '<p>x</p>', doc: { page: true, font: 'comic', full: true } }] as never });
    expect(p.blocks[0]).toMatchObject({ doc: { page: true, full: true } });
    expect((p.blocks[0] as { doc: object }).doc).not.toHaveProperty('font');
  });
});
