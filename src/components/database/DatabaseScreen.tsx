import { useEffect, useMemo, useState } from 'react';
import { COARSE } from '../../lib/touch';
import { trackKeyboardInset } from '../editor/keyboardInset';
import type { DatabaseDef, DbFilter, FilterOp, PropDef, ViewDef, ViewKind } from '../../types';
import { databaseOf, defaultsFor, needsValue, OP_LABEL, opsFor, rowsOf, viewRows, VIEW_KINDS, VIEW_LABEL, type Env } from '../../lib/office/database';
import { sourceRows } from '../../lib/office/baseRows';
import { addRow, addView, patchView, removeView } from '../../store/database';
import { mutatePage, useNotes } from '../../store/notes';
import { choosePageIcon } from '../../store/pageIcon';
import { ask, openMenu, type MenuItem } from '../../store/ui';
import { navigate } from '../../lib/route';
import { BoardView, CalendarView, GalleryView, ListView, TableView, type ViewProps } from './views';
import { automationsMenu, dateMenu, groupMenu, templatesMenu } from './dbMenus';
import { propMenu } from './propMenu';
import { newPropMenu } from './dbMenus';
import { beginTitleEdit, endTitleEdit } from '../../store/wikiLinks';

/** The view each database was last shown in (kept for the session, so coming back from a row lands where you were). */
const lastView = new Map<string, string>();

/**
 * A database: a title, tabs for its views, a toolbar (filter, sort, properties, search, New) and the rows shown the way the open view
 * says (table, board, list, calendar, gallery). The rows are pages: opening one opens its page.
 */
export function DatabaseScreen({ pageId }: { pageId: string }) {
  const pages = useNotes((s) => s.pages);
  const title = useNotes((s) => s.pages[pageId]?.title ?? '');
  const icon = useNotes((s) => s.pages[pageId]?.icon ?? null);
  const db = databaseOf(pages[pageId]);
  const [viewId, setViewIdState] = useState(lastView.get(pageId) ?? '');
  const setViewId = (id: string) => { lastView.set(pageId, id); setViewIdState(id); };
  const [search, setSearch] = useState('');
  const groups = useNotes((s) => s.groups);
  const rows = useMemo(() => (db ? (db.source ? sourceRows(pages, groups, pageId, db) : rowsOf(pages, pageId)) : []), [pages, groups, pageId, db]);
  useEffect(() => (COARSE ? trackKeyboardInset() : undefined), []);
  if (!db) return null;
  const view = db.views.find((v) => v.id === viewId) ?? db.views[0];
  const env: Env = { pages };
  const q = search.trim().toLowerCase();
  const shown = viewRows(db, rows, view, env).filter((r) => !q || r.title.toLowerCase().includes(q) || Object.values(r.v).some((x) => String(x).toLowerCase().includes(q)));
  const open = (id: string) => navigate({ name: 'page', id });
  const create = (column?: string, extra: Record<string, never | string | number | boolean | string[]> = {}) => {
    const page = addRow(pageId, { ...defaultsFor(db, view, column), ...extra });
    if (page && view.kind !== 'table') open(page.id);
  };
  const props: ViewProps = { pageId, db, view, rows: shown, env, open, create };

  return (
    <div className="np np-full db">
      <div className="np-scroll">
        <div className="db-wrap">
          <div className="db-head">
            <button type="button" className="np-icon db-icon" aria-label="Change the icon" onClick={() => void choosePageIcon(pageId, icon)}>{icon || '🗂'}</button>
            <input
              className="np-title"
              value={title}
              placeholder="Untitled database"
              aria-label="Database title"
              maxLength={120}
              onFocus={() => beginTitleEdit(pageId)}
              onBlur={() => endTitleEdit(pageId)}
              onChange={(e) => mutatePage(pageId, (p) => { p.title = e.target.value; }, { history: 'none' })}
            />
          </div>
          <div className="db-tabs" role="tablist">
            {db.views.map((v) => (
              <button key={v.id} role="tab" aria-selected={v.id === view.id} className={`db-tab${v.id === view.id ? ' on' : ''}`} onClick={() => setViewId(v.id)} onDoubleClick={(e) => viewMenu(e.currentTarget, pageId, db, v, setViewId)} onContextMenu={(e) => { e.preventDefault(); viewMenu(e.currentTarget, pageId, db, v, setViewId); }}>
                <span>{v.name}</span>
              </button>
            ))}
            <button type="button" className="db-tab add" aria-label="Add a view" title="Add a view" onClick={(e) => addViewMenu(e.currentTarget, pageId, db, setViewId)}>+</button>
            <span className="db-spacer" />
            <button type="button" className="db-tool" onClick={(e) => filterMenu(e.currentTarget, pageId, db, view)}>Filter{view.filters.length ? ` · ${view.filters.length}` : ''}</button>
            <button type="button" className="db-tool" onClick={(e) => sortMenu(e.currentTarget, pageId, db, view)}>Sort{view.sorts.length ? ` · ${view.sorts.length}` : ''}</button>
            <button type="button" className="db-tool" onClick={(e) => propertiesMenu(e.currentTarget, pageId, db, view)}>Properties</button>
            <button type="button" className="db-tool" aria-label="More database settings" onClick={(e) => openMenu(e.currentTarget, [
              { label: 'Templates…', icon: 'template', action: () => templatesMenu(e.currentTarget, pageId, db) },
              { label: 'Automations…', icon: 'repeat', action: () => automationsMenu(e.currentTarget, pageId, db) },
            ])}>⋯</button>
            <input className="db-search" type="search" placeholder="Search" aria-label="Search rows" value={search} onChange={(e) => setSearch(e.target.value)} />
            {!db.source && <button type="button" className="db-new" onClick={(e) => (db.templates?.length ? newMenu(e.currentTarget, pageId, db, create) : create())}>New</button>}
          </div>
          {db.source && <p className="db-source muted">Pages that match “{db.source.q}”. Values come from each page’s properties; change them on the page.</p>}
          {view.filters.length > 0 && (
            <div className="db-filters">
              {view.filters.map((f, i) => <button key={i} type="button" className="db-fchip" onClick={(e) => filterEdit(e.currentTarget, pageId, db, view, i)}>{describeFilter(db, f)} ✕</button>)}
            </div>
          )}
          <div className="db-body">
            {view.kind === 'table' && <TableView {...props} />}
            {view.kind === 'board' && <BoardView {...props} />}
            {view.kind === 'list' && <ListView {...props} />}
            {view.kind === 'calendar' && <CalendarView {...props} />}
            {view.kind === 'gallery' && <GalleryView {...props} />}
          </div>
          <p className="db-count">{shown.length} {shown.length === 1 ? 'row' : 'rows'}</p>
        </div>
      </div>
    </div>
  );
}

const nameOf = (db: DatabaseDef, id: string) => (id === 'title' ? 'Name' : db.props.find((p) => p.id === id)?.name ?? '(removed)');

export function describeFilter(db: DatabaseDef, f: DbFilter): string {
  const p = db.props.find((x) => x.id === f.prop);
  const val = f.value && p?.options ? (p.options.find((o) => o.id === f.value)?.name ?? f.value) : f.value;
  return `${nameOf(db, f.prop)} ${OP_LABEL[f.op]}${needsValue(f.op) ? ` ${val ?? ''}` : ''}`;
}

function newMenu(anchor: HTMLElement, dbId: string, db: DatabaseDef, create: (c?: string, x?: Record<string, never>) => void) {
  const items: MenuItem[] = [{ label: 'Empty row', icon: 'plus', action: () => create() }];
  for (const t of db.templates ?? []) items.push({ label: t.name, icon: 'template', action: () => { const p = addRow(dbId, t.values, ''); if (p) navigate({ name: 'page', id: p.id }); } });
  openMenu(anchor, items);
}

function viewMenu(anchor: HTMLElement, dbId: string, db: DatabaseDef, v: ViewDef, pick: (id: string) => void) {
  const items: MenuItem[] = [
    { label: 'Rename view…', icon: 'rename', action: async () => { const n = await ask({ title: 'Rename view', initial: v.name, okLabel: 'Rename' }); if (n?.trim()) patchView(dbId, v.id, { name: n.trim().slice(0, 60) }); } },
    ...VIEW_KINDS.filter((k) => k !== v.kind).map((k): MenuItem => ({ label: `Show as ${VIEW_LABEL[k].toLowerCase()}`, icon: null, action: () => patchView(dbId, v.id, withDefaults(db, v, k)) })),
  ];
  if (v.kind === 'board') items.push({ label: 'Group by…', icon: null, action: () => groupMenu(anchor, dbId, db, v) });
  if (v.kind === 'calendar') items.push({ label: 'Date property…', icon: null, action: () => dateMenu(anchor, dbId, db, v) });
  if (db.views.length > 1) items.push({ separator: true }, { label: 'Delete view', icon: 'trash', danger: true, action: () => { removeView(dbId, v.id); pick(''); } });
  openMenu(anchor, items);
}

/** A view of another kind needs the property it works from: pick the first fitting one. */
function withDefaults(db: DatabaseDef, v: ViewDef, kind: ViewKind): Partial<ViewDef> {
  const patch: Partial<ViewDef> = { kind };
  if (kind === 'board' && !db.props.some((p) => p.id === v.group && p.type === 'select')) patch.group = db.props.find((p) => p.type === 'select')?.id;
  if (kind === 'calendar' && !db.props.some((p) => p.id === v.date && p.type === 'date')) patch.date = db.props.find((p) => p.type === 'date')?.id;
  return patch;
}

function addViewMenu(anchor: HTMLElement, dbId: string, db: DatabaseDef, pick: (id: string) => void) {
  openMenu(anchor, VIEW_KINDS.map((k): MenuItem => ({
    label: VIEW_LABEL[k],
    icon: null,
    action: () => {
      const base: ViewDef = { id: '', name: VIEW_LABEL[k], kind: k, filters: [], sorts: [] };
      const { id: _id, ...rest } = { ...base, ...withDefaults(db, base, k) };
      void _id;
      pick(addView(dbId, rest));
    },
  })));
}

function propChoices(db: DatabaseDef, title = true): { id: string; name: string; prop: PropDef | 'title' }[] {
  return [...(title ? [{ id: 'title', name: 'Name', prop: 'title' as const }] : []), ...db.props.map((p) => ({ id: p.id, name: p.name, prop: p }))];
}

function filterMenu(anchor: HTMLElement, dbId: string, db: DatabaseDef, view: ViewDef) {
  const items: MenuItem[] = view.filters.map((f, i) => ({ label: describeFilter(db, f), icon: null, action: () => filterEdit(anchor, dbId, db, view, i) }));
  if (items.length) items.push({ separator: true });
  items.push({
    label: 'Add a filter…',
    icon: 'plus',
    action: () => openMenu(anchor, propChoices(db).map((c) => ({ label: c.name, icon: null, action: () => chooseOp(anchor, dbId, view, c.id, c.prop, view.filters.length) }))),
  });
  openMenu(anchor, items);
}

function chooseOp(anchor: HTMLElement, dbId: string, view: ViewDef, prop: string, p: PropDef | 'title', index: number) {
  openMenu(anchor, opsFor(p).map((op): MenuItem => ({ label: OP_LABEL[op], icon: null, action: () => chooseValue(anchor, dbId, view, prop, op, p, index) })));
}

async function chooseValue(anchor: HTMLElement, dbId: string, view: ViewDef, prop: string, op: FilterOp, p: PropDef | 'title', index: number) {
  const save = (value?: string) => {
    const f: DbFilter = value ? { prop, op, value } : { prop, op };
    const filters = [...view.filters];
    filters[index] = f;
    patchView(dbId, view.id, { filters });
  };
  if (!needsValue(op)) return save();
  if (p !== 'title' && p.type === 'select') return openMenu(anchor, (p.options ?? []).map((o) => ({ label: o.name || 'Untitled', icon: null, action: () => save(o.id) })));
  const v = await ask({ title: 'Filter value', okLabel: 'Apply', placeholder: p !== 'title' && p.type === 'date' ? 'YYYY-MM-DD' : 'Value' });
  if (v?.trim()) save(v.trim());
}

function filterEdit(anchor: HTMLElement, dbId: string, db: DatabaseDef, view: ViewDef, i: number) {
  const f = view.filters[i];
  if (!f) return;
  const p = f.prop === 'title' ? 'title' : db.props.find((x) => x.id === f.prop);
  openMenu(anchor, [
    ...(p ? [{ label: 'Change…', icon: 'edit' as const, action: () => chooseOp(anchor, dbId, view, f.prop, p, i) }] : []),
    { label: 'Remove filter', icon: 'trash', danger: true, action: () => patchView(dbId, view.id, { filters: view.filters.filter((_, k) => k !== i) }) },
  ]);
}

function sortMenu(anchor: HTMLElement, dbId: string, db: DatabaseDef, view: ViewDef) {
  const items: MenuItem[] = view.sorts.map((s, i) => ({
    label: `${nameOf(db, s.prop)} ${s.desc ? '↓' : '↑'}`,
    icon: null,
    action: () => openMenu(anchor, [
      { label: s.desc ? 'Ascending' : 'Descending', icon: 'swap', action: () => patchView(dbId, view.id, { sorts: view.sorts.map((x, k) => (k === i ? (x.desc ? { prop: x.prop } : { prop: x.prop, desc: true as const }) : x)) }) },
      { label: 'Remove sort', icon: 'trash', danger: true, action: () => patchView(dbId, view.id, { sorts: view.sorts.filter((_, k) => k !== i) }) },
    ]),
  }));
  if (items.length) items.push({ separator: true });
  items.push({ label: 'Add a sort…', icon: 'plus', action: () => openMenu(anchor, propChoices(db).map((c) => ({ label: c.name, icon: null, action: () => patchView(dbId, view.id, { sorts: [...view.sorts.filter((s) => s.prop !== c.id), { prop: c.id }].slice(0, 5) }) }))) });
  openMenu(anchor, items);
}

function propertiesMenu(anchor: HTMLElement, dbId: string, db: DatabaseDef, view: ViewDef) {
  const hidden = new Set(view.hide ?? []);
  const items: MenuItem[] = [{ heading: 'Shown in this view' }];
  for (const p of db.props) items.push({ label: p.name, icon: null, check: !hidden.has(p.id), action: () => patchView(dbId, view.id, { hide: hidden.has(p.id) ? [...hidden].filter((h) => h !== p.id) : [...hidden, p.id] }) });
  items.push({ separator: true }, { label: 'Edit a property…', icon: 'edit', action: () => openMenu(anchor, db.props.map((p) => ({ label: p.name, icon: null, action: () => propMenu(anchor, dbId, db, p) }))) });
  items.push({ label: 'New property…', icon: 'plus', action: () => newPropMenu(anchor, dbId, db) });
  openMenu(anchor, items);
}

