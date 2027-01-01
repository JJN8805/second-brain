import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/store/ui', () => ({ toast: () => {}, openMenu: () => {}, useUi: { getState: () => ({}) } }));

import type { NoteBlock } from '../src/types';
import { docBlock, pageApp, scriptBlock } from '../src/lib/office/app';
import { fountainToHtml, scriptNoteToDoc } from '../src/lib/script/legacy';
import { normalizePage } from '../src/storage/types';
import { createPage, undo, mutatePage, useNotes } from '../src/store/notes';
import { htmlToText } from '../src/lib/pageText';

const FOUNTAIN = `Title: Night Train
Credit: Written by
Author: Ada

INT. KITCHEN - MORNING

Grey light. A kettle ticks. <b>"Nobody</b> here"

MARA
(to herself)
Not today & never.

CUT TO:

> THE END <

# Act one

= Mara hides the letter.
`;

const oldScript = (code = FOUNTAIN): NoteBlock =>
  ({ id: 's1', type: 'note', style: 'code', x: 10, y: 20, w: 640, h: 600, z: 1, html: '', code, script: { page: true, format: 'screenplay' } }) as NoteBlock;

beforeEach(() => {
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  useNotes.setState({ pages: {}, filter: { kind: 'all' } } as never);
});

describe('a script from an older version becomes a document', () => {
  it('keeps every piece of text, in order, in Word-style formatting', () => {
    const html = fountainToHtml(FOUNTAIN);
    expect(html.startsWith('<h1>Night Train</h1>')).toBe(true);
    expect(html).toContain('<em>Credit: Written by</em>');
    expect(html).toContain('<h2>INT. KITCHEN - MORNING</h2>');
    expect(html).toContain('<p><strong>MARA</strong></p>');
    expect(html).toContain('<p><em>(to herself)</em></p>');
    expect(html).toContain('Not today &amp; never.');
    expect(html).toContain('style="text-align: right">CUT TO:');
    expect(html).toContain('<h2>Act one</h2>');
    expect(html).toContain('<em>Mara hides the letter.</em>');
    const order = ['Night Train', 'KITCHEN', 'Grey light', 'MARA', 'to herself', 'Not today', 'CUT TO', 'THE END', 'Act one', 'hides the letter'].map((w) => htmlToText(html).indexOf(w));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it('escapes markup in the script, never passing it on as tags', () => {
    const html = fountainToHtml('INT. ROOM - DAY\n\n<script>alert(1)</script> & <img src=x onerror=1>\n');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;');
  });
  it('an empty script still makes a document with one paragraph', () => {
    expect(fountainToHtml('')).toBe('<p></p>');
  });
  it('the box keeps its id and place, loses the script marker and the code, and becomes the document of the page', () => {
    const doc = scriptNoteToDoc(oldScript());
    expect(doc).toMatchObject({ id: 's1', type: 'note', style: 'text', x: 10, y: 20, doc: { page: true } });
    expect(doc.w).toBeGreaterThanOrEqual(816);
    expect('script' in doc).toBe(false);
    expect('code' in doc).toBe(false);
    expect(pageApp({ blocks: [oldScript()] })).toBe('script');
    expect(pageApp({ blocks: [doc] })).toBe('doc');
  });
  it('survives being read back from storage until it is opened (the marker is kept on a code note)', () => {
    const page = normalizePage({ id: 'p', title: 'Old', blocks: [oldScript()], arrows: [], created: 1, updated: 1, rev: 1 } as never);
    expect(scriptBlock(page.blocks)?.script).toEqual({ page: true, format: 'screenplay' });
  });
  it('converting the page is one undo step that brings the old script back', () => {
    const p = createPage({ title: 'Old', blocks: [oldScript()] as never, arrows: [], sheet: null });
    mutatePage(p.id, (pg) => {
      pg.blocks[0] = scriptNoteToDoc(pg.blocks[0] as never) as never;
    });
    expect(pageApp(useNotes.getState().pages[p.id])).toBe('doc');
    expect(htmlToText(docBlock(useNotes.getState().pages[p.id].blocks)!.html)).toContain('Night Train');
    undo(p.id);
    expect(pageApp(useNotes.getState().pages[p.id])).toBe('script');
    expect(scriptBlock(useNotes.getState().pages[p.id].blocks)!.code).toBe(FOUNTAIN);
  });
});
