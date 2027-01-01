/**
 * JSON Canvas (jsoncanvas.org, the open `.canvas` format Obsidian and others use), both ways, as pure functions.
 * Export: note → text node (Markdown), list → text node, table → text node, frame → group, picture/audio/PDF → file node, arrow → edge.
 * Import: text → note, group → frame (with the nodes inside it), file → a note with the file name, link → a note with the link, edge → arrow.
 * Everything read is checked and capped: a hostile file can make a smaller page, never a crash.
 */
import type { Arrow, Block, ChecklistBlock, FrameBlock, NoteColor, Page, TableBlock } from '../types';
import { markdownToHtml, safeUrl } from './mdToHtml';
import { newId } from './util';

export const MAX_CANVAS_NODES = 3000;
export const MAX_CANVAS_EDGES = 6000;
const MAX_TEXT = 100_000;
const MAX_COORD = 200_000;

export interface CanvasNode { id: string; type: 'text' | 'file' | 'link' | 'group'; x: number; y: number; width: number; height: number; color?: string; text?: string; file?: string; url?: string; label?: string }
export interface CanvasEdge { id: string; fromNode: string; toNode: string; fromSide?: Side; toSide?: Side; fromEnd?: 'none' | 'arrow'; toEnd?: 'none' | 'arrow'; color?: string; label?: string }
export type Side = 'top' | 'right' | 'bottom' | 'left';
export interface JsonCanvas { nodes: CanvasNode[]; edges: CanvasEdge[] }

const PRESET: Record<string, string> = { red: '1', orange: '2', yellow: '3', green: '4', blue: '5', purple: '6' };
const FROM_PRESET: Record<string, NoteColor> = { '1': 'red', '2': 'orange', '3': 'yellow', '4': 'green', '5': 'blue', '6': 'purple' } as never;

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const sideOf = (a: Block, b: Block): [Side, Side] => {
  const dx = b.x + b.w / 2 - (a.x + a.w / 2);
  const dy = b.y + (b.ah ?? b.h) / 2 - (a.y + (a.ah ?? a.h) / 2);
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? ['right', 'left'] : ['left', 'right']) : dy >= 0 ? ['bottom', 'top'] : ['top', 'bottom'];
};

export interface ExportHelpers {
  /** A text box's HTML as Markdown. */
  markdown: (html: string) => string;
  /** The path of a stored file inside the export (or '' to leave it out). */
  filePath: (b: Block) => string;
}

/** The page as a JSON Canvas document. */
export function pageToJsonCanvas(page: Page, h: ExportHelpers): JsonCanvas {
  const nodes: CanvasNode[] = [];
  const ids = new Set<string>();
  const frames = page.blocks.filter((b): b is FrameBlock => b.type === 'frame');
  for (const b of [...frames, ...page.blocks.filter((x) => x.type !== 'frame')]) {
    const base = { id: b.id, x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.w), height: Math.round(b.ah ?? b.h) };
    let node: CanvasNode | null = null;
    switch (b.type) {
      case 'note': {
        const head = b.header ? `**${b.header}**\n\n` : '';
        const body = b.style === 'code' ? '```\n' + (b.code ?? '') + '\n```' : h.markdown(b.html);
        node = { ...base, type: 'text', text: head + body, ...(b.tint && PRESET[b.tint] ? { color: PRESET[b.tint] } : {}) };
        break;
      }
      case 'checklist':
        node = { ...base, type: 'text', text: (b as ChecklistBlock).items.map((i) => `- [${i.done ? 'x' : ' '}] ${i.text}`).join('\n') };
        break;
      case 'table': {
        const rows = (b as TableBlock).rows;
        const width = Math.max(1, ...rows.map((r) => r.length));
        const line = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => cell(r[i] ?? '')).join(' | ')} |`;
        node = { ...base, type: 'text', text: rows.length ? [line(rows[0]), line(Array(width).fill('---')), ...rows.slice(1).map(line)].join('\n') : '' };
        break;
      }
      case 'frame':
        node = { ...base, type: 'group', label: b.title, ...(PRESET[b.color] ? { color: PRESET[b.color] } : {}) };
        break;
      case 'image': case 'audio': case 'pdf': {
        const file = h.filePath(b);
        node = file ? { ...base, type: 'file', file } : { ...base, type: 'text', text: '(file)' };
        break;
      }
      case 'card':
        node = { ...base, type: 'text', text: '(card)' };
        break;
    }
    if (node) { nodes.push(node); ids.add(b.id); }
  }
  const byId = new Map(page.blocks.map((b) => [b.id, b]));
  const edges: CanvasEdge[] = [];
  for (const a of page.arrows) {
    const from = byId.get(a.from), to = byId.get(a.to);
    if (!from || !to || !ids.has(a.from) || !ids.has(a.to)) continue;
    const [fromSide, toSide] = sideOf(from, to);
    edges.push({ id: a.id, fromNode: a.from, toNode: a.to, fromSide, toSide, fromEnd: a.heads === 'both' ? 'arrow' : 'none', toEnd: a.heads === 'none' ? 'none' : 'arrow', ...(a.label ? { label: a.label } : {}) });
  }
  return { nodes, edges };
}

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

export interface ImportedCanvas { title: string; blocks: Block[]; arrows: Arrow[]; skipped: number }

/** Reads JSON Canvas text. Throws a message fit to show when it is not one. */
export function jsonCanvasToPage(raw: string, title = ''): ImportedCanvas {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('That is not a JSON Canvas file.');
  }
  const d = data as { nodes?: unknown; edges?: unknown };
  if (!d || typeof d !== 'object' || (d.nodes !== undefined && !Array.isArray(d.nodes))) throw new Error('That is not a JSON Canvas file.');
  const rawNodes = ((d.nodes as unknown[]) ?? []).slice(0, MAX_CANVAS_NODES);
  let skipped = Math.max(0, ((d.nodes as unknown[]) ?? []).length - rawNodes.length);

  interface Item { src: string; block: Block; group: boolean }
  const items: Item[] = [];
  const used = new Set<string>();
  for (const n of rawNodes as Record<string, unknown>[]) {
    if (!n || typeof n !== 'object' || typeof n.id !== 'string') { skipped++; continue; }
    const type = n.type;
    const geo = { x: num(n.x, -MAX_COORD, MAX_COORD, 0), y: num(n.y, -MAX_COORD, MAX_COORD, 0), w: num(n.width, 40, 4000, 250), h: num(n.height, 30, 4000, 60) };
    const colour = typeof n.color === 'string' ? FROM_PRESET[n.color] : undefined;
    const id = `j${items.length.toString(36)}-${newId().slice(-6)}`;
    let block: Block | null = null;
    if (type === 'text') {
      block = { id, type: 'note', style: 'text', ...geo, z: items.length + 1, html: markdownToHtml(str(n.text, MAX_TEXT)), ...(colour ? { tint: colour } : {}) } as unknown as Block;
    } else if (type === 'group') {
      block = { id, type: 'frame', ...geo, z: 0, title: str(n.label, 200), color: colour ?? 'slate', collapsed: false } as unknown as Block;
    } else if (type === 'file') {
      const f = str(n.file, 300);
      block = { id, type: 'note', style: 'text', ...geo, z: items.length + 1, html: markdownToHtml(`📎 ${f.replace(/[\u0000-\u001f]/g, '')}`) } as unknown as Block;
    } else if (type === 'link') {
      const url = safeUrl(str(n.url, 2000));
      block = { id, type: 'note', style: 'text', ...geo, z: items.length + 1, html: markdownToHtml(url && url !== '#' ? `[${url}](${url})` : '(link)') } as unknown as Block;
    }
    if (!block) { skipped++; continue; }
    if (used.has(n.id)) { skipped++; continue; }
    used.add(n.id);
    items.push({ src: n.id, block, group: type === 'group' });
  }
  // Shift everything so nothing is at a negative position (a page starts at the corner).
  const minX = Math.min(0, ...items.map((i) => i.block.x));
  const minY = Math.min(0, ...items.map((i) => i.block.y));
  for (const i of items) { i.block.x = Math.round(i.block.x - minX + 40); i.block.y = Math.round(i.block.y - minY + 40); }
  // Nodes inside a group belong to the smallest group that holds them.
  const groups = items.filter((i) => i.group);
  for (const i of items) {
    const b = i.block;
    let best: Item | null = null;
    for (const g of groups) {
      if (g === i) continue;
      const f = g.block;
      if (b.x >= f.x && b.y >= f.y && b.x + b.w <= f.x + f.w && b.y + b.h <= f.y + f.h && (!best || f.w * f.h < best.block.w * best.block.h) && !(i.group && f.w * f.h <= b.w * b.h)) best = g;
    }
    if (best) b.frameId = best.block.id;
  }
  const idOf = new Map(items.map((i) => [i.src, i.block.id]));
  const arrows: Arrow[] = [];
  const rawEdges = Array.isArray(d.edges) ? (d.edges as Record<string, unknown>[]).slice(0, MAX_CANVAS_EDGES) : [];
  for (const e of rawEdges) {
    const from = typeof e?.fromNode === 'string' ? idOf.get(e.fromNode) : undefined;
    const to = typeof e?.toNode === 'string' ? idOf.get(e.toNode) : undefined;
    if (!from || !to || from === to) { skipped++; continue; }
    const fromArrow = e.fromEnd === 'arrow';
    const toArrow = e.toEnd === undefined ? true : e.toEnd === 'arrow'; // the format's default is an arrow at the end
    arrows.push({ id: `e${arrows.length.toString(36)}-${newId().slice(-6)}`, from, to, heads: fromArrow && toArrow ? 'both' : toArrow ? 'one' : fromArrow ? 'one' : 'none', style: 'solid', z: arrows.length + 1, ...(typeof e.label === 'string' && e.label ? { label: e.label.slice(0, 200) } : {}) } as Arrow);
    if (fromArrow && !toArrow) { const a = arrows[arrows.length - 1]; [a.from, a.to] = [a.to, a.from]; }
  }
  return { title: title.slice(0, 200), blocks: items.map((i) => i.block), arrows, skipped };
}
