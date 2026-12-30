/**
 * Workspace pages (pure). A document and a spreadsheet are ordinary pages: what makes one of them "an app page" is a
 * marker on one of its boxes, not a new kind of page. So storage, sync, backup, search and export need nothing new, and an older
 * version of the app, which ignores the marker, shows the same page as a canvas.
 */
import type { Block, Page, TableBlock, NoteBlock } from '../../types';

/** `script` is a Starter group (script pages are written as documents) and the marker of a script made by an older version, which is turned into a document when opened. */
export type OfficeApp = 'doc' | 'sheet' | 'script' | 'database';

/** A document and a script are the same thing now (a Notion-style page to write on), called a Script. */
export const OFFICE_LABEL: Record<OfficeApp, string> = { doc: 'Script', sheet: 'Spreadsheet', script: 'Script', database: 'Database' };

/** The feature switch an app belongs to (a script from an older version is a Script like any other). */
export const featureOfApp = (app: OfficeApp): 'doc' | 'sheet' | 'database' => (app === 'sheet' ? 'sheet' : app === 'database' ? 'database' : 'doc');

/** The spreadsheet of a spreadsheet page: its table. */
export const sheetBlock = (blocks: readonly Block[]): TableBlock | undefined => blocks.find((b): b is TableBlock => b.type === 'table' && !!b.calc?.page);
/** The text of a document page. */
export const docBlock = (blocks: readonly Block[]): NoteBlock | undefined => blocks.find((b): b is NoteBlock => b.type === 'note' && !!b.doc?.page);

/** The script of a script page made by an older version: a code note holding Fountain text (it becomes a document when the page is opened). */
export const scriptBlock = (blocks: readonly Block[]): NoteBlock | undefined => blocks.find((b): b is NoteBlock => b.type === 'note' && b.style === 'code' && !!b.script?.page);

/** What kind of Workspace page this is, or null for an ordinary page. */
export function pageApp(page: Pick<Page, 'blocks'> | undefined | null): OfficeApp | null {
  if (!page) return null;
  if (sheetBlock(page.blocks)) return 'sheet';
  const doc = docBlock(page.blocks);
  if (doc) return doc.doc?.db ? 'database' : 'doc';
  if (scriptBlock(page.blocks)) return 'script';
  return null;
}
