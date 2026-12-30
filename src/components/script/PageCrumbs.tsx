import { ancestorsOf } from '../../lib/office/subpages';
import { navigate } from '../../lib/route';
import { useNotes } from '../../store/notes';

/** The pages above a sub-page ("Trips / Spain"), each a link back up. Nothing for a page that is not inside another. */
export function PageCrumbs({ pageId }: { pageId: string }) {
  const pages = useNotes((s) => s.pages);
  const up = ancestorsOf(pages, pageId);
  if (!up.length) return null;
  return (
    <nav className="np-crumbs" aria-label="Where this page is">
      {up.map((p) => (
        <span key={p.id}>
          <button type="button" className="np-crumb" onClick={() => navigate({ name: 'page', id: p.id })}>
            {p.icon ? p.icon + ' ' : ''}{p.title || 'Untitled'}
          </button>
          <span aria-hidden="true"> / </span>
        </span>
      ))}
    </nav>
  );
}
