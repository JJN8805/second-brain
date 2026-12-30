/** Runs a typed search (the same words the palette understands) over pages: used by the live query block of a script page. */
import type { Group, Page } from '../types';
import { pageApp } from './office/app';
import { isRowPage } from './office/database';
import { filterPages, groupPathOf, quickSearch, splitFilters, type PageKind } from './quickSearch';

export const MAX_QUERY_RESULTS = 50;
export const MAX_QUERY_LENGTH = 200;

/** A stored query, cut to a safe length with control characters removed. */
export const cleanQuery = (q: unknown): string => (typeof q === 'string' ? q.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, MAX_QUERY_LENGTH) : '');

/** The pages that answer `q` (best first for words, newest first otherwise), without `exceptId` (the page showing the query). */
export function matchingIds(pages: readonly Page[], groups: readonly Group[], q: string, kindOf: (p: Page) => PageKind, now: number = Date.now()): Set<string> {
  const clean = cleanQuery(q);
  if (!clean) return new Set();
  const { text, filter } = splitFilters(clean, now);
  const pool = filterPages(pages, filter, kindOf, (p) => groupPathOf(p, groups));
  return new Set((text ? quickSearch(pool, text, 100_000).map((h) => h.page) : pool).map((p) => p.id));
}

export function runQuery(pages: readonly Page[], groups: readonly Group[], q: string, kindOf: (p: Page) => PageKind, exceptId = '', now: number = Date.now()): Page[] {
  const clean = cleanQuery(q);
  if (!clean) return [];
  const { text, filter } = splitFilters(clean, now);
  const pool = filterPages(pages.filter((p) => p.id !== exceptId), filter, kindOf, (p) => groupPathOf(p, groups));
  const found = text ? quickSearch(pool, text, MAX_QUERY_RESULTS).map((h) => h.page) : [...pool].sort((a, b) => b.updated - a.updated);
  return found.slice(0, MAX_QUERY_RESULTS);
}

/** What a page is, for the `is:` filters. */
export const kindOfPage = (p: Page): PageKind => (isRowPage(p) ? 'row' : pageApp(p) === 'database' ? 'database' : pageApp(p) === 'sheet' ? 'sheet' : pageApp(p) ? 'script' : 'page');
