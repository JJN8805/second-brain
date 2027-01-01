import type { DatabaseDef, PropDef, PropValue, SelectOption } from '../../types';
import { OPTION_COLORS, showValue, type Env, type Row, valueOf } from '../../lib/office/database';
import { addOption, setCell } from '../../store/database';
import { useAutofill } from '../../store/dbAutofill';
import { ask, openMenu, toast, type MenuItem } from '../../store/ui';
import { cellTouch } from './cellTouch';

const safeUrl = (u: string) => (/^(https?:\/\/|mailto:)/i.test(u) ? u : '');

export function Chip({ o }: { o: SelectOption }) {
  return (
    <span className="db-chip" style={{ background: o.color }}>
      {o.name || 'Untitled'}
    </span>
  );
}

/** The text of a row that a model is asked about: its title and the other values as words. */
export function rowText(db: DatabaseDef, row: Row, env: Env): string {
  return [row.title, ...db.props.filter((p) => p.type !== 'ai').map((p) => `${p.name}: ${showValue(p, valueOf(db, row, p, env), env)}`)].join('\n');
}

/**
 * One property of one row, shown and edited in place (a table cell, a card line, the panel on a row page). Formula and rollup ones are
 * worked out and read-only.
 */
export function Cell({ dbId, db, row, prop, env, bare }: { dbId: string; db: DatabaseDef; row: Row; prop: PropDef; env: Env; bare?: boolean }) {
  const autofill = useAutofill((s) => s.run);
  const v = row.v[prop.id];
  const key = `cell:${row.id}:${prop.id}`;
  const cls = `db-cell db-cell-${prop.type}${bare ? ' bare' : ''}`;
  // In a database over pages the values belong to the pages (their properties), so they are shown here and changed on the page.
  if (db.source && prop.type !== 'formula' && prop.type !== 'rollup') return <span className={cls + ' db-readonly'}>{showValue(prop, v, env)}</span>;
  switch (prop.type) {
    case 'text':
    case 'url':
    case 'ai': {
      const text = typeof v === 'string' ? v : '';
      return (
        <span className={cls}>
          <input className="db-input" aria-label={prop.name} value={text} {...cellTouch()} onChange={(e) => setCell(row.id, prop.id, e.target.value || undefined, key)} />
          {prop.type === 'url' && safeUrl(text) && (
            <a className="db-open" href={safeUrl(text)} target="_blank" rel="noreferrer noopener" aria-label="Open link" title="Open link">↗</a>
          )}
          {prop.type === 'ai' && autofill && (
            <button
              type="button"
              className="db-fill"
              title="Fill with the local model"
              onClick={async () => {
                try {
                  setCell(row.id, prop.id, await autofill(prop.prompt || prop.name, rowText(db, row, env)));
                } catch (e) {
                  toast(e instanceof Error ? e.message : 'The model could not answer.');
                }
              }}
            >
              ✨
            </button>
          )}
        </span>
      );
    }
    case 'number':
      return (
        <span className={cls}>
          <input
            className="db-input"
            type="number"
            inputMode="decimal"
            {...cellTouch()}
            aria-label={prop.name}
            value={typeof v === 'number' ? v : ''}
            onChange={(e) => setCell(row.id, prop.id, e.target.value === '' ? undefined : Number(e.target.value), key)}
          />
        </span>
      );
    case 'date':
      return (
        <span className={cls}>
          <input className="db-input" type="date" aria-label={prop.name} value={typeof v === 'string' ? v : ''} onChange={(e) => setCell(row.id, prop.id, e.target.value || undefined)} />
        </span>
      );
    case 'checkbox':
      return (
        <span className={cls}>
          <input type="checkbox" aria-label={prop.name} checked={v === true} onChange={(e) => setCell(row.id, prop.id, e.target.checked ? true : undefined)} />
        </span>
      );
    case 'select':
    case 'multi': {
      const chosen = (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []) as string[];
      const opts = prop.options ?? [];
      const pick = (anchor: HTMLElement) => {
        const items: MenuItem[] = opts.map((o) => ({
          label: o.name || 'Untitled',
          icon: null,
          check: chosen.includes(o.id),
          action: () => {
            if (prop.type === 'select') setCell(row.id, prop.id, o.id);
            else setCell(row.id, prop.id, chosen.includes(o.id) ? chosen.filter((x) => x !== o.id) : [...chosen, o.id]);
          },
        }));
        if (prop.type === 'select' && chosen.length) items.push({ label: 'No value', icon: null, action: () => setCell(row.id, prop.id, undefined) });
        items.push({ separator: true }, {
          label: 'New option…',
          icon: 'plus',
          action: async () => {
            const name = await ask({ title: 'New option', okLabel: 'Add', placeholder: 'Name' });
            if (!name?.trim()) return;
            const id = addOption(dbId, prop.id, name.trim().slice(0, 60), OPTION_COLORS[(opts.length % (OPTION_COLORS.length - 1)) + 1]);
            setCell(row.id, prop.id, prop.type === 'select' ? id : [...chosen, id]);
          },
        });
        openMenu(anchor, items);
      };
      return (
        <button type="button" className={cls + ' db-pick'} aria-label={prop.name} onClick={(e) => pick(e.currentTarget)}>
          {chosen.map((id) => opts.find((o) => o.id === id)).filter((o): o is SelectOption => !!o).map((o) => <Chip key={o.id} o={o} />)}
        </button>
      );
    }
    case 'relation': {
      const ids = (Array.isArray(v) ? v : []) as string[];
      return (
        <button
          type="button"
          className={cls + ' db-pick'}
          aria-label={prop.name}
          onClick={(e) => pickRelation(e.currentTarget, row, prop, ids, env)}
        >
          {ids.map((id) => <span key={id} className="db-chip db-rel">{env.pages[id]?.title || 'Untitled'}</span>)}
        </button>
      );
    }
    default: {
      const val = valueOf(db, row, prop, env);
      return <span className={cls + ' db-calc'}>{showValue(prop, val as PropValue, env)}</span>;
    }
  }
}

function pickRelation(anchor: HTMLElement, row: Row, prop: PropDef, ids: string[], env: Env) {
  if (!prop.target) return toast('Choose which database this relation points to (property menu).');
  const target = Object.values(env.pages).filter((p) => {
    const m = p.blocks.find((b) => b.type === 'note') as { doc?: { row?: { db?: string } } } | undefined;
    return m?.doc?.row?.db === prop.target;
  });
  if (!target.length) return toast('That database has no rows yet.');
  openMenu(anchor, target.slice(0, 200).map((p) => ({
    label: p.title || 'Untitled',
    icon: null,
    check: ids.includes(p.id),
    action: () => setCell(row.id, prop.id, ids.includes(p.id) ? ids.filter((x) => x !== p.id) : [...ids, p.id]),
  })));
}
