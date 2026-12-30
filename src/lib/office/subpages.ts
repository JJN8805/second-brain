/**
 * Pages inside pages (pure). A script page can hold a sub-page row (`data-subpage="<id>"` in its text); the sub-page says who its
 * parent is (`doc.parent`). Both must agree before a page counts as nested, so a page whose row was deleted from the parent simply
 * appears in the library again instead of being lost.
 */
import type { Page } from '../../types';
import { docBlock } from './app';
import { subpageIdsInHtml } from './notionInline';

export const parentIdOf = (p: Pick<Page, 'blocks'> | undefined | null): string | null => (p ? docBlock(p.blocks)?.doc?.parent ?? null : null);

const htmlOf = (p: Pick<Page, 'blocks'> | undefined): string => (p ? docBlock(p.blocks)?.html ?? '' : '');

/** The sub-pages of a page, in the order their rows appear in it. */
export function childrenOf(pages: Record<string, Page>, parentId: string): Page[] {
  return subpageIdsInHtml(htmlOf(pages[parentId]))
    .map((id) => pages[id])
    .filter((c): c is Page => !!c && parentIdOf(c) === parentId);
}

/** Whether the page is shown inside another page (its parent is here, has its row, and it is not the page itself). */
export function isNested(p: Page, pages: Record<string, Page>): boolean {
  const parent = parentIdOf(p);
  if (!parent || parent === p.id || !pages[parent]) return false;
  return subpageIdsInHtml(htmlOf(pages[parent])).includes(p.id);
}

/** The pages above this one, nearest last; stops at a cycle or a missing parent. */
export function ancestorsOf(pages: Record<string, Page>, id: string): Page[] {
  const out: Page[] = [];
  const seen = new Set<string>([id]);
  let cur = pages[id];
  while (cur) {
    const parent = parentIdOf(cur);
    if (!parent || seen.has(parent) || !pages[parent] || !isNested(cur, pages)) break;
    seen.add(parent);
    out.unshift(pages[parent]);
    cur = pages[parent];
  }
  return out;
}

/* ---------------- changing where a page sits ---------------- */

const esc = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, '');

/** The page's text with a sub-page row for `id` added at the end (unchanged when there is one already). */
export const withSubpageRow = (html: string, id: string): string =>
  subpageIdsInHtml(html).includes(id) ? html : `${html}<div data-subpage="${esc(id)}"></div>`;

/** The page's text without the sub-page row for `id`. */
export const withoutSubpageRow = (html: string, id: string): string =>
  html.replace(new RegExp(`<div[^>]*data-subpage="${esc(id)}"[^>]*>[\\s\\S]*?</div>`, 'g'), '');

/** Every page below `id` (children, their children…), without looping. */
export function descendantsOf(pages: Record<string, Page>, id: string, limit = 500): Page[] {
  const out: Page[] = [];
  const seen = new Set<string>([id]);
  const queue = [id];
  while (queue.length && out.length < limit) {
    for (const c of childrenOf(pages, queue.shift()!)) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      out.push(c);
      queue.push(c.id);
    }
  }
  return out;
}

/** Whether `child` may be put under `parent`: both are different pages, and `parent` is not already below `child`. */
export const canNest = (pages: Record<string, Page>, child: string, parent: string): boolean =>
  child !== parent && !!pages[child] && !!pages[parent] && !descendantsOf(pages, child).some((d) => d.id === parent);
