import { beforeEach, describe, expect, it, vi } from 'vitest';

const toasts: string[] = [];
vi.mock('../src/store/ui', () => ({ toast: (m: string) => void toasts.push(m), openMenu: () => {}, useUi: { getState: () => ({}) } }));

vi.mock('../src/lib/route', () => ({ navigate: () => {}, currentRoute: () => ({ name: 'library' }) }));
vi.mock('../src/store/boxLinks', () => ({ followLink: async () => {} }));

import { docBlock } from '../src/lib/office/app';
import { createOfficePage } from '../src/store/office';
import { beginTitleEdit, currentAliases, endTitleEdit, linkMention, mentionsOf, renameLinks, setAliases } from '../src/store/wikiLinks';
import { mutatePage, undo, updateBlock, useNotes } from '../src/store/notes';
import { backlinksOf } from '../src/lib/links';
import type { NoteBlock } from '../src/types';

const pages = () => useNotes.getState().pages;
const html = (id: string) => docBlock(pages()[id].blocks)!.html;
const write = (id: string, text: string) => updateBlock<NoteBlock>(id, docBlock(pages()[id].blocks)!.id, (b) => void (b.html = text));
const retitle = (id: string, title: string) => mutatePage(id, (p) => void (p.title = title), { history: 'none' });

beforeEach(() => {
  toasts.length = 0;
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  useNotes.setState({ pages: {}, filter: { kind: 'all' } } as never);
});

function trio() {
  const target = createOfficePage('doc', 'doc-blank')!;
  const other = createOfficePage('doc', 'doc-blank')!;
  retitle(target.id, 'Garden plan');
  retitle(other.id, 'Journal');
  return { target: target.id, other: other.id };
}

describe('renaming a page keeps its links', () => {
  it('rewrites them when the title field is left, not on every key', () => {
    const { target, other } = trio();
    write(other, '<p>see [[Garden plan]] and [[garden plan#Beds|beds]]</p>');
    beginTitleEdit(target);
    retitle(target, 'Garden');
    retitle(target, 'Garden layout');
    expect(html(other)).toContain('[[Garden plan]]'); // nothing yet: still typing
    endTitleEdit(target);
    expect(html(other)).toBe('<p>see [[Garden layout]] and [[Garden layout#Beds|beds]]</p>');
    expect(backlinksOf(target, pages()).map((l) => l.pageId)).toEqual([other]);
    expect(toasts.some((t) => t.includes('Updated the links'))).toBe(true);
  });
  it('does nothing when another page with the same old title is the one that was meant', () => {
    const { target, other } = trio();
    const older = createOfficePage('doc', 'doc-blank')!;
    mutatePage(older.id, (p) => { p.title = 'Garden plan'; p.created = 1; }, { history: 'none' });
    write(other, '<p>[[Garden plan]]</p>');
    expect(renameLinks(target, 'Garden plan', 'Elsewhere')).toBe(0);
    expect(html(other)).toBe('<p>[[Garden plan]]</p>');
  });
  it('leaves links alone for an empty or unsafe new title', () => {
    const { target, other } = trio();
    write(other, '<p>[[Garden plan]]</p>');
    expect(renameLinks(target, 'Garden plan', '')).toBe(0);
    expect(renameLinks(target, 'Garden plan', 'A|B')).toBe(0);
    expect(html(other)).toBe('<p>[[Garden plan]]</p>');
  });
});

describe('aliases', () => {
  it('are cleaned, kept on the page and make links work', () => {
    const { target, other } = trio();
    setAliases(target, [' Backyard ', 'Journal', 'Garden plan', 'bad|name', 'Backyard', 'Yard']);
    expect(currentAliases(target)).toEqual(['Backyard', 'Yard']); // not another page's title, not its own, no duplicates, nothing that breaks a link
    write(other, '<p>[[Yard]]</p>');
    expect(backlinksOf(target, pages()).map((l) => l.pageId)).toEqual([other]);
    setAliases(target, []);
    expect(docBlock(pages()[target].blocks)!.doc?.aliases).toBeUndefined();
  });
});

describe('linking a plain mention', () => {
  it('writes the link, once, and Undo takes it back', () => {
    const { target, other } = trio();
    write(other, '<p>I should dig the Garden plan this week</p>');
    const [m] = mentionsOf(target);
    expect(m.matched).toBe('Garden plan');
    linkMention(target, m);
    expect(html(other)).toBe('<p>I should dig the [[Garden plan]] this week</p>');
    expect(mentionsOf(target)).toEqual([]);
    undo(other);
    expect(html(other)).toBe('<p>I should dig the Garden plan this week</p>');
  });
});
