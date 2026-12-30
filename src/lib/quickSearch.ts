/**
 * "Find anything" (pure): the search behind Ctrl+K. It looks at a page's title, and every word on it, forgives a typo or two,
 * and says where it found the words. Every word typed must be found somewhere on the page; a title match counts for more than a word
 * buried in the text.
 */
import { aliasesOf } from './linkSyntax';
import type { Group, Page } from '../types';
import { fuzzyScore } from './fuzzy';
import { hasFilters, parseQuery, searchPages } from './search';
import { blockPlainText } from './pageText';

export interface Hit {
  page: Page;
  /** A few words around where it was found, when the title alone does not explain the match. */
  snippet: string | null;
  score: number;
}

interface Indexed {
  title: string;
  titleWords: string[];
  text: string;
  lower: string;
  words: string[];
}

const splitWords = (s: string): string[] => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

// Pages are replaced, never changed in place, so a page object's words only need working out once.
const cache = new WeakMap<Page, Indexed>();

function indexOf(p: Page): Indexed {
  let x = cache.get(p);
  if (!x) {
    const title = [p.title || 'Untitled', ...aliasesOf(p)].join(' · ').toLowerCase(); // other names (aliases) count as part of the title
    const text = p.blocks.map(blockPlainText).filter(Boolean).join(' · ').replace(/\s+/g, ' ');
    const lower = text.toLowerCase();
    x = { title, titleWords: splitWords(title), text, lower, words: [...new Set(splitWords(lower))] };
    cache.set(p, x);
  }
  return x;
}

/** How many single-letter slips (wrong, missing, extra or swapped letters) turn `a` into `b`, giving up beyond `max`. */
export function typos(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2] + 1);
      row.push(d);
      best = Math.min(best, d);
    }
    if (best > max) return max + 1;
    before = prev;
    prev = row;
  }
  return prev[b.length];
}

/** Short words must be right (a slip would match half the language); from 4 letters one slip is forgiven, from 8 two. */
const allowed = (word: string) => (word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0);

/** The word in `words` that the typed one was probably meant to be (also when it is still being typed), or null. */
export function closeWord(typed: string, words: readonly string[]): string | null {
  const max = allowed(typed);
  if (!max) return null;
  for (const w of words) {
    if (typos(typed, w, max) <= max) return w;
    if (w.length > typed.length && typos(typed, w.slice(0, typed.length), max) <= max) return w;
  }
  return null;
}

// Only a little before the word: a phone shows about thirty characters of this line, and the word found has to be among them.
const SNIPPET_BEFORE = 14;
const SNIPPET_AFTER = 52;

function snippetAround(text: string, at: number): string {
  let from = Math.max(0, at - SNIPPET_BEFORE);
  // Start at a whole word rather than in the middle of one.
  const space = from > 0 ? text.indexOf(' ', from - 1) : -1;
  if (space >= 0 && space < at) from = space + 1;
  const to = Math.min(text.length, at + SNIPPET_AFTER);
  return `${from > 0 ? '…' : ''}${text.slice(from, to).trim()}${to < text.length ? '…' : ''}`;
}

/**
 * The pages that match what was typed, best first. With nothing typed, nothing is returned
 * (the caller shows recent pages instead).
 */
export function quickSearch(pages: readonly Page[], query: string, limit = 30): Hit[] {
  const typed = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!typed.length) return [];
  const hits: Hit[] = [];
  for (const page of pages) {
    const x = indexOf(page);
    let score = 0;
    let where: number | null = null;
    const all = typed.every((word) => {
      if (x.title.includes(word)) {
        score += x.title.startsWith(word) ? 130 : 100;
        return true;
      }
      const at = x.lower.indexOf(word);
      if (at >= 0) {
        score += 40;
        where ??= at;
        return true;
      }
      if (closeWord(word, x.titleWords)) {
        score += 55;
        return true;
      }
      const near = closeWord(word, x.words);
      if (near) {
        score += 15;
        where ??= x.lower.indexOf(near);
        return true;
      }
      return false;
    });
    if (all) hits.push({ page, score, snippet: where === null ? null : snippetAround(x.text, where) });
    else if (typed.length === 1) {
      // Initials and skipped letters in a title still work ("hp" finds "Holiday plans"), ranked below any real match.
      const f = fuzzyScore(typed[0], x.title);
      if (f >= 0) hits.push({ page, score: Math.min(10, f / 10), snippet: null });
    }
  }
  return hits.sort((a, b) => b.score - a.score || b.page.updated - a.page.updated).slice(0, limit);
}

/**
 * The library's search box: the exact matches it always gave (with its `has:` and date filters), and when there are none and the
 * words are plain, the nearest ones, so a typo does not look like a lost note.
 */
export function forgivingSearch(pages: Page[], query: string, groups: Group[] = []): Page[] {
  const exact = searchPages(pages, query, groups);
  if (exact.length || hasFilters(parseQuery(query)) || query.includes('"')) return exact;
  return quickSearch(pages, query).map((h) => h.page);
}

/** Whether an action's name answers what was typed: every typed word starts one of its words ("new pa" → "New page"). */
export function actionMatches(label: string, query: string): boolean {
  const typed = splitWords(query.toLowerCase());
  const words = splitWords(label.toLowerCase());
  return typed.length > 0 && typed.join('').length >= 2 && typed.every((t) => words.some((w) => w.startsWith(t)));
}

/* ---------------- filters typed in the search box ---------------- */

export type PageKind = 'script' | 'database' | 'row' | 'sheet' | 'page';
export interface QuickFilter {
  kinds: PageKind[];
  /** Only pages edited at or after this time (ms), or null. */
  since: number | null;
  /** `-word`: pages whose title or words contain none of these. */
  exclude: string[];
  /** `"a phrase"`: the exact words, in a row, in the title or text. */
  phrases: string[];
  /** `path:Name`: pages in a group whose name (or any group above it) contains this. */
  paths: string[];
  /** `/pattern/`: a regular expression over the title and text (at most 200 characters; an invalid one is ignored). */
  regex: RegExp | null;
}

const KIND_WORDS: Record<string, PageKind> = { script: 'script', doc: 'script', document: 'script', database: 'database', db: 'database', row: 'row', sheet: 'sheet', spreadsheet: 'sheet', page: 'page', canvas: 'page' };

/** Words and "quoted phrases" (also after a `key:`), as typed. */
const tokens = (q: string): string[] => q.match(/(?:[^\s"]+:)?"[^"]*"|\/[^/\s][^/]*\/i?(?=\s|$)|\S+/g) ?? [];
const unquote = (s: string) => s.replace(/^"|"$/g, '');

/**
 * Splits the typed words into filters and the rest: `is:script|database|sheet|row|page`, `edited:today|week|month`, `-word` (leave out),
 * `"exact phrase"`, `path:Group` (or `path:"My group"`) and `/regex/`. Anything else, including a filter word it does not know, stays in
 * the text, so ordinary searches never change.
 */
export function splitFilters(query: string, now: number = Date.now()): { text: string; filter: QuickFilter } {
  const filter: QuickFilter = { kinds: [], since: null, exclude: [], phrases: [], paths: [], regex: null };
  const rest: string[] = [];
  for (const w of tokens(query.trim())) {
    const m = /^(is|type|edited):(\w+)$/i.exec(w);
    const v = m?.[2].toLowerCase() ?? '';
    const path = /^(?:path|in):(.+)$/i.exec(w);
    if (m && m[1].toLowerCase() !== 'edited' && KIND_WORDS[v]) filter.kinds.push(KIND_WORDS[v]);
    else if (m && m[1].toLowerCase() === 'edited' && ['today', 'week', 'month'].includes(v)) filter.since = now - { today: 1, week: 7, month: 30 }[v as 'today' | 'week' | 'month']! * 86400000;
    else if (path && unquote(path[1]).trim()) filter.paths.push(unquote(path[1]).trim().toLowerCase());
    else if (/^-[^\s-]\S*$/.test(w) && w.length > 2) filter.exclude.push(w.slice(1).toLowerCase());
    else if (/^"[^"]+"$/.test(w)) filter.phrases.push(unquote(w).trim().toLowerCase());
    else if (/^\/.{1,200}\/i?$/.test(w) && !filter.regex) {
      try {
        filter.regex = new RegExp(w.slice(1, w.lastIndexOf('/')), w.endsWith('/i') ? 'iu' : 'u');
      } catch {
        rest.push(w); // not a valid pattern: it is just text
      }
    } else rest.push(w);
  }
  return { text: rest.join(' '), filter };
}

export const hasQuickFilter = (f: QuickFilter): boolean =>
  f.kinds.length > 0 || f.since !== null || f.exclude.length > 0 || f.phrases.length > 0 || f.paths.length > 0 || f.regex !== null;

/** The names of a page's group and every group above it, as one lower-case line ("work / projects"). */
export function groupPathOf(p: { groupId: string | null }, groups: readonly Group[]): string {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const names: string[] = [];
  let g = p.groupId ? byId.get(p.groupId) : undefined;
  for (let n = 0; g && n < 20; n++) {
    names.unshift(g.name.toLowerCase());
    g = g.parentId ? byId.get(g.parentId) : undefined;
  }
  return names.join(' / ');
}

/** The pages that pass the filters (all of them when there are none). `kindOf` says what a page is; `pathOf` the group line of a page. */
export function filterPages<T extends Page>(pages: readonly T[], f: QuickFilter, kindOf: (p: T) => PageKind, pathOf: (p: T) => string = () => ''): T[] {
  if (!hasQuickFilter(f)) return [...pages];
  return pages.filter((p) => {
    if (f.kinds.length && !f.kinds.includes(kindOf(p))) return false;
    if (f.since !== null && p.updated < f.since) return false;
    if (f.paths.length) {
      const path = pathOf(p);
      if (!f.paths.every((x) => path.includes(x))) return false;
    }
    if (!f.exclude.length && !f.phrases.length && !f.regex) return true;
    const x = indexOf(p);
    const hay = `${x.title}\n${x.lower}`;
    if (f.exclude.some((w) => hay.includes(w))) return false;
    if (f.phrases.some((w) => !hay.includes(w))) return false;
    if (f.regex && !f.regex.test(`${p.title}\n${x.text.slice(0, 20000)}`)) return false;
    return true;
  });
}
