import { useState } from 'react';
import type { DatabaseDef, PropDef, ViewDef } from '../../types';
import { boardColumns, monthGrid, undated, type Env, type Row } from '../../lib/office/database';
import { useImageUrl } from '../../lib/useImageUrl';
import { setCell, setRowTitle } from '../../store/database';
import { deletePage } from '../../store/notes/pages';
import { useNotes } from '../../store/notes';
import { openMenu } from '../../store/ui';
import { COARSE } from '../../lib/touch';
import { cellTouch } from './cellTouch';
import { Cell, Chip } from './cells';
import { dateMenu, groupMenu, newPropMenu } from './dbMenus';
import { propMenu } from './propMenu';

export interface ViewProps {
  pageId: string;
  db: DatabaseDef;
  view: ViewDef;
  rows: Row[];
  env: Env;
  open: (id: string) => void;
  /** Makes a row (a board column id or a date can pre-fill it). */
  create: (column?: string, extra?: Record<string, never | string | number | boolean | string[]>) => void;
}

const visible = (db: DatabaseDef, view: ViewDef): PropDef[] => db.props.filter((p) => !(view.hide ?? []).includes(p.id));

const rowMenu = (anchor: HTMLElement, id: string, open: (id: string) => void) =>
  openMenu(anchor, [
    { label: 'Open', icon: 'open', action: () => open(id) },
    { label: 'Delete', icon: 'trash', danger: true, action: () => void deletePage(id) },
  ]);

/* ---------------- table ---------------- */

export function TableView({ pageId, db, view, rows, env, open, create }: ViewProps) {
  const props = visible(db, view);
  return (
    <div className="db-table-wrap">
      <table className="db-table">
        <thead>
          <tr>
            <th className="db-th-name">Name</th>
            {props.map((p) => (
              <th key={p.id}>
                <button type="button" className="db-th" onClick={(e) => propMenu(e.currentTarget, pageId, db, p)}>{p.name}</button>
              </th>
            ))}
            <th className="db-th-add">
              <button type="button" className="db-th" aria-label="Add a property" title="Add a property" onClick={(e) => newPropMenu(e.currentTarget, pageId, db)}>+</button>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="db-row">
              <td className="db-name">
                <input className="db-input" aria-label="Name" value={r.title} placeholder="Untitled" onChange={(e) => setRowTitle(r.id, e.target.value)} {...cellTouch()} />
                <button type="button" className="db-openbtn" onClick={() => open(r.id)} aria-label={`Open ${r.title || 'row'}`}>Open</button>
                <button type="button" className="db-rowmenu" aria-label="Row menu" onClick={(e) => rowMenu(e.currentTarget, r.id, open)}>⋯</button>
              </td>
              {props.map((p) => <td key={p.id}><Cell dbId={pageId} db={db} row={r} prop={p} env={env} /></td>)}
              <td />
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="db-addrow" onClick={() => create()}>+ New</button>
    </div>
  );
}

/* ---------------- shared card ---------------- */

function Card({ pageId, db, view, row, env, open, draggable, columns }: { pageId: string; db: DatabaseDef; view: ViewDef; row: Row; env: Env; open: (id: string) => void; draggable?: boolean; columns?: { id: string; name: string }[] }) {
  const shown = visible(db, view).filter((p) => p.id !== view.group && p.id !== view.date && (p.type === 'formula' || p.type === 'rollup' || (row.v[p.id] !== undefined))).slice(0, 4);
  return (
    <div className="db-card" draggable={draggable} onDragStart={(e) => e.dataTransfer.setData('text/x-db-row', row.id)}>
      <button type="button" className="db-card-title" onClick={() => open(row.id)}>{row.title || 'Untitled'}</button>
      {COARSE && columns && (
        <button
          type="button"
          className="db-cardmove"
          aria-label={`Move ${row.title || 'card'} to another column`}
          title="Move to another column"
          onClick={(e) => openMenu(e.currentTarget, columns.map((c) => ({ label: c.name, icon: null, check: (row.v[view.group ?? ''] ?? '') === c.id || (!c.id && row.v[view.group ?? ''] === undefined), action: () => setCell(row.id, view.group ?? '', c.id || undefined) })))}
        >
          Move ⇄
        </button>
      )}
      {shown.map((p) => (
        <div key={p.id} className="db-card-prop"><Cell dbId={pageId} db={db} row={row} prop={p} env={env} bare /></div>
      ))}
    </div>
  );
}

/* ---------------- board ---------------- */

export function BoardView(p: ViewProps) {
  const { pageId, db, view, rows, env, open, create } = p;
  const [over, setOver] = useState<string | null>(null);
  const grouping = db.props.find((x) => x.id === view.group && x.type === 'select');
  if (!grouping) {
    return (
      <div className="db-empty">
        <p>A board needs a Select property to make its columns.</p>
        <button type="button" className="db-new" onClick={(e) => groupMenu(e.currentTarget, pageId, db, view)}>Group by…</button>
      </div>
    );
  }
  const cols = boardColumns(db, rows, grouping.id);
  return (
    <div className="db-board">
      {cols.map((c) => (
        <section
          key={c.id || 'none'}
          className={`db-col${over === c.id ? ' over' : ''}`}
          aria-label={c.name}
          onDragOver={(e) => { e.preventDefault(); setOver(c.id); }}
          onDragLeave={() => setOver(null)}
          onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/x-db-row'); if (id) setCell(id, grouping.id, c.id || undefined); }}
        >
          <h3 className="db-col-head">
            {c.id ? <Chip o={{ id: c.id, name: c.name, color: c.color }} /> : <span className="db-chip">{c.name}</span>}
            <span className="db-col-n">{c.rows.length}</span>
          </h3>
          {c.rows.map((r) => <Card key={r.id} pageId={pageId} db={db} view={view} row={r} env={env} open={open} draggable columns={cols} />)}
          <button type="button" className="db-addrow" onClick={() => create(c.id || undefined)}>+ New</button>
        </section>
      ))}
    </div>
  );
}

/* ---------------- list and gallery ---------------- */

export function ListView({ pageId, db, view, rows, env, open, create }: ViewProps) {
  const props = visible(db, view);
  return (
    <div className="db-list">
      {rows.map((r) => (
        <div key={r.id} className="db-line">
          <button type="button" className="db-line-title" onClick={() => open(r.id)}>{r.title || 'Untitled'}</button>
          <span className="db-line-props">{props.slice(0, 3).map((p) => <Cell key={p.id} dbId={pageId} db={db} row={r} prop={p} env={env} bare />)}</span>
          <button type="button" className="db-rowmenu" aria-label="Row menu" onClick={(e) => rowMenu(e.currentTarget, r.id, open)}>⋯</button>
        </div>
      ))}
      <button type="button" className="db-addrow" onClick={() => create()}>+ New</button>
    </div>
  );
}

function CoverOf({ id }: { id: string }) {
  const cover = useNotes((s) => s.pages[id]?.cover ?? null);
  const url = useImageUrl(cover ?? '');
  return cover && url ? <div className="db-card-cover" style={{ backgroundImage: `url("${url}")` }} /> : null;
}

export function GalleryView({ pageId, db, view, rows, env, open, create }: ViewProps) {
  return (
    <div className="db-gallery">
      {rows.map((r) => (
        <div key={r.id} className="db-gcard">
          <CoverOf id={r.id} />
          <Card pageId={pageId} db={db} view={view} row={r} env={env} open={open} />
        </div>
      ))}
      <button type="button" className="db-gcard db-gnew" onClick={() => create()}>+ New</button>
    </div>
  );
}

/* ---------------- calendar ---------------- */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function CalendarView({ pageId, db, view, rows, open, create }: ViewProps) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const dateProp = db.props.find((x) => x.id === view.date && x.type === 'date');
  if (!dateProp) {
    return (
      <div className="db-empty">
        <p>A calendar needs a Date property.</p>
        <button type="button" className="db-new" onClick={(e) => dateMenu(e.currentTarget, pageId, db, view)}>Choose the date…</button>
      </div>
    );
  }
  const weeks = monthGrid(db, rows, dateProp.id, ym.y, ym.m);
  const loose = undated(db, rows, dateProp.id);
  const step = (d: number) => setYm((c) => { const t = new Date(c.y, c.m + d, 1); return { y: t.getFullYear(), m: t.getMonth() }; });
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return (
    <div className="db-cal">
      <div className="db-cal-head">
        <button type="button" className="db-tool" aria-label="Previous month" onClick={() => step(-1)}>‹</button>
        <strong>{MONTHS[ym.m]} {ym.y}</strong>
        <button type="button" className="db-tool" aria-label="Next month" onClick={() => step(1)}>›</button>
        <button type="button" className="db-tool" onClick={() => setYm({ y: now.getFullYear(), m: now.getMonth() })}>Today</button>
      </div>
      <div className="db-cal-grid" role="grid">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="db-cal-dow">{d}</div>)}
        {weeks.flat().map((c) => (
          <div
            key={c.key}
            className={`db-cal-day${c.inMonth ? '' : ' out'}${c.key === todayKey ? ' today' : ''}`}
            data-day={c.key}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/x-db-row'); if (id) setCell(id, dateProp.id, c.key); }}
          >
            <button type="button" className="db-cal-n" aria-label={`New row on ${c.key}`} onClick={() => create(undefined, { [dateProp.id]: c.key })}>{c.day}</button>
            {c.rows.map((r) => (
              <button key={r.id} type="button" className="db-cal-chip" draggable onDragStart={(e) => e.dataTransfer.setData('text/x-db-row', r.id)} onClick={() => open(r.id)}>{r.title || 'Untitled'}</button>
            ))}
          </div>
        ))}
      </div>
      {loose.length > 0 && (
        <p className="db-cal-loose">No date: {loose.map((r) => <button key={r.id} type="button" className="db-cal-chip" onClick={() => open(r.id)}>{r.title || 'Untitled'}</button>)}</p>
      )}
    </div>
  );
}
