/**
 * A database over existing pages (like an Obsidian "Base"): `DatabaseDef.source.q` is a search in the words of the search box, and the
 * rows are the pages it matches. A row's value for a property is that page's property of the same name (`DocMeta.props`), or, for
 * these names, something the app knows about the page: Created, Edited, Group, Words, Kind.
 */
import type { DatabaseDef, Group, Page, PropDef, PropValue } from '../../types';
import { matchingIds, kindOfPage } from '../queryRun';
import { groupPathOf } from '../quickSearch';
import { isTemplate } from '../pages';
import { pageText } from '../pageText';
import { docBlock } from './app';
import { cleanValue, databaseOf, type Row } from './database';

export const VIRTUAL_PROPS = ['created', 'edited', 'group', 'words', 'kind'] as const;
export const isVirtualProp = (name: string): boolean => (VIRTUAL_PROPS as readonly string[]).includes(name.trim().toLowerCase());

const day = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** The page's own value for a property: a built-in one, or a property it carries. */
export function pageValue(page: Page, groups: readonly Group[], prop: PropDef): PropValue | undefined {
  const name = prop.name.trim().toLowerCase();
  let raw: unknown;
  switch (name) {
    case 'created': raw = day(page.created); break;
    case 'edited': raw = day(page.updated); break;
    case 'group': raw = groupPathOf(page, groups).split(' / ').join(' / ') || undefined; break;
    case 'words': raw = pageText(page).split(/\s+/).filter(Boolean).length; break;
    case 'kind': raw = kindOfPage(page); break;
    default: {
      const props = docBlock(page.blocks)?.doc?.props ?? {};
      const key = Object.keys(props).find((k) => k.toLowerCase() === name);
      raw = key === undefined ? undefined : props[key];
    }
  }
  // A property typed as select/multi holds option ids in an ordinary database; here the page's own words are matched to an option by name.
  if ((prop.type === 'select' || prop.type === 'multi') && raw !== undefined) {
    const names = (Array.isArray(raw) ? raw : [raw]).map((x) => String(x).toLowerCase());
    const ids = (prop.options ?? []).filter((o) => names.includes(o.name.toLowerCase())).map((o) => o.id);
    return prop.type === 'select' ? cleanValue(prop, ids[0]) : cleanValue(prop, ids);
  }
  return cleanValue(prop, raw);
}

/** The rows of a database over pages: the pages its search matches (never the database itself, a template or a row of another database). */
export function sourceRows(pages: Record<string, Page>, groups: readonly Group[], dbId: string, db: DatabaseDef): Row[] {
  if (!db.source?.q) return [];
  const list = Object.values(pages).filter((p) => p.id !== dbId && !isTemplate(p) && !p.archived && !databaseOf(p));
  const ids = matchingIds(list, groups, db.source.q, kindOfPage);
  const out: Row[] = [];
  for (const p of list) {
    if (!ids.has(p.id)) continue;
    const v: Record<string, PropValue> = {};
    for (const prop of db.props) {
      if (prop.type === 'formula' || prop.type === 'rollup') continue;
      const x = pageValue(p, groups, prop);
      if (x !== undefined) v[prop.id] = x;
    }
    out.push({ id: p.id, title: p.title, v, created: p.created, updated: p.updated });
  }
  return out.sort((a, b) => b.updated - a.updated || a.id.localeCompare(b.id)).slice(0, 2000);
}

/** The starting properties of a database over pages. */
export function sourceDatabase(q: string): DatabaseDef {
  return {
    props: [
      { id: 'p1', name: 'Created', type: 'date' },
      { id: 'p2', name: 'Edited', type: 'date' },
      { id: 'p3', name: 'Group', type: 'text' },
      { id: 'p4', name: 'Words', type: 'number' },
    ],
    views: [{ id: 'v1', name: 'Table', kind: 'table', filters: [], sorts: [{ prop: 'p2', desc: true }] }],
    source: { q },
  };
}
