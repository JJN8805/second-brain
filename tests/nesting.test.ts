import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/store/ui', () => ({ toast: () => {}, openMenu: () => {}, useUi: { getState: () => ({}) } }));

import { canNest, childrenOf, descendantsOf, isNested, withSubpageRow, withoutSubpageRow } from '../src/lib/office/subpages';
import { docBlock } from '../src/lib/office/app';
import { createOfficePage, setDocLocked } from '../src/store/office';
import { createSubPage } from '../src/store/subpages';
import { nestPage, unnestPage } from '../src/store/nesting';
import { listedPages } from '../src/lib/pages';
import { undo, useNotes } from '../src/store/notes';

const pages = () => useNotes.getState().pages;

beforeEach(() => {
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  useNotes.setState({ pages: {}, filter: { kind: 'all' } } as never);
});

describe('rows in the text', () => {
  it('adds a row once and removes it with its words', () => {
    const a = withSubpageRow('<p>x</p>', 'p1');
    expect(withSubpageRow(a, 'p1')).toBe(a);
    expect(withoutSubpageRow(a.replace('></div>', '>[[Child]]</div>'), 'p1')).toBe('<p>x</p>');
  });
});

describe('putting pages inside pages', () => {
  it('nests, lists the children, hides the child from the library, and takes it out again', () => {
    const a = createOfficePage('doc', 'doc-blank')!;
    const b = createOfficePage('doc', 'doc-blank')!;
    expect(nestPage(b.id, a.id)).toBe(true);
    expect(childrenOf(pages(), a.id).map((p) => p.id)).toEqual([b.id]);
    expect(isNested(pages()[b.id], pages())).toBe(true);
    expect(listedPages(pages()).map((p) => p.id)).toEqual([a.id]);
    unnestPage(b.id);
    expect(childrenOf(pages(), a.id)).toEqual([]);
    expect(listedPages(pages()).map((p) => p.id).sort()).toEqual([a.id, b.id].sort());
  });
  it('refuses to put a page inside itself or below its own sub-page', () => {
    const a = createOfficePage('doc', 'doc-blank')!;
    const b = createOfficePage('doc', 'doc-blank')!;
    nestPage(b.id, a.id);
    expect(canNest(pages(), a.id, a.id)).toBe(false);
    expect(nestPage(a.id, b.id)).toBe(false);
    expect(descendantsOf(pages(), a.id).map((p) => p.id)).toEqual([b.id]);
  });
  it('moving to another parent removes the old row', () => {
    const [a, b, c] = [1, 2, 3].map(() => createOfficePage('doc', 'doc-blank')!);
    nestPage(c.id, a.id);
    nestPage(c.id, b.id);
    expect(childrenOf(pages(), a.id)).toEqual([]);
    expect(childrenOf(pages(), b.id).map((p) => p.id)).toEqual([c.id]);
    undo(b.id);
    expect(childrenOf(pages(), b.id)).toEqual([]);
  });
  it('a sub-page made from a page names its parent', () => {
    const a = createOfficePage('doc', 'doc-blank')!;
    const kid = createSubPage(a.id, 'Kid');
    expect(docBlock(kid.blocks)!.doc!.parent).toBe(a.id);
  });
});

describe('locking a page', () => {
  it('sets and clears the marker without touching the words', () => {
    const a = createOfficePage('doc', 'doc-report')!;
    setDocLocked(a.id, true);
    expect(docBlock(pages()[a.id].blocks)!.doc!.locked).toBe(true);
    expect(docBlock(pages()[a.id].blocks)!.html).toContain('Summary');
    setDocLocked(a.id, false);
    expect(docBlock(pages()[a.id].blocks)!.doc!.locked).toBeUndefined();
  });
});
