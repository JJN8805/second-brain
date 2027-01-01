/**
 * The words of a [[link]], and what can be done with them (pure, no store): reading `[[Page#Heading|shown as]]`, finding a page by
 * title or alias, renaming a page without breaking the links to it, and finding places where a page's name is written without a link.
 * Links are plain text in a page, so everything here works on strings and on the stored page JSON.
 */
import type { Page } from '../types';
import { isArchived, kindOf } from './pages';

/** What a link's inside means. `#Heading` or `#^boxid` picks a place in the page; `|words` is how the link reads. */
export interface LinkTarget {
  title: string;
  heading?: string;
  /** The id of a box on the page (written `#^id`). */
  block?: string;
  alias?: string;
}

const SAFE = /^[A-Za-z0-9_-]{1,64}$/;

/** Splits "Title#Heading|alias". A title that itself contains # or | is handled by `resolveWiki`, which tries the whole text first. */
export function parseLinkTarget(raw: string): LinkTarget {
  let rest = raw.trim();
  let alias: string | undefined;
  const bar = rest.indexOf('|');
  if (bar >= 0) {
    alias = rest.slice(bar + 1).trim() || undefined;
    rest = rest.slice(0, bar).trim();
  }
  const hash = rest.indexOf('#');
  if (hash < 0) return { title: rest, ...(alias ? { alias } : {}) };
  const title = rest.slice(0, hash).trim();
  const frag = rest.slice(hash + 1).trim();
  const out: LinkTarget = { title };
  if (frag.startsWith('^')) {
    if (SAFE.test(frag.slice(1))) out.block = frag.slice(1);
  } else if (frag) out.heading = frag;
  if (alias) out.alias = alias;
  return out;
}

/** The text of a link to a page (and a place in it), safe to write: brackets and line breaks would end it early. */
export function formatLink(title: string, place?: { heading?: string; block?: string }, alias?: string): string {
  const clean = (s: string) => s.replace(/[\[\]\n|]/g, ' ').replace(/\s+/g, ' ').trim();
  const frag = place?.block ? `#^${place.block}` : place?.heading ? `#${clean(place.heading).replace(/#/g, '')}` : '';
  return `[[${clean(title)}${frag}${alias ? `|${clean(alias)}` : ''}]]`;
}

/** The other names a page answers to (kept on script pages and databases). */
export function aliasesOf(page: Pick<Page, 'blocks'> | undefined): string[] {
  const note = page?.blocks.find((b) => b.type === 'note' && b.doc?.page === true);
  return note && note.type === 'note' ? (note.doc?.aliases ?? []) : [];
}

export const normName = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** Every name a page answers to, lower-cased: its title first, then its aliases. */
export const namesOf = (p: Page): string[] => [p.title, ...aliasesOf(p)].map(normName).filter(Boolean);

/** Which page each name means. A title beats an alias; between equals the oldest page wins (as it always has). */
export function nameIndex(pages: readonly Page[]): Map<string, Page> {
  const out = new Map<string, Page>();
  const older = (a: Page, b: Page) => a.created < b.created || (a.created === b.created && a.id < b.id);
  const put = (name: string, p: Page, strong: boolean, strongSet: Set<string>) => {
    if (!name) return;
    const have = out.get(name);
    const haveStrong = strongSet.has(name);
    if (!have || (strong && !haveStrong) || (strong === haveStrong && older(p, have))) {
      out.set(name, p);
      if (strong) strongSet.add(name);
    }
  };
  const strongSet = new Set<string>();
  for (const p of pages) put(normName(p.title), p, true, strongSet);
  for (const p of pages) for (const a of aliasesOf(p)) put(normName(a), p, false, strongSet);
  return out;
}

export interface Wiki extends LinkTarget {
  page: Page | null;
}

/** What a link's inside leads to. The whole text is tried as a name first, so a page called "C# notes" still works. */
export function resolveWiki(raw: string, index: Map<string, Page>): Wiki {
  const whole = index.get(normName(raw));
  if (whole) return { title: raw.trim(), page: whole };
  const t = parseLinkTarget(raw);
  return { ...t, page: index.get(normName(t.title)) ?? null };
}

/* ---------------- renaming ---------------- */

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** `[[from]]`, `[[from#Heading]]` and `[[from|words]]` in a text, written for the new title. Other links are left alone. */
export function renameInText(text: string, from: string, to: string): string {
  const f = from.trim().replace(/\s+/g, ' ');
  if (!f || !text.includes('[[')) return text;
  const re = new RegExp(`\\[\\[(\\s*)${escapeRe(f).replace(/ /g, '\\s+')}(\\s*)((?:[#|][^\\[\\]\\n]*)?)\\]\\]`, 'gi');
  return text.replace(re, (_m, a: string, b: string, rest: string) => `[[${a}${to}${b}${rest}]]`);
}

/** The same inside a page's stored JSON: every string that holds the link is rewritten (text may be HTML, where & and < are escaped). Returns the same object when nothing changed. */
export function renameLinksIn<T>(value: T, from: string, to: string): T {
  const fromHtml = escapeHtml(from);
  const toHtml = escapeHtml(to);
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') {
      if (!v.includes('[[')) return v;
      let s = renameInText(v, from, to);
      if (fromHtml !== from) s = renameInText(s, fromHtml, toHtml);
      return s;
    }
    if (Array.isArray(v)) {
      let changed = false;
      const next = v.map((x) => {
        const y = walk(x);
        if (y !== x) changed = true;
        return y;
      });
      return changed ? next : v;
    }
    if (v && typeof v === 'object') {
      let changed = false;
      const next: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
        const y = walk(x);
        if (y !== x) changed = true;
        next[k] = y;
      }
      return changed ? next : v;
    }
    return v;
  };
  return walk(value) as T;
}

/** A title that can safely be written inside a link: no brackets, bars or line breaks, and something left. */
export const linkSafeTitle = (t: string): string | null => {
  const s = t.trim().replace(/\s+/g, ' ');
  return s && !/[\[\]|\n]/.test(s) ? s : null;
};

/* ---------------- unlinked mentions ---------------- */

export interface Mention {
  pageId: string;
  pageTitle: string;
  blockId: string;
  /** The name as it is written there. */
  matched: string;
  /** A few words around it. */
  snippet: string;
}

const tagless = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const WORD = '[\\p{L}\\p{N}_]';

/** Where `name` is written plainly (whole word, any case) in some text, ignoring what is already inside a [[link]]. */
export function findPlain(text: string, name: string): { index: number; matched: string } | null {
  const n = name.trim();
  if (n.length < 3) return null;
  const re = new RegExp(`(?<!${WORD})${escapeRe(n).replace(/\s+/g, '\\s+')}(?!${WORD})`, 'giu');
  const inside: [number, number][] = [];
  for (const m of text.matchAll(/\[\[[^\[\]\n]*\]\]/g)) inside.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0;
    if (!inside.some(([a, b]) => at >= a && at < b)) return { index: at, matched: m[0] };
  }
  return null;
}

const plainCache = new WeakMap<readonly unknown[], { id: string; text: string }[]>();
function noteTexts(p: Page): { id: string; text: string }[] {
  let t = plainCache.get(p.blocks);
  if (!t) {
    t = [];
    for (const b of p.blocks) if (b.type === 'note' && b.style !== 'code' && b.html) t.push({ id: b.id, text: tagless(b.html).replace(/\s+/g, ' ').trim() });
    plainCache.set(p.blocks, t);
  }
  return t;
}

/** Places in other pages' text boxes that write this page's title (or an alias) without linking it. At most `limit`, one per box. */
export function unlinkedMentions(pageId: string, pages: Record<string, Page>, limit = 30): Mention[] {
  const me = pages[pageId];
  if (!me || kindOf(me) !== 'page') return [];
  const names = [me.title, ...aliasesOf(me)].map((s) => s.trim()).filter((s) => s.length >= 3);
  if (!names.length) return [];
  const out: Mention[] = [];
  for (const p of Object.values(pages)) {
    if (p.id === pageId || kindOf(p) !== 'page' || isArchived(p) || p.dailyDate) continue;
    for (const { id, text } of noteTexts(p)) {
      for (const name of names) {
        const hit = findPlain(text, name);
        if (!hit) continue;
        const from = Math.max(0, hit.index - 30);
        out.push({ pageId: p.id, pageTitle: p.title || 'Untitled', blockId: id, matched: hit.matched, snippet: `${from > 0 ? '…' : ''}${text.slice(from, hit.index + hit.matched.length + 40)}${hit.index + hit.matched.length + 40 < text.length ? '…' : ''}` });
        break;
      }
      if (out.length >= limit) return out;
    }
  }
  return out.sort((a, b) => a.pageTitle.localeCompare(b.pageTitle));
}

/** The note's HTML with the first plain write-up of `name` turned into a link to `title` (the words stay as they were written). Same string when there is none. */
export function linkFirstMention(html: string, name: string, title: string): string {
  const parts = html.split(/(<[^>]*>)/);
  const nameHtml = escapeHtml(name.trim());
  for (let i = 0; i < parts.length; i += 2) {
    const seg = parts[i];
    if (!seg) continue;
    const hit = findPlain(seg, nameHtml) ?? (nameHtml !== name.trim() ? findPlain(seg, name.trim()) : null);
    if (!hit) continue;
    const safe = linkSafeTitle(title);
    if (!safe) return html;
    const shown = hit.matched;
    const same = normName(shown) === normName(safe) && shown === safe;
    const link = same ? `[[${safe}]]` : `[[${safe}|${shown}]]`;
    parts[i] = seg.slice(0, hit.index) + link + seg.slice(hit.index + shown.length);
    return parts.join('');
  }
  return html;
}
