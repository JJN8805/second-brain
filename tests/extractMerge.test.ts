import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/store/ui', () => ({ toast: () => {}, openMenu: () => {}, openMenuAt: () => {}, ask: async () => null, confirmDanger: async () => true, useUi: { getState: () => ({}) } }));
vi.mock('../src/lib/route', () => ({ navigate: () => {}, currentRoute: () => ({ name: 'library' }) }));

import { mergedHtml, titleFromHtml } from '../src/lib/pageMerge';
import { docBlock } from '../src/lib/office/app';
import { createOfficePage } from '../src/store/office';
import { mergePages } from '../src/store/extract';
import { mutatePage, updateBlock, useNotes } from '../src/store/notes';
import type { NoteBlock } from '../src/types';

const pages = () => useNotes.getState().pages;
const html = (id: string) => docBlock(pages()[id].blocks)!.html;
const write = (id: string, text: string) => updateBlock<NoteBlock>(id, docBlock(pages()[id].blocks)!.id, (b) => void (b.html = text));
const retitle = (id: string, title: string) => mutatePage(id, (p) => void (p.title = title), { history: 'none' });

beforeEach(() => {
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  useNotes.setState({ pages: {}, filter: { kind: 'all' } } as never);
});

describe('page text rules', () => {
  it('titles a piece from its first line, cut at a word', () => {
    expect(titleFromHtml('<p>Ideas for the garden</p><p>more</p>')).toBe('Ideas for the garden');
    expect(titleFromHtml('<p>' + 'word '.repeat(30) + '</p>').length).toBeLessThanOrEqual(60);
    expect(titleFromHtml('')).toBe('');
  });
  it('adds the source under its own heading and escapes the title', () => {
    expect(mergedHtml('<p>a</p>', 'B & <c>', '<p>b</p>')).toBe('<p>a</p><h2>B &amp; &lt;c&gt;</h2><p>b</p>');
    expect(mergedHtml('<p>a</p>', '  ', '<p>b</p>')).toBe('<p>a</p><p>b</p>');
  });
});

describe('merging pages', () => {
  it('adds the text, re-points links and trashes the source', async () => {
    const t = createOfficePage('doc', 'doc-blank')!;
    const s = createOfficePage('doc', 'doc-blank')!;
    const o = createOfficePage('doc', 'doc-blank')!;
    retitle(t.id, 'Target');
    retitle(s.id, 'Source');
    write(t.id, '<p>one</p>');
    write(s.id, '<p>two</p>');
    write(o.id, '<p>see [[Source]]</p>');
    expect(await mergePages(s.id, t.id)).toBe(true);
    expect(html(t.id)).toBe('<p>one</p><h2>Source</h2><p>two</p>');
    expect(html(o.id)).toContain('[[Target]]');
    expect(pages()[s.id]).toBeUndefined();
  });
  it('refuses to merge a page into itself', async () => {
    const t = createOfficePage('doc', 'doc-blank')!;
    expect(await mergePages(t.id, t.id)).toBe(false);
  });
});
