/**
 * Databases (pure), modelled on Notion's. A database is an ordinary script page whose text box carries `doc.db` (the properties and
 * views); each of its rows is another script page whose text box carries `doc.row` (`db` = the database page, `v` = the values). So
 * rows are real pages (they open, link, search, sync and back up like any page) and nothing needs a new column or table; an older app
 * version ignores the markers and shows plain pages.
 *
 * Everything here is repaired at the boundary (`cleanDatabase`, `cleanRow`): a stored value of the wrong kind is dropped, never trusted.
 */
import type { DatabaseDef, DbFilter, DbSort, FilterOp, Page, PropDef, PropType, PropValue, RollupFn, RowMeta, SelectOption, ViewDef, ViewKind } from '../../types';
import { err, evaluate, isErr, parseFormula, type Val } from './formula';
import { docBlock } from './app';

export const PROP_TYPES: readonly PropType[] = ['text', 'number', 'select', 'multi', 'date', 'checkbox', 'url', 'relation', 'rollup', 'formula', 'ai'];
export const PROP_LABEL: Record<PropType, string> = {
  text: 'Text', number: 'Number', select: 'Select', multi: 'Multi-select', date: 'Date', checkbox: 'Checkbox', url: 'URL',
  relation: 'Relation', rollup: 'Rollup', formula: 'Formula', ai: 'AI autofill',
};
export const VIEW_KINDS: readonly ViewKind[] = ['table', 'board', 'list', 'calendar', 'gallery'];
export const VIEW_LABEL: Record<ViewKind, string> = { table: 'Table', board: 'Board', list: 'List', calendar: 'Calendar', gallery: 'Gallery' };
export const OPTION_COLORS = ['#e3e2e0', '#e8deee', '#ffe2dd', '#fdecc8', '#dbeddb', '#d3e5ef', '#f5e0e9', '#eee0da'] as const;
export const ROLLUP_FNS: readonly RollupFn[] = ['count', 'sum', 'avg', 'min', 'max', 'checked'];
export const ROLLUP_LABEL: Record<RollupFn, string> = { count: 'Count', sum: 'Sum', avg: 'Average', min: 'Minimum', max: 'Maximum', checked: 'Percent checked' };
export const MAX_PROPS = 60;
export const MAX_VIEWS = 20;
export const MAX_OPTIONS = 100;
const OPS: readonly FilterOp[] = ['is', 'isnot', 'contains', 'empty', 'notempty', 'gt', 'lt', 'checked', 'unchecked', 'before', 'after'];
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);

/* ---------------- repairing what was stored ---------------- */

function cleanOptions(raw: unknown): SelectOption[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: SelectOption[] = [];
  for (const o of raw.slice(0, MAX_OPTIONS)) {
    if (!o || typeof o !== 'object') continue;
    const r = o as Record<string, unknown>;
    if (!isId(r.id) || seen.has(r.id)) continue;
    seen.add(r.id);
    out.push({ id: r.id, name: str(r.name, 60), color: /^#[0-9a-fA-F]{6}$/.test(str(r.color, 7)) ? str(r.color, 7) : OPTION_COLORS[0] });
  }
  return out;
}

function cleanProp(raw: unknown): PropDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!isId(r.id) || !PROP_TYPES.includes(r.type as PropType)) return null;
  const p: PropDef = { id: r.id, name: str(r.name, 60) || 'Property', type: r.type as PropType };
  if (p.type === 'select' || p.type === 'multi') p.options = cleanOptions(r.options);
  if (p.type === 'relation' && isId(r.target)) p.target = r.target;
  if (p.type === 'rollup') {
    if (isId(r.rel)) p.rel = r.rel;
    p.of = isId(r.of) ? r.of : '';
    p.fn = ROLLUP_FNS.includes(r.fn as RollupFn) ? (r.fn as RollupFn) : 'count';
  }
  if (p.type === 'formula') p.formula = str(r.formula, 500);
  if (p.type === 'ai') p.prompt = str(r.prompt, 500);
  return p;
}

function cleanFilter(raw: unknown): DbFilter | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const prop = r.prop === 'title' ? 'title' : isId(r.prop) ? r.prop : null;
  if (!prop || !OPS.includes(r.op as FilterOp)) return null;
  const f: DbFilter = { prop, op: r.op as FilterOp };
  const v = str(r.value, 200);
  if (v) f.value = v;
  return f;
}

function cleanSort(raw: unknown): DbSort | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const prop = r.prop === 'title' ? 'title' : isId(r.prop) ? r.prop : null;
  return prop ? (r.desc === true ? { prop, desc: true } : { prop }) : null;
}

function cleanView(raw: unknown): ViewDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!isId(r.id) || !VIEW_KINDS.includes(r.kind as ViewKind)) return null;
  const v: ViewDef = {
    id: r.id,
    name: str(r.name, 60) || VIEW_LABEL[r.kind as ViewKind],
    kind: r.kind as ViewKind,
    filters: (Array.isArray(r.filters) ? r.filters : []).slice(0, 20).map(cleanFilter).filter((x): x is DbFilter => !!x),
    sorts: (Array.isArray(r.sorts) ? r.sorts : []).slice(0, 5).map(cleanSort).filter((x): x is DbSort => !!x),
  };
  if (isId(r.group)) v.group = r.group;
  if (isId(r.date)) v.date = r.date;
  const hide = (Array.isArray(r.hide) ? r.hide : []).filter(isId).slice(0, MAX_PROPS);
  if (hide.length) v.hide = hide;
  return v;
}

/** The stored definition, repaired; null when `raw` is not one. A database always has at least one view. */
export function cleanDatabase(raw: unknown): DatabaseDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const seen = new Set<string>();
  const props = (Array.isArray(r.props) ? r.props : []).slice(0, MAX_PROPS).map(cleanProp).filter((p): p is PropDef => !!p && !seen.has(p.id) && !!seen.add(p.id));
  const vseen = new Set<string>();
  let views = (Array.isArray(r.views) ? r.views : []).slice(0, MAX_VIEWS).map(cleanView).filter((v): v is ViewDef => !!v && !vseen.has(v.id) && !!vseen.add(v.id));
  if (!views.length) views = [{ id: 'v1', name: 'Table', kind: 'table', filters: [], sorts: [] }];
  const out: DatabaseDef = { props, views };
  if (r.source && typeof r.source === 'object' && typeof (r.source as { q?: unknown }).q === 'string') {
    const q = ((r.source as { q: string }).q).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200);
    if (q) out.source = { q };
  }
  const templates = (Array.isArray(r.templates) ? r.templates : []).slice(0, 20).flatMap((t) => {
    if (!t || typeof t !== 'object') return [];
    const o = t as Record<string, unknown>;
    if (!isId(o.id)) return [];
    return [{ id: o.id, name: str(o.name, 60) || 'Template', values: cleanValues(o.values, props) }];
  });
  if (templates.length) out.templates = templates;
  const auto = (Array.isArray(r.auto) ? r.auto : []).slice(0, 20).flatMap((a) => {
    if (!a || typeof a !== 'object') return [];
    const o = a as Record<string, unknown>;
    if (!isId(o.id) || !isId(o.when) || !isId(o.then)) return [];
    return [{ id: o.id, when: o.when, becomes: str(o.becomes, 60), then: o.then, set: str(o.set, 200) }];
  });
  if (auto.length) out.auto = auto;
  return out;
}

/** Values for the given properties: each kept only if it is the right kind for its property. */
export function cleanValues(raw: unknown, props: readonly PropDef[]): Record<string, PropValue> {
  const out: Record<string, PropValue> = {};
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  for (const p of props) {
    const v = cleanValue(p, r[p.id]);
    if (v !== undefined) out[p.id] = v;
  }
  return out;
}

/** A value made right for its property, or undefined to drop it. */
export function cleanValue(p: PropDef, v: unknown): PropValue | undefined {
  if (v === null || v === undefined) return undefined;
  switch (p.type) {
    case 'text': case 'url': case 'ai': { const s = str(v, p.type === 'url' ? 2000 : 5000); return s || undefined; }
    case 'number': return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
    case 'checkbox': return v === true ? true : undefined;
    case 'date': return typeof v === 'string' && DATE.test(v) ? v : undefined;
    case 'select': return typeof v === 'string' && (p.options ?? []).some((o) => o.id === v) ? v : undefined;
    case 'multi': {
      const ok = new Set((p.options ?? []).map((o) => o.id));
      const a = Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && ok.has(x)))] : [];
      return a.length ? a : undefined;
    }
    case 'relation': {
      const a = Array.isArray(v) ? [...new Set(v.filter(isId))].slice(0, 200) : [];
      return a.length ? a : undefined;
    }
    default: return undefined; // formula and rollup are worked out, never stored
  }
}

/** A row marker as it is stored; null when there is no database id. */
export function cleanRow(raw: unknown, db: DatabaseDef | null): RowMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!isId(r.db)) return null;
  // Without the database at hand (it is another page) keep what is a plain value; it is repaired against the properties when read.
  const v: Record<string, PropValue> = {};
  const src = r.v && typeof r.v === 'object' ? (r.v as Record<string, unknown>) : {};
  if (db) Object.assign(v, cleanValues(src, db.props));
  else for (const [k, x] of Object.entries(src).slice(0, MAX_PROPS)) if (isId(k) && (typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean' || (Array.isArray(x) && x.every((y) => typeof y === 'string')))) v[k] = x as PropValue;
  return { db: r.db, v };
}

/* ---------------- reading pages ---------------- */

export const databaseOf = (page: Pick<Page, 'blocks'> | undefined | null): DatabaseDef | null => (page ? docBlock(page.blocks)?.doc?.db ?? null : null);
export const rowOf = (page: Pick<Page, 'blocks'> | undefined | null): RowMeta | null => (page ? docBlock(page.blocks)?.doc?.row ?? null : null);
export const isDatabasePage = (page: Pick<Page, 'blocks'> | undefined | null): boolean => !!databaseOf(page);
export const isRowPage = (page: Pick<Page, 'blocks'> | undefined | null): boolean => !!rowOf(page);

/** A row, read for showing: its page id, title and values. */
export interface Row {
  id: string;
  title: string;
  v: Record<string, PropValue>;
  created: number;
  updated: number;
}

/** The rows of database `dbId`, oldest first. */
export function rowsOf(pages: Record<string, Page>, dbId: string): Row[] {
  const db = databaseOf(pages[dbId]);
  if (!db) return [];
  const out: Row[] = [];
  for (const p of Object.values(pages)) {
    const m = rowOf(p);
    if (m && m.db === dbId) out.push({ id: p.id, title: p.title, v: cleanValues(m.v, db.props), created: p.created, updated: p.updated });
  }
  return out.sort((a, b) => a.created - b.created || a.id.localeCompare(b.id));
}

/* ---------------- values ---------------- */

const optionName = (p: PropDef, id: unknown) => (p.options ?? []).find((o) => o.id === id)?.name ?? '';

/** What a rollup / formula can see: the other rows and databases. */
export interface Env {
  pages: Record<string, Page>;
  /** Guards against a rollup that reads itself. */
  depth?: number;
}

/** The value of a property for a row, worked out for formula and rollup ones. */
export function valueOf(db: DatabaseDef, row: Row, prop: PropDef | 'title', env?: Env): PropValue | Val {
  if (prop === 'title') return row.title;
  if (prop.type === 'formula') return formulaValue(db, row, prop, env);
  if (prop.type === 'rollup') return rollupValue(db, row, prop, env);
  return row.v[prop.id] ?? null;
}

/** A formula: `=[Price]*[Qty]`. Names in brackets are this row's properties (the title is `[Name]`/`[Title]`). */
export function formulaValue(db: DatabaseDef, row: Row, prop: PropDef, env?: Env): Val {
  const text = (prop.formula ?? '').trim();
  if (!text.startsWith('=')) return text ? text : null;
  const cols: (PropDef | 'title')[] = ['title', ...db.props];
  const src = text.replace(/\[([^\]]{1,60})\]/g, (_m, name: string) => {
    const i = cols.findIndex((c) => (c === 'title' ? /^(name|title)$/i.test(name) : c.name.toLowerCase() === name.toLowerCase() && c !== prop));
    return i < 0 ? '#REF!' : `${String.fromCharCode(65 + (i % 26))}${Math.floor(i / 26) + 1}`;
  });
  if (src.includes('#REF!')) return err('#REF!');
  const node = parseFormula(src);
  if (isErr(node)) return node;
  const depth = env?.depth ?? 0;
  const cell = (r: number, c: number): Val => {
    const col = cols[r * 26 + c];
    if (!col || col === prop) return null;
    if (depth > 4 && typeof col !== 'string' && (col.type === 'formula' || col.type === 'rollup')) return err('#CIRC!');
    const v = valueOf(db, row, col, env && { ...env, depth: depth + 1 });
    return Array.isArray(v) ? v.length : (v as Val);
  };
  return evaluate(node, { cell, now: () => new Date() });
}

/** A rollup: follow the relation, read one property of each related row, combine. */
export function rollupValue(db: DatabaseDef, row: Row, prop: PropDef, env?: Env): number | string | null {
  const rel = db.props.find((p) => p.id === prop.rel && p.type === 'relation');
  if (!rel || !rel.target || !env || (env.depth ?? 0) > 3) return null;
  const targetDb = databaseOf(env.pages[rel.target]);
  if (!targetDb) return null;
  const ids = new Set(Array.isArray(row.v[rel.id]) ? (row.v[rel.id] as string[]) : []);
  const rows = rowsOf(env.pages, rel.target).filter((r) => ids.has(r.id));
  const tp = prop.of ? targetDb.props.find((p) => p.id === prop.of) : undefined;
  const vals = rows.map((r) => (tp ? valueOf(targetDb, r, tp, { ...env, depth: (env.depth ?? 0) + 1 }) : r.title));
  const nums = vals.filter((v): v is number => typeof v === 'number');
  switch (prop.fn ?? 'count') {
    case 'count': return rows.length;
    case 'sum': return nums.reduce((a, b) => a + b, 0);
    case 'avg': return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
    case 'min': return nums.length ? Math.min(...nums) : null;
    case 'max': return nums.length ? Math.max(...nums) : null;
    case 'checked': return rows.length ? Math.round((vals.filter((v) => v === true).length / rows.length) * 100) : null;
  }
}

/** The words that show a value in a cell. */
export function showValue(prop: PropDef | 'title', v: PropValue | Val | undefined, env?: Env): string {
  if (v === null || v === undefined || v === '') return '';
  if (prop === 'title') return String(v);
  if (isErr(v)) return v.err;
  switch (prop.type) {
    case 'select': return optionName(prop, v);
    case 'multi': return (Array.isArray(v) ? v : []).map((id) => optionName(prop, id)).filter(Boolean).join(', ');
    case 'checkbox': return v === true ? '✓' : '';
    case 'relation': return (Array.isArray(v) ? v : []).map((id) => env?.pages[id as string]?.title || 'Untitled').join(', ');
    case 'number': case 'rollup': return typeof v === 'number' ? String(Number(v.toPrecision(10))) : String(v);
    default: return String(v);
  }
}

/* ---------------- filter, sort, group ---------------- */

const propOf = (db: DatabaseDef, id: string): PropDef | 'title' | undefined => (id === 'title' ? 'title' : db.props.find((p) => p.id === id));

/** The operators that make sense for a property type. */
export function opsFor(p: PropDef | 'title'): FilterOp[] {
  if (p === 'title') return ['contains', 'is', 'isnot', 'empty', 'notempty'];
  switch (p.type) {
    case 'checkbox': return ['checked', 'unchecked'];
    case 'number': case 'rollup': return ['is', 'isnot', 'gt', 'lt', 'empty', 'notempty'];
    case 'date': return ['is', 'before', 'after', 'empty', 'notempty'];
    case 'select': return ['is', 'isnot', 'empty', 'notempty'];
    case 'multi': case 'relation': return ['contains', 'empty', 'notempty'];
    default: return ['contains', 'is', 'isnot', 'empty', 'notempty'];
  }
}

export const OP_LABEL: Record<FilterOp, string> = {
  is: 'is', isnot: 'is not', contains: 'contains', empty: 'is empty', notempty: 'is not empty', gt: '>', lt: '<',
  checked: 'is checked', unchecked: 'is not checked', before: 'is before', after: 'is after',
};
export const needsValue = (op: FilterOp): boolean => !['empty', 'notempty', 'checked', 'unchecked'].includes(op);

/** Whether a row passes one filter. */
export function passes(db: DatabaseDef, row: Row, f: DbFilter, env?: Env): boolean {
  const p = propOf(db, f.prop);
  if (!p) return true;
  const raw = valueOf(db, row, p, env);
  const shown = showValue(p, raw, env).toLowerCase();
  const want = (f.value ?? '').toLowerCase();
  const empty = raw === null || raw === undefined || raw === '' || raw === false || (Array.isArray(raw) && !raw.length);
  switch (f.op) {
    case 'empty': return empty;
    case 'notempty': return !empty;
    case 'checked': return raw === true;
    case 'unchecked': return raw !== true;
    case 'contains': return shown.includes(want) || (Array.isArray(raw) && raw.some((x) => String(x).toLowerCase() === want));
    case 'is': {
      if (p !== 'title' && (p.type === 'select')) return raw === f.value || shown === want;
      if (typeof raw === 'number') return raw === Number(f.value);
      return shown === want;
    }
    case 'isnot': return !passes(db, row, { ...f, op: 'is' }, env);
    case 'gt': return typeof raw === 'number' && raw > Number(f.value);
    case 'lt': return typeof raw === 'number' && raw < Number(f.value);
    case 'before': return typeof raw === 'string' && !!f.value && raw < f.value;
    case 'after': return typeof raw === 'string' && !!f.value && raw > f.value;
  }
}

function sortKey(db: DatabaseDef, row: Row, p: PropDef | 'title', env?: Env): string | number | null {
  const v = valueOf(db, row, p, env);
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (p !== 'title' && p.type === 'select') return optionName(p, v).toLowerCase();
  return showValue(p, v, env).toLowerCase();
}

/** The rows a view shows: filtered, then sorted (empty values last), ties keep the stored order. */
export function viewRows(db: DatabaseDef, rows: readonly Row[], view: ViewDef, env?: Env): Row[] {
  let out = rows.filter((r) => view.filters.every((f) => passes(db, r, f, env)));
  for (const s of [...view.sorts].reverse()) {
    const p = propOf(db, s.prop);
    if (!p) continue;
    const keyed = out.map((r) => ({ r, k: sortKey(db, r, p, env) }));
    keyed.sort((a, b) => {
      if (a.k === null && b.k === null) return 0;
      if (a.k === null) return 1;
      if (b.k === null) return -1;
      const c = typeof a.k === 'number' && typeof b.k === 'number' ? a.k - b.k : String(a.k).localeCompare(String(b.k));
      return s.desc ? -c : c;
    });
    out = keyed.map((x) => x.r);
  }
  return out;
}

export interface Column {
  /** The option id, or '' for rows with no value. */
  id: string;
  name: string;
  color: string;
  rows: Row[];
}

/** Board columns: one per option of the group property, then "No value". */
export function boardColumns(db: DatabaseDef, rows: readonly Row[], groupId: string | undefined): Column[] {
  const p = db.props.find((x) => x.id === groupId && x.type === 'select');
  if (!p) return [{ id: '', name: 'All', color: OPTION_COLORS[0], rows: [...rows] }];
  const cols: Column[] = (p.options ?? []).map((o) => ({ id: o.id, name: o.name, color: o.color, rows: [] }));
  const none: Column = { id: '', name: 'No ' + p.name.toLowerCase(), color: OPTION_COLORS[0], rows: [] };
  for (const r of rows) (cols.find((c) => c.id === r.v[p.id]) ?? none).rows.push(r);
  return [...cols, none];
}

/* ---------------- calendar ---------------- */

export const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

export interface Cell {
  key: string;
  day: number;
  inMonth: boolean;
  rows: Row[];
}

/** The weeks (Monday first) of a month, each day with the rows dated on it. */
export function monthGrid(db: DatabaseDef, rows: readonly Row[], dateProp: string | undefined, year: number, month: number): Cell[][] {
  const by = new Map<string, Row[]>();
  const p = db.props.find((x) => x.id === dateProp && x.type === 'date');
  if (p) for (const r of rows) { const d = r.v[p.id]; if (typeof d === 'string') (by.get(d) ?? by.set(d, []).get(d)!).push(r); }
  const first = new Date(Date.UTC(year, month, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const weeks: Cell[][] = [];
  const start = Date.UTC(year, month, 1 - lead);
  const last = Date.UTC(year, month + 1, 0);
  for (let w = 0; start + w * 7 * 86400000 <= last; w++) {
    const week: Cell[] = [];
    for (let i = 0; i < 7; i++) {
      const t = new Date(start + (w * 7 + i) * 86400000);
      const key = dayKey(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
      week.push({ key, day: t.getUTCDate(), inMonth: t.getUTCMonth() === month, rows: by.get(key) ?? [] });
    }
    weeks.push(week);
  }
  return weeks;
}

/** Rows that have no date for the calendar (they are not on any day). */
export const undated = (db: DatabaseDef, rows: readonly Row[], dateProp: string | undefined): Row[] => {
  const p = db.props.find((x) => x.id === dateProp && x.type === 'date');
  return p ? rows.filter((r) => typeof r.v[p.id] !== 'string') : [...rows];
};

/* ---------------- changing a definition (pure) ---------------- */

export const newKey = (prefix: string, taken: readonly string[]): string => {
  for (let i = 1; ; i++) if (!taken.includes(prefix + i)) return prefix + i;
};

export function blankDatabase(): DatabaseDef {
  return {
    props: [
      { id: 'p1', name: 'Status', type: 'select', options: [
        { id: 'o1', name: 'Not started', color: OPTION_COLORS[0] },
        { id: 'o2', name: 'In progress', color: OPTION_COLORS[5] },
        { id: 'o3', name: 'Done', color: OPTION_COLORS[4] },
      ] },
      { id: 'p2', name: 'Date', type: 'date' },
    ],
    views: [
      { id: 'v1', name: 'Table', kind: 'table', filters: [], sorts: [] },
      { id: 'v2', name: 'Board', kind: 'board', filters: [], sorts: [], group: 'p1' },
      { id: 'v3', name: 'Calendar', kind: 'calendar', filters: [], sorts: [], date: 'p2' },
    ],
  };
}

/** A new property of a type, with sensible defaults. */
export function newProp(db: DatabaseDef, type: PropType, name?: string): PropDef {
  const id = newKey('p', db.props.map((p) => p.id));
  const p: PropDef = { id, name: name || PROP_LABEL[type], type };
  if (type === 'select' || type === 'multi') p.options = [];
  if (type === 'rollup') { p.fn = 'count'; p.of = ''; }
  if (type === 'formula') p.formula = '=';
  return p;
}

/** Removing a property also removes whatever pointed at it (filters, sorts, grouping, hidden marks, rollups, automations). */
export function withoutProp(db: DatabaseDef, id: string): DatabaseDef {
  const views = db.views.map((v) => {
    const n: ViewDef = { ...v, filters: v.filters.filter((f) => f.prop !== id), sorts: v.sorts.filter((s) => s.prop !== id) };
    if (v.group === id) delete n.group; else if (v.group) n.group = v.group;
    if (v.date === id) delete n.date;
    if (v.hide) n.hide = v.hide.filter((h) => h !== id);
    if (!n.hide?.length) delete n.hide;
    return n;
  });
  const props = db.props.filter((p) => p.id !== id).map((p) => (p.type === 'rollup' && (p.rel === id || p.of === id) ? { ...p, rel: p.rel === id ? undefined : p.rel, of: p.of === id ? '' : p.of } : p));
  const out: DatabaseDef = { ...db, props, views };
  if (db.auto) out.auto = db.auto.filter((a) => a.when !== id && a.then !== id);
  if (db.templates) out.templates = db.templates.map((t) => { const v = { ...t.values }; delete v[id]; return { ...t, values: v }; });
  return out;
}

/** Values to start a new row with in a view: what its filters ("is") and board column ask for, so the new row stays in sight. */
export function defaultsFor(db: DatabaseDef, view: ViewDef, column?: string): Record<string, PropValue> {
  const out: Record<string, PropValue> = {};
  for (const f of view.filters) {
    const p = db.props.find((x) => x.id === f.prop);
    if (p && f.op === 'is' && f.value) {
      const v = cleanValue(p, p.type === 'number' ? Number(f.value) : f.value);
      if (v !== undefined) out[p.id] = v;
    }
    if (p && f.op === 'checked') out[p.id] = true;
  }
  if (view.group && column) out[view.group] = column;
  return out;
}

/** The changes automations make when `prop` of a row just became `value` (`today` is the date to use). */
export function runAutomations(db: DatabaseDef, prop: string, value: PropValue | undefined, today: string): Record<string, PropValue> {
  const out: Record<string, PropValue> = {};
  const key = value === true ? 'true' : typeof value === 'string' ? value : '';
  for (const a of db.auto ?? []) {
    if (a.when !== prop || a.becomes !== key) continue;
    const target = db.props.find((p) => p.id === a.then);
    if (!target) continue;
    const v = cleanValue(target, a.set === 'today' && target.type === 'date' ? today : target.type === 'number' ? Number(a.set) : target.type === 'checkbox' ? a.set === 'true' : a.set);
    if (v !== undefined) out[target.id] = v;
  }
  return out;
}
