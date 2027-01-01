import type { Automation, DatabaseDef, PropType, RowTemplate, ViewDef } from '../../types';
import { cleanValue, databaseOf, newKey, newProp, PROP_LABEL, PROP_TYPES } from '../../lib/office/database';
import { addProp, patchView, updateDb } from '../../store/database';
import { useNotes } from '../../store/notes';
import { propMenu } from './propMenu';
import { ask, openMenu, toast, type MenuItem } from '../../store/ui';

/** Templates: ready-made starting values for a new row. */
export function templatesMenu(anchor: HTMLElement, dbId: string, db: DatabaseDef) {
  const items: MenuItem[] = (db.templates ?? []).map((t) => ({
    label: t.name,
    icon: 'template',
    action: () => openMenu(anchor, [{ label: 'Delete template', icon: 'trash', danger: true, action: () => updateDb(dbId, (d) => ({ ...d, templates: (d.templates ?? []).filter((x) => x.id !== t.id) })) }]),
  }));
  if (items.length) items.push({ separator: true });
  items.push({
    label: 'New template from the first filter and column…',
    icon: 'plus',
    action: async () => {
      const name = await ask({ title: 'New template', okLabel: 'Create', placeholder: 'Name' });
      if (!name?.trim()) return;
      // a template starts from the database's first Select property being its first option, if there is one
      const values: RowTemplate['values'] = {};
      const sel = db.props.find((p) => p.type === 'select' && p.options?.length);
      if (sel) { const v = cleanValue(sel, sel.options![0].id); if (v !== undefined) values[sel.id] = v; }
      updateDb(dbId, (d) => ({ ...d, templates: [...(d.templates ?? []), { id: newKey('t', (d.templates ?? []).map((t) => t.id)), name: name.trim().slice(0, 60), values }] }));
      toast('Template added. New → ' + name.trim());
    },
  });
  openMenu(anchor, items);
}

/** Automations: "when Status becomes Done, set Completed to today". They run on this device when a property changes. */
export function automationsMenu(anchor: HTMLElement, dbId: string, db: DatabaseDef) {
  const nameOf = (id: string) => db.props.find((p) => p.id === id)?.name ?? '?';
  const items: MenuItem[] = (db.auto ?? []).map((a) => ({
    label: `When ${nameOf(a.when)} becomes ${valueName(db, a.when, a.becomes)} → set ${nameOf(a.then)} to ${a.set}`,
    icon: 'repeat',
    action: () => openMenu(anchor, [{ label: 'Delete automation', icon: 'trash', danger: true, action: () => updateDb(dbId, (d) => ({ ...d, auto: (d.auto ?? []).filter((x) => x.id !== a.id) })) }]),
  }));
  if (items.length) items.push({ separator: true });
  const watchable = db.props.filter((p) => p.type === 'select' || p.type === 'checkbox');
  items.push({
    label: 'New automation…',
    icon: 'plus',
    action: () => {
      if (!watchable.length) return toast('Add a Select or Checkbox property to watch first.');
      openMenu(anchor, watchable.map((w): MenuItem => ({
        label: `When ${w.name} changes…`,
        icon: null,
        action: () => {
          const values: [string, string][] = w.type === 'checkbox' ? [['true', 'is checked']] : (w.options ?? []).map((o) => [o.id, o.name] as [string, string]);
          openMenu(anchor, values.map(([val, label]): MenuItem => ({
            label: `…to ${label}`,
            icon: null,
            action: () => {
              const targets = db.props.filter((p) => p.id !== w.id && ['date', 'checkbox', 'text', 'number', 'select'].includes(p.type));
              if (!targets.length) return toast('Add a Date property to set first.');
              openMenu(anchor, targets.map((t): MenuItem => ({
                label: `Set ${t.name}…`,
                icon: null,
                action: async () => {
                  let set = '';
                  if (t.type === 'date') set = 'today';
                  else if (t.type === 'checkbox') set = 'true';
                  else if (t.type === 'select') { const o = t.options?.[0]; set = o?.id ?? ''; }
                  else set = (await ask({ title: `Set ${t.name} to`, okLabel: 'Save' })) ?? '';
                  if (!set) return;
                  const auto: Automation = { id: newKey('a', (db.auto ?? []).map((x) => x.id)), when: w.id, becomes: val, then: t.id, set };
                  updateDb(dbId, (d) => ({ ...d, auto: [...(d.auto ?? []), auto] }));
                },
              })));
            },
          })));
        },
      })));
    },
  });
  openMenu(anchor, items);
}

function valueName(db: DatabaseDef, prop: string, v: string): string {
  const p = db.props.find((x) => x.id === prop);
  return p?.options?.find((o) => o.id === v)?.name ?? (v === 'true' ? 'checked' : v);
}

export function groupMenu(anchor: HTMLElement, dbId: string, db: DatabaseDef, v: ViewDef) {
  const sel = db.props.filter((p) => p.type === 'select');
  if (!sel.length) return openMenu(anchor, [{ label: 'Add a Select property first', icon: 'plus', action: () => { addProp(dbId, newProp(db, 'select', 'Status')); } }]);
  openMenu(anchor, sel.map((p) => ({ label: p.name, icon: null, check: v.group === p.id, action: () => patchView(dbId, v.id, { group: p.id }) })));
}
export function dateMenu(anchor: HTMLElement, dbId: string, db: DatabaseDef, v: ViewDef) {
  const ds = db.props.filter((p) => p.type === 'date');
  if (!ds.length) return openMenu(anchor, [{ label: 'Add a Date property first', icon: 'plus', action: () => { addProp(dbId, newProp(db, 'date', 'Date')); } }]);
  openMenu(anchor, ds.map((p) => ({ label: p.name, icon: null, check: v.date === p.id, action: () => patchView(dbId, v.id, { date: p.id }) })));
}

export function newPropMenu(anchor: HTMLElement, dbId: string, db: DatabaseDef) {
  openMenu(anchor, PROP_TYPES.map((t: PropType): MenuItem => ({
    label: PROP_LABEL[t],
    icon: null,
    action: async () => {
      const name = await ask({ title: `New ${PROP_LABEL[t].toLowerCase()} property`, initial: PROP_LABEL[t], okLabel: 'Add' });
      if (!name?.trim()) return;
      const prop = newProp(db, t, name.trim().slice(0, 60));
      addProp(dbId, prop);
      if (t === 'relation' || t === 'rollup' || t === 'formula' || t === 'ai') propMenu(anchor, dbId, databaseOf(useNotes.getState().pages[dbId]) ?? db, prop);
    },
  })));
}

