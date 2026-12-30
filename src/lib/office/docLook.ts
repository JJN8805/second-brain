/**
 * How a script page looks (pure), the choices of Notion's "Customize page": full width, small text and a font. They are stored on the
 * page's text box (`NoteBlock.doc`), so they sync with the page; an older app version ignores them. Anything unreadable is repaired
 * here, at the boundary, so a bad value can never reach a style.
 */
import type { DocMeta, PropValue } from '../../types';
import { isSafeId } from '../../storage/validate';
import { cleanDatabase, cleanRow } from './database';

export type DocFont = 'sans' | 'serif' | 'mono';
export interface DocLook {
  /** The text column fills the window (with the page's side margins) instead of a comfortable reading width. */
  full: boolean;
  /** Smaller text (14px instead of 16px). */
  small: boolean;
  font: DocFont;
}

export const DEFAULT_LOOK: DocLook = { full: false, small: false, font: 'sans' };
export const FONT_LABEL: Record<DocFont, string> = { sans: 'Default', serif: 'Serif', mono: 'Mono' };
const FONTS: readonly DocFont[] = ['sans', 'serif', 'mono'];

/** What a stored marker says about the look; every missing or wrong part falls back to the default. */
export function docLook(doc: unknown): DocLook {
  const o = (doc && typeof doc === 'object' ? doc : {}) as Record<string, unknown>;
  return {
    full: o.full === true,
    small: o.small === true,
    font: FONTS.includes(o.font as DocFont) ? (o.font as DocFont) : 'sans',
  };
}

/** The marker as it is stored: `page: true`, the old paper size if there was one, and only the choices that differ from the default. */
export const MAX_PAGE_PROPS = 30;

/** A page property's name: one line, at most 40 characters, nothing that could pass for markup. */
export const cleanPropName = (v: unknown): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>"'`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) : '');

/** Stored page properties, repaired: a clean name, a value that is text, a finite number, true, or a short list of texts. */
export function cleanPageProps(raw: unknown): Record<string, PropValue> {
  const out: Record<string, PropValue> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const name = cleanPropName(k);
    if (!name || name === '__proto__' || Object.keys(out).length >= MAX_PAGE_PROPS || Object.keys(out).some((x) => x.toLowerCase() === name.toLowerCase())) continue;
    if (typeof v === 'string') out[name] = v.slice(0, 500); // an empty text is kept: it is a property that has been named and not filled in yet
    else if (typeof v === 'number' && Number.isFinite(v)) out[name] = v;
    else if (v === true) out[name] = true;
    else if (Array.isArray(v)) {
      const list = v.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, 20).map((x) => x.slice(0, 100));
      if (list.length) out[name] = list;
    }
  }
  return out;
}

export function cleanDocMeta(doc: unknown): DocMeta | null {
  if (!doc || typeof doc !== 'object' || (doc as { page?: unknown }).page !== true) return null;
  const o = doc as Record<string, unknown>;
  const out: DocMeta = { page: true };
  if (o.size === 'letter' || o.size === 'a4') out.size = o.size;
  const look = docLook(o);
  if (look.full) out.full = true;
  if (look.small) out.small = true;
  if (look.font !== 'sans') out.font = look.font;
  const db = cleanDatabase(o.db);
  if (o.db && db) out.db = db;
  const row = cleanRow(o.row, null);
  if (row) out.row = row;
  if (o.locked === true) out.locked = true;
  if (isSafeId(o.parent)) out.parent = o.parent;
  if (o.synced && typeof o.synced === 'object') {
    const synced: Record<string, string> = {};
    for (const [k, v] of Object.entries(o.synced as Record<string, unknown>).slice(0, 50)) if (isSafeId(k) && typeof v === 'string') synced[k] = v.slice(0, 200000);
    if (Object.keys(synced).length) out.synced = synced;
  }
  if (Array.isArray(o.aliases)) {
    const seen = new Set<string>();
    const aliases: string[] = [];
    for (const a of o.aliases) {
      const t = typeof a === 'string' ? a.trim().replace(/\s+/g, ' ').slice(0, 120) : '';
      if (t && !/[\[\]|\n]/.test(t) && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); aliases.push(t); }
    }
    if (aliases.length) out.aliases = aliases.slice(0, 10);
  }
  const props = cleanPageProps(o.props);
  if (Object.keys(props).length) out.props = props;
  return out;
}

/** The marker with some of the look changed. */
export function withLook(doc: DocMeta, change: Partial<DocLook>): DocMeta {
  const look = { ...docLook(doc), ...change };
  return cleanDocMeta({ ...doc, full: look.full, small: look.small, font: look.font }) ?? { page: true };
}
