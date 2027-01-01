/**
 * Reading a Notion export (Markdown & CSV) into a plan of pages (pure). Nothing here touches storage: it takes the unpacked files (a name
 * and bytes each) and says which pages, databases and pictures there are. Every name in the zip is only ever a lookup key, never a path to
 * open; text is escaped by `mdToHtml` and the tags added here are the ones the script editor knows.
 */
import { esc, inline, markdownToHtml } from './mdToHtml';
import { parseCsv } from './office/sheetModel';
import { OPTION_COLORS } from './office/database';
import type { DatabaseDef, PropDef, PropValue, ViewDef } from '../types';

const dec = new TextDecoder();
const HEX = /\s[0-9a-f]{32}(?=\.\w+$|$|\/)/gi;

/** "Trip plan 1a2b…(32 hex).md" → "Trip plan". */
export const cleanName = (name: string): string => name.replace(/\.[A-Za-z0-9]+$/, '').replace(/\s[0-9a-f]{32}$/i, '').trim().slice(0, 120);
const dirOf = (p: string) => p.slice(0, Math.max(0, p.lastIndexOf('/')));
const baseOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const norm = (p: string) => p.replace(/\\/g, '/').replace(/^\.\//, '');

export interface PlanPage {
  path: string;
  title: string;
  /** Script-editor HTML; a picture is `data-file="@@<path in the zip>"` until it is stored. */
  html: string;
  /** The path of the page this one sits inside, or null. */
  parent: string | null;
  images: string[];
}
export interface PlanDb {
  path: string;
  title: string;
  def: DatabaseDef;
  rows: { title: string; values: Record<string, PropValue>; html: string; images: string[] }[];
}
export interface ImportPlan {
  pages: PlanPage[];
  databases: PlanDb[];
  /** Pictures the pages use, by path in the zip. */
  images: string[];
}

/* ---------------- Markdown → script HTML ---------------- */

const IMG = /<img src="([^"]*)" alt="([^"]*)" loading="lazy">/g;

/** One page of Notion Markdown as editor HTML (callouts, toggles, to-dos, links to other pages, pictures). */
export function notionMarkdownToHtml(md: string, dir: string): { html: string; images: string[] } {
  const images: string[] = [];
  const blocks: string[] = [];
  // <aside> is a callout and <details> a toggle; their insides are Markdown again.
  let text = md.replace(/\r\n?/g, '\n').replace(/<aside>\s*([\s\S]*?)\s*<\/aside>/g, (_m, inner: string) => {
    const icon = /^(\S{1,4})\s+/u.exec(inner);
    const emoji = icon && /\p{Extended_Pictographic}/u.test(icon[1]) ? icon[1] : '💡';
    const body = markdownToHtml(emoji === icon?.[1] ? inner.slice(icon[0].length) : inner);
    return stash(blocks, `<div data-callout data-icon="${esc(emoji)}">${body}</div>`);
  });
  text = text.replace(/<details>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g, (_m, title: string, inner: string) =>
    stash(blocks, `<div data-toggle data-open="false"><p data-toggle-title>${inline(title.trim())}</p>${markdownToHtml(inner)}</div>`),
  );
  let html = markdownToHtml(text);
  // to-do items
  html = html.replace(/<ul>((?:(?!<\/ul>)[\s\S])*?<li class="task">[\s\S]*?)<\/ul>/g, (_m, inner: string) => {
    const items = [...inner.matchAll(/<li class="task"><input type="checkbox" disabled( checked)?> ([\s\S]*?)(?=<\/li>|$)/g)];
    return `<ul data-type="taskList">${items.map((it) => `<li data-type="taskItem" data-checked="${it[1] ? 'true' : 'false'}"><p>${it[2]}</p></li>`).join('')}</ul>`;
  });
  // pictures become file blocks, to be filled in once stored
  html = html.replace(/<p>(?:<br>)?\s*<img src="([^"]*)" alt="([^"]*)" loading="lazy">\s*<\/p>/g, (_m, src: string, alt: string) => fileHtml(src, alt, dir, images));
  html = html.replace(IMG, (_m, src: string, alt: string) => fileHtml(src, alt, dir, images));
  // a link to another exported page is a [[page link]]
  html = html.replace(/<a href="([^"]+\.md)">([^<]*)<\/a>/g, (_m, _href: string, label: string) => `[[${label.replace(/\[|\]/g, '')}]]`);
  html = html.replace(/\u0001(\d+)\u0001/g, (_m, i: string) => blocks[Number(i)]);
  return { html: html || '<p></p>', images };
}

const stash = (store: string[], html: string): string => `\n\n\u0001${store.push(html) - 1}\u0001\n\n`;

function fileHtml(src: string, alt: string, dir: string, images: string[]): string {
  let path = '';
  try {
    path = norm(`${dir}/${decodeURIComponent(src)}`.replace(/^\//, ''));
  } catch {
    return '';
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith('//')) return `<p>${esc(alt || src)}</p>`; // a picture on the web is not fetched
  // collapse "a/../b"
  const parts: string[] = [];
  for (const seg of path.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg && seg !== '.') parts.push(seg);
  }
  path = parts.join('/');
  images.push(path);
  return `<div data-file="@@${esc(path)}" data-kind="image" data-name="${esc(alt || baseOf(path)).slice(0, 200)}">${esc(alt || baseOf(path))}</div>`;
}

/* ---------------- CSV → database ---------------- */

const MONTH = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*';
const NOTION_DATE = new RegExp(`^(${MONTH})\\s+(\\d{1,2}),\\s+(\\d{4})$`, 'i');
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** A date as Notion writes it ("May 1, 2026") or ISO, as YYYY-MM-DD; null when it is neither. */
export function parseNotionDate(s: string): string | null {
  const t = s.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = NOTION_DATE.exec(t);
  if (!m) return null;
  const mi = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
  return mi < 0 ? null : `${m[3]}-${String(mi + 1).padStart(2, '0')}-${String(Number(m[2])).padStart(2, '0')}`;
}

/** The properties and rows of a Notion CSV: the first column is the name; the others are guessed from what they hold. */
export function csvToDatabase(csv: string): { def: DatabaseDef; rows: { title: string; values: Record<string, PropValue> }[] } {
  const grid = parseCsv(csv).filter((r) => r.some((c) => c.trim()));
  const head = (grid[0] ?? []).map((h) => h.trim());
  const body = grid.slice(1, 5001);
  const props: PropDef[] = [];
  const cols: number[] = [];
  head.forEach((name, c) => {
    if (c === 0 || props.length >= 40) return;
    const vals = body.map((r) => (r[c] ?? '').trim()).filter(Boolean);
    const id = 'p' + (props.length + 1);
    const label = name.slice(0, 60) || `Column ${c + 1}`;
    let p: PropDef = { id, name: label, type: 'text' };
    if (vals.length) {
      if (vals.every((v) => /^-?\d+(\.\d+)?$/.test(v))) p = { id, name: label, type: 'number' };
      else if (vals.every((v) => parseNotionDate(v))) p = { id, name: label, type: 'date' };
      else if (vals.every((v) => /^(yes|no|true|false)$/i.test(v))) p = { id, name: label, type: 'checkbox' };
      else if (vals.every((v) => /^https?:\/\//i.test(v))) p = { id, name: label, type: 'url' };
      else {
        const parts = vals.flatMap((v) => v.split(',').map((x) => x.trim()).filter(Boolean));
        const distinct = [...new Set(parts)];
        const multi = vals.some((v) => v.includes(','));
        if (distinct.length <= 12 && vals.length >= 3 && distinct.length < parts.length && distinct.every((d) => d.length <= 40)) {
          p = { id, name: label, type: multi ? 'multi' : 'select', options: distinct.map((d, i) => ({ id: 'o' + (i + 1), name: d, color: OPTION_COLORS[(i % (OPTION_COLORS.length - 1)) + 1] })) };
        }
      }
    }
    props.push(p);
    cols.push(c);
  });
  const rows = body.map((r) => {
    const values: Record<string, PropValue> = {};
    props.forEach((p, k) => {
      const raw = (r[cols[k]] ?? '').trim();
      if (!raw) return;
      if (p.type === 'number') values[p.id] = Number(raw);
      else if (p.type === 'date') values[p.id] = parseNotionDate(raw) ?? '';
      else if (p.type === 'checkbox') { if (/^(yes|true)$/i.test(raw)) values[p.id] = true; }
      else if (p.type === 'select') values[p.id] = p.options?.find((o) => o.name === raw)?.id ?? '';
      else if (p.type === 'multi') values[p.id] = raw.split(',').map((x) => p.options?.find((o) => o.name === x.trim())?.id ?? '').filter(Boolean);
      else values[p.id] = raw.slice(0, 5000);
      if (values[p.id] === '' || (Array.isArray(values[p.id]) && !(values[p.id] as string[]).length)) delete values[p.id];
    });
    return { title: (r[0] ?? '').trim().slice(0, 120), values };
  }).filter((r) => r.title || Object.keys(r.values).length);
  const sel = props.find((p) => p.type === 'select');
  const date = props.find((p) => p.type === 'date');
  const views: ViewDef[] = [{ id: 'v1', name: 'Table', kind: 'table', filters: [], sorts: [] }];
  if (sel) views.push({ id: 'v2', name: 'Board', kind: 'board', filters: [], sorts: [], group: sel.id });
  if (date) views.push({ id: 'v3', name: 'Calendar', kind: 'calendar', filters: [], sorts: [], date: date.id });
  return { def: { props, views }, rows };
}

/* ---------------- the whole export ---------------- */

/** Notion puts a row's own page text after a few "Property: value" lines under the title; those lines are the database's, so they are dropped. */
function stripRowHeader(md: string): string {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  if (/^#\s/.test(lines[i] ?? '')) i++;
  while (lines[i] === '') i++;
  const start = i;
  while (i < lines.length && /^[^\n:]{1,60}:\s?.*$/.test(lines[i]) && lines[i].trim()) i++;
  return (i > start && (lines[i] === '' || i >= lines.length) ? lines.slice(i) : lines.slice(start)).join('\n');
}

/** Everything in an unpacked Notion export, as a plan. `files` maps each name in the zip to its bytes. */
export function planNotionImport(files: Record<string, Uint8Array>): ImportPlan {
  const names = Object.keys(files).map(norm).filter((n) => !n.endsWith('/') && !n.split('/').some((s) => s === '..'));
  const byName = new Map(Object.entries(files).map(([k, v]) => [norm(k), v] as const));
  const text = (n: string) => dec.decode(byName.get(n) ?? new Uint8Array());
  const csvs = names.filter((n) => /\.csv$/i.test(n));
  // "Name <hex>_all.csv" repeats "Name <hex>.csv" with every row: use the plain one when both are there
  const dbCsv = csvs.filter((n) => !/_all\.csv$/i.test(n) || !csvs.includes(n.replace(/_all\.csv$/i, '.csv')));
  const dbDirs = new Set(dbCsv.map((n) => n.replace(/(_all)?\.csv$/i, '')));
  const mds = names.filter((n) => /\.md$/i.test(n));
  const allImages = new Set<string>();

  const databases: PlanDb[] = dbCsv.map((path) => {
    const { def, rows } = csvToDatabase(text(path));
    const dir = path.replace(/(_all)?\.csv$/i, '');
    const bodies = new Map<string, string>();
    for (const m of mds) if (dirOf(m) === dir) bodies.set(cleanName(baseOf(m)).toLowerCase(), m);
    return {
      path,
      title: cleanName(baseOf(path)) || 'Database',
      def,
      rows: rows.map((r) => {
        const file = bodies.get(r.title.toLowerCase());
        const conv = file ? notionMarkdownToHtml(stripRowHeader(text(file)), dirOf(file)) : { html: '<p></p>', images: [] as string[] };
        conv.images.forEach((i) => allImages.add(i));
        return { ...r, html: conv.html, images: conv.images };
      }),
    };
  });

  const rowFiles = new Set<string>();
  for (const dir of dbDirs) for (const m of mds) if (dirOf(m) === dir) rowFiles.add(m);

  const pages: PlanPage[] = [];
  for (const path of mds) {
    if (rowFiles.has(path)) continue;
    const md = text(path);
    const heading = /^#\s+(.+)$/m.exec(md);
    const title = (heading?.[1] ?? cleanName(baseOf(path))).replace(/[#*_`]/g, '').trim().slice(0, 120);
    const body = heading ? md.replace(/^#\s+.+\n?/m, '') : md;
    const conv = notionMarkdownToHtml(body, dirOf(path));
    conv.images.forEach((i) => allImages.add(i));
    const parentPath = dirOf(path) ? dirOf(path) + '.md' : null;
    pages.push({ path, title: title || 'Untitled', html: conv.html, parent: parentPath && byName.has(parentPath) && !rowFiles.has(parentPath) ? parentPath : null, images: conv.images });
  }
  void HEX;
  return { pages, databases, images: [...allImages].filter((p) => byName.has(p)) };
}
