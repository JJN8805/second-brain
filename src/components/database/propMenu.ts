import type { DatabaseDef, PropDef, PropType, RollupFn } from '../../types';
import { databaseOf, OPTION_COLORS, PROP_LABEL, PROP_TYPES, ROLLUP_FNS, ROLLUP_LABEL } from '../../lib/office/database';
import { patchProp, removeProp, replaceProp } from '../../store/database';
import { useNotes } from '../../store/notes';
import { ask, openMenu, type MenuItem } from '../../store/ui';

const fresh = (dbId: string, id: string): PropDef | undefined => databaseOf(useNotes.getState().pages[dbId])?.props.find((p) => p.id === id);

/** The menu of one property: rename, change its kind, its choices, what a relation or rollup points at, a formula, or delete it. */
export function propMenu(anchor: HTMLElement, dbId: string, db: DatabaseDef, p: PropDef) {
  const items: MenuItem[] = [
    { label: 'Rename…', icon: 'rename', action: async () => { const n = await ask({ title: 'Rename property', initial: p.name, okLabel: 'Rename' }); if (n?.trim()) patchProp(dbId, p.id, { name: n.trim().slice(0, 60) }); } },
    { label: `Type: ${PROP_LABEL[p.type]}`, icon: null, action: () => typeMenu(anchor, dbId, p) },
  ];
  if (p.type === 'select' || p.type === 'multi') items.push({ label: 'Edit options…', icon: 'edit', action: () => optionsMenu(anchor, dbId, p.id) });
  if (p.type === 'relation') items.push({ label: `Points at: ${databaseTitle(db, p.target)}`, icon: 'link', action: () => targetMenu(anchor, dbId, p) });
  if (p.type === 'rollup') items.push({ label: 'Set up the rollup…', icon: 'edit', action: () => rollupMenu(anchor, dbId, db, p) });
  if (p.type === 'formula') items.push({ label: 'Edit the formula…', icon: 'edit', action: async () => { const f = await ask({ title: 'Formula', text: 'Use property names in brackets, for example =[Price]*[Qty]. Functions work as in the spreadsheet.', initial: p.formula ?? '=', okLabel: 'Save' }); if (f !== null) patchProp(dbId, p.id, { formula: f.slice(0, 500) }); } });
  if (p.type === 'ai') items.push({ label: 'Edit the question…', icon: 'edit', action: async () => { const f = await ask({ title: 'What should the model write?', text: 'It reads the row (its name and other properties) and answers in a few words.', initial: p.prompt ?? '', okLabel: 'Save' }); if (f !== null) patchProp(dbId, p.id, { prompt: f.slice(0, 500) }); } });
  items.push({ separator: true }, { label: 'Delete property', icon: 'trash', danger: true, action: () => removeProp(dbId, p.id) });
  openMenu(anchor, items);
}

const databaseTitle = (_db: DatabaseDef, target?: string) => (target ? useNotes.getState().pages[target]?.title || 'Untitled' : 'choose…');

function typeMenu(anchor: HTMLElement, dbId: string, p: PropDef) {
  openMenu(anchor, PROP_TYPES.map((t: PropType): MenuItem => ({
    label: PROP_LABEL[t],
    icon: null,
    check: p.type === t,
    action: () => {
      if (t === p.type) return;
      // values that do not fit the new kind are dropped when the row is read; the property keeps its id and name
      const next: PropDef = { id: p.id, name: p.name, type: t };
      if (t === 'select' || t === 'multi') next.options = p.options ?? [];
      if (t === 'relation' && p.target) next.target = p.target;
      if (t === 'rollup') { next.fn = 'count'; next.of = ''; if (p.rel) next.rel = p.rel; }
      if (t === 'formula') next.formula = '=';
      if (t === 'ai') next.prompt = '';
      replaceProp(dbId, next);
    },
  })));
}

function optionsMenu(anchor: HTMLElement, dbId: string, id: string) {
  const p = fresh(dbId, id);
  if (!p) return;
  const items: MenuItem[] = (p.options ?? []).map((o) => ({
    label: o.name || 'Untitled',
    icon: null,
    action: () => openMenu(anchor, [
      { label: 'Rename…', icon: 'rename', action: async () => { const n = await ask({ title: 'Rename option', initial: o.name, okLabel: 'Rename' }); if (n?.trim()) patchProp(dbId, id, { options: (fresh(dbId, id)?.options ?? []).map((x) => (x.id === o.id ? { ...x, name: n.trim().slice(0, 60) } : x)) }); } },
      { heading: 'Colour' },
      ...OPTION_COLORS.map((c, i): MenuItem => ({ label: ['Grey', 'Purple', 'Red', 'Yellow', 'Green', 'Blue', 'Pink', 'Brown'][i], icon: null, check: o.color === c, action: () => patchProp(dbId, id, { options: (fresh(dbId, id)?.options ?? []).map((x) => (x.id === o.id ? { ...x, color: c } : x)) }) })),
      { separator: true },
      { label: 'Delete option', icon: 'trash', danger: true, action: () => patchProp(dbId, id, { options: (fresh(dbId, id)?.options ?? []).filter((x) => x.id !== o.id) }) },
    ]),
  }));
  items.push({ separator: true }, { label: 'Add option…', icon: 'plus', action: async () => { const n = await ask({ title: 'New option', okLabel: 'Add' }); if (n?.trim()) { const cur = fresh(dbId, id)?.options ?? []; let k = 1; while (cur.some((x) => x.id === 'o' + k)) k++; patchProp(dbId, id, { options: [...cur, { id: 'o' + k, name: n.trim().slice(0, 60), color: OPTION_COLORS[(cur.length % 7) + 1] }] }); } } });
  openMenu(anchor, items);
}

/** The other databases a relation can point at (this one included: a row can relate to rows of its own database). */
export function databasePages(): { id: string; title: string }[] {
  return Object.values(useNotes.getState().pages).filter((pg) => !!databaseOf(pg)).map((pg) => ({ id: pg.id, title: pg.title || 'Untitled database' }));
}

function targetMenu(anchor: HTMLElement, dbId: string, p: PropDef) {
  const list = databasePages();
  openMenu(anchor, list.length ? list.map((d) => ({ label: d.title, icon: null, check: p.target === d.id, action: () => patchProp(dbId, p.id, { target: d.id }) })) : [{ heading: 'There is no database yet' }]);
}

function rollupMenu(anchor: HTMLElement, dbId: string, db: DatabaseDef, p: PropDef) {
  const rels = db.props.filter((x) => x.type === 'relation');
  if (!rels.length) return openMenu(anchor, [{ heading: 'Add a Relation property first' }]);
  openMenu(anchor, [
    { heading: 'Follow the relation' },
    ...rels.map((r): MenuItem => ({ label: r.name, icon: null, check: p.rel === r.id, action: () => patchProp(dbId, p.id, { rel: r.id }) })),
    { separator: true },
    { label: 'Read a property…', icon: null, action: () => {
      const rel = rels.find((r) => r.id === p.rel);
      const target = rel?.target ? databaseOf(useNotes.getState().pages[rel.target]) : null;
      if (!target) return openMenu(anchor, [{ heading: 'Choose the relation first (and its database)' }]);
      openMenu(anchor, [{ label: 'Name (title)', icon: null, check: !p.of, action: () => patchProp(dbId, p.id, { of: '' }) }, ...target.props.map((t): MenuItem => ({ label: t.name, icon: null, check: p.of === t.id, action: () => patchProp(dbId, p.id, { of: t.id }) }))]);
    } },
    { label: `Calculate: ${ROLLUP_LABEL[p.fn ?? 'count']}`, icon: null, action: () => openMenu(anchor, ROLLUP_FNS.map((f: RollupFn): MenuItem => ({ label: ROLLUP_LABEL[f], icon: null, check: p.fn === f, action: () => patchProp(dbId, p.id, { fn: f }) }))) },
  ]);
}
