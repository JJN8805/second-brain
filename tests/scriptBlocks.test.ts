import { describe, expect, it } from 'vitest';
import type { Block, Page } from '../src/types';
import { ancestorsOf, childrenOf, isNested, parentIdOf } from '../src/lib/office/subpages';
import { fileIdsOf, pageFileIds } from '../src/lib/files';
import { cleanDocMeta } from '../src/lib/office/docLook';
import { listedPages } from '../src/lib/pages';

const note = (html: string, doc: object): Block => ({ id: 'n', type: 'note', style: 'text', x: 0, y: 0, w: 1, h: 1, z: 0, html, doc }) as never;
const page = (id: string, html: string, doc: object = { page: true }): Page => ({ id, title: id, created: 1, updated: 1, blocks: [note(html, doc)], arrows: [] }) as never;

describe('sub-pages', () => {
  const pages: Record<string, Page> = {
    a: page('a', '<p>x</p><div data-subpage="b"></div>'),
    b: page('b', '<div data-subpage="c"></div>', { page: true, parent: 'a' }),
    c: page('c', '', { page: true, parent: 'b' }),
    lost: page('lost', '', { page: true, parent: 'a' }), // its row was deleted from the parent
    self: page('self', '<div data-subpage="self"></div>', { page: true, parent: 'self' }),
  };
  it('counts a page as nested only when parent and row agree', () => {
    expect(isNested(pages.b, pages)).toBe(true);
    expect(isNested(pages.lost, pages)).toBe(false);
    expect(isNested(pages.self, pages)).toBe(false);
    expect(isNested(pages.a, pages)).toBe(false);
  });
  it('lists children in row order and walks up without looping', () => {
    expect(childrenOf(pages, 'a').map((p) => p.id)).toEqual(['b']);
    expect(ancestorsOf(pages, 'c').map((p) => p.id)).toEqual(['a', 'b']);
    expect(ancestorsOf(pages, 'self')).toEqual([]);
    expect(parentIdOf(pages.c)).toBe('b');
  });
  it('keeps nested pages out of the library list, and a page whose row is gone in it', () => {
    expect(listedPages(pages).map((p) => p.id).sort()).toEqual(['a', 'lost', 'self']);
  });
  it('repairs a hostile parent id and synced block store', () => {
    const m = cleanDocMeta({ page: true, parent: '../x', synced: { ok1: '<p>a</p>', 'bad id': 'x', n: 5 } })!;
    expect(m.parent).toBeUndefined();
    expect(Object.keys(m.synced!)).toEqual(['ok1']);
  });
});

describe('files inside a script', () => {
  it('counts pictures in the text and in synced blocks as files the page uses', () => {
    const b = note('<div data-file="img1" data-kind="image"></div><div data-file="../bad"></div>', { page: true, synced: { s1: '<div data-file="img2" data-kind="audio"></div>' } });
    expect(fileIdsOf([b]).sort()).toEqual(['img1', 'img2']);
    expect(pageFileIds({ blocks: [b], cover: 'cov' }).sort()).toEqual(['cov', 'img1', 'img2']);
  });
});


import { diffText, unchanged } from '../src/lib/textDiff';

describe('what changed between two versions', () => {
  const join = (parts: ReturnType<typeof diffText>, kinds: string[]) => parts.filter((p) => kinds.includes(p.kind)).map((p) => p.text).join('');
  it('keeps shared words and marks the removed and added ones', () => {
    const parts = diffText('the quick brown fox', 'the slow brown fox jumps');
    expect(join(parts, ['same', 'del'])).toBe('the quick brown fox');
    expect(join(parts, ['same', 'add'])).toBe('the slow brown fox jumps');
    expect(parts.find((p) => p.kind === 'del')!.text).toBe('quick');
    expect(unchanged(diffText('same words', 'same words'))).toBe(true);
  });
  it('always finishes on a very long text, still rebuilding both versions', () => {
    const a = Array.from({ length: 6000 }, (_v, i) => 'w' + i).join(' ');
    const b = a + ' extra';
    const parts = diffText(a, b);
    expect(join(parts, ['same', 'del'])).toBe(a);
    expect(join(parts, ['same', 'add'])).toBe(b);
  });
});
