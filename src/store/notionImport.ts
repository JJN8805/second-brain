/** Bringing a Notion export (the "Markdown & CSV" zip) in as script pages, sub-pages and databases. */
import { unzipSync } from 'fflate';
import type { Block, DatabaseDef } from '../types';
import { esc } from '../lib/mdToHtml';
import { planNotionImport } from '../lib/notionImport';
import { newId } from '../lib/util';
import { addRow, createDatabase } from './database';
import { createPage, getStorage } from './notes';
import { dismissToast, toast } from './ui';

const MAX_ZIP = 300 * 1024 * 1024;
const MAX_UNPACKED = 600 * 1024 * 1024;
const MAX_ENTRIES = 8000;
const MAX_PICTURE = 25 * 1024 * 1024;
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
const extOf = (n: string) => n.slice(n.lastIndexOf('.') + 1).toLowerCase();

export interface ImportResult {
  pages: number;
  databases: number;
  rows: number;
  pictures: number;
}

const note = (html: string, doc: object): Block => ({ id: 'w' + newId().slice(0, 6), type: 'note', style: 'text', x: 0, y: 0, w: 900, h: 600, z: 1, html, doc }) as unknown as Block;

/** Reads the zip, stores what it holds and returns how much. Throws a message fit to show when the file is not a Notion export. */
export async function importNotionZip(file: File): Promise<ImportResult> {
  if (file.size > MAX_ZIP) throw new Error('That file is too big to open here.');
  let seen = 0;
  let count = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (f) => {
        seen += f.originalSize;
        if (seen > MAX_UNPACKED || ++count > MAX_ENTRIES) throw new Error('too big');
        return /\.(md|csv)$/i.test(f.name) || (extOf(f.name) in MIME && f.originalSize <= MAX_PICTURE);
      },
    });
  } catch (e) {
    throw new Error(e instanceof Error && e.message === 'too big' ? 'That export is too big to open here.' : 'That file isn’t a zip.');
  }
  const plan = planNotionImport(files);
  if (!plan.pages.length && !plan.databases.length) throw new Error('No pages were found in that zip. Export from Notion as “Markdown & CSV”.');

  // pictures first, so a page can point at them
  const stored = new Map<string, string>();
  for (const path of plan.images) {
    try {
      stored.set(esc(path), await getStorage().putImage(new Blob([files[path] as BlobPart], { type: MIME[extOf(path)] })));
    } catch {
      /* the page keeps its words; the picture is skipped */
    }
  }
  const fill = (html: string) =>
    html.replace(/<div data-file="@@([^"]*)" data-kind="image" data-name="([^"]*)">([^<]*)<\/div>/g, (_m, p: string, name: string, label: string) =>
      stored.has(p) ? `<div data-file="${stored.get(p)}" data-kind="image" data-name="${name}">${label}</div>` : `<p>${label}</p>`,
    );

  // pages: ids are chosen first so a sub-page can name its parent before the parent is made
  const ids = new Map(plan.pages.map((p) => [p.path, newId()] as const));
  const kids = new Map<string, string[]>();
  for (const p of plan.pages) if (p.parent) kids.set(p.parent, [...(kids.get(p.parent) ?? []), ids.get(p.path)!]);
  for (const p of plan.pages) {
    const rows = (kids.get(p.path) ?? []).map((id) => `<div data-subpage="${id}"></div>`).join('');
    const parent = p.parent ? ids.get(p.parent) : undefined;
    createPage({ id: ids.get(p.path)!, title: p.title, blocks: [note(fill(p.html) + rows, { page: true, ...(parent ? { parent } : {}) })], arrows: [], sheet: null });
  }

  let rows = 0;
  for (const d of plan.databases) {
    const db = createDatabase(d.title, d.def as DatabaseDef);
    for (const r of d.rows.slice(0, 3000)) {
      addRow(db.id, r.values, r.title, fill(r.html));
      rows++;
    }
  }
  return { pages: plan.pages.length, databases: plan.databases.length, rows, pictures: stored.size };
}

/** Asks for a zip, imports it and says what came in. */
export function chooseNotionExport(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.zip,application/zip';
  input.style.display = 'none';
  document.body.append(input);
  input.onchange = async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;
    const reading = toast('Reading the Notion export…', undefined, 120_000);
    try {
      const r = await importNotionZip(file);
      dismissToast(reading);
      toast(`Imported ${r.pages} page${r.pages === 1 ? '' : 's'}${r.databases ? `, ${r.databases} database${r.databases === 1 ? '' : 's'} (${r.rows} rows)` : ''}${r.pictures ? ` and ${r.pictures} picture${r.pictures === 1 ? '' : 's'}` : ''}.`);
    } catch (e) {
      dismissToast(reading);
      toast(`Couldn’t import that: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  input.oncancel = () => input.remove();
  input.click();
}
