import { databaseOf, rowOf, rowsOf } from '../../lib/office/database';
import { navigate } from '../../lib/route';
import { useNotes } from '../../store/notes';
import { Cell } from './cells';

/** The properties of a row page, above its body (Notion's property list), with a link back to its database. Nothing if the page is not a row. */
export function RowPanel({ pageId, part }: { pageId: string; part: 'crumb' | 'props' }) {
  const pages = useNotes((s) => s.pages);
  const meta = rowOf(pages[pageId]);
  const dbPage = meta ? pages[meta.db] : undefined;
  const db = databaseOf(dbPage);
  if (!meta || !dbPage || !db) return null;
  const row = rowsOf(pages, meta.db).find((r) => r.id === pageId);
  if (!row) return null;
  if (part === 'crumb') return <button type="button" className="db-crumb db-crumb-top" onClick={() => navigate({ name: 'page', id: meta.db })}>← {dbPage.icon ? dbPage.icon + ' ' : ''}{dbPage.title || 'Untitled database'}</button>;
  return (
    <div className="db-panel">
      {db.props.map((p) => (
        <div key={p.id} className="db-panel-row">
          <span className="db-panel-name">{p.name}</span>
          <Cell dbId={meta.db} db={db} row={row} prop={p} env={{ pages }} />
        </div>
      ))}
    </div>
  );
}
