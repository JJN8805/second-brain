import { beforeEach, describe, expect, it, vi } from 'vitest';
import { zipSync } from 'fflate';

vi.mock('../src/store/ui', () => ({ toast: () => {}, openMenu: () => {}, useUi: { getState: () => ({}) } }));

import { importNotionZip } from '../src/store/notionImport';
import { childrenOf } from '../src/lib/office/subpages';
import { databaseOf, rowsOf } from '../src/lib/office/database';
import { docBlock } from '../src/lib/office/app';
import { listedPages } from '../src/lib/pages';
import { useNotes } from '../src/store/notes';

const enc = (s: string) => new TextEncoder().encode(s);
const H = (c: string) => c.repeat(32);
const zip = (files: Record<string, string>) => new File([zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, enc(v)]))) as BlobPart], 'export.zip');

beforeEach(() => {
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  useNotes.setState({ pages: {}, filter: { kind: 'all' } } as never);
});

describe('importing a Notion export', () => {
  it('makes pages with sub-pages, and a database with its rows', async () => {
    const r = await importNotionZip(
      zip({
        [`Home ${H('1')}.md`]: '# Home\n\nWelcome [[x]]',
        [`Home ${H('1')}/Child ${H('2')}.md`]: '# Child\n\n- [ ] a task',
        [`Tasks ${H('3')}.csv`]: 'Name,Status\nWrite,Open\nShip,Open\nTest,Done\nPlan,Open\n',
        [`Tasks ${H('3')}/Write ${H('4')}.md`]: '# Write\n\nThe body',
      }),
    );
    expect(r).toMatchObject({ pages: 2, databases: 1, rows: 4 });
    const pages = useNotes.getState().pages;
    const home = Object.values(pages).find((p) => p.title === 'Home')!;
    const kids = childrenOf(pages, home.id);
    expect(kids.map((k) => k.title)).toEqual(['Child']);
    expect(docBlock(kids[0].blocks)!.html).toContain('data-type="taskList"');
    expect(listedPages(pages).map((p) => p.title).sort()).toEqual(['Home', 'Tasks']);
    const db = Object.values(pages).find((p) => databaseOf(p))!;
    expect(rowsOf(pages, db.id).map((x) => x.title)).toEqual(['Write', 'Ship', 'Test', 'Plan']);
    expect(docBlock(Object.values(pages).find((p) => p.title === 'Write')!.blocks)!.html).toContain('The body');
  });
  it('refuses what is not a Notion export or not a zip', async () => {
    await expect(importNotionZip(zip({ 'readme.txt': 'hi' }))).rejects.toThrow(/No pages/);
    await expect(importNotionZip(new File([new Uint8Array([1, 2, 3])], 'x.zip'))).rejects.toThrow(/isn’t a zip/);
  });
});
