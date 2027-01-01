import { useMemo, useState } from 'react';
import type { Page } from '../../types';
import { listedPages } from '../../lib/pages';
import { childrenOf } from '../../lib/office/subpages';
import { navigate } from '../../lib/route';
import { nestPage, unnestPage } from '../../store/nesting';
import { useNotes } from '../../store/notes';
import { Icon } from '../ui/Icon';

const MIME = 'text/x-page-id';

/**
 * Pages that have sub-pages, as a tree you can open and close, in the sidebar. Drag a page row onto another to put it inside; drag it onto
 * the "Pages" heading to take it back out. (Only pages that hold sub-pages are listed, so a library without any shows nothing.)
 */
export function PageTree() {
  const pages = useNotes((s) => s.pages);
  const roots = useMemo(() => listedPages(pages).filter((p) => childrenOf(pages, p.id).length > 0).sort((a, b) => (a.title || '').localeCompare(b.title || '')), [pages]);
  const [open, setOpen] = useState<Set<string>>(new Set());
  if (!roots.length) return null;
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const drop = (target: string | null) => (e: React.DragEvent) => {
    const id = e.dataTransfer.getData(MIME);
    if (!id) return;
    e.preventDefault();
    if (target) nestPage(id, target);
    else unnestPage(id);
  };
  const row = (p: Page, depth: number, trail: string[]): React.ReactNode => {
    const kids = depth < 6 ? childrenOf(pages, p.id).filter((k) => !trail.includes(k.id)) : [];
    const isOpen = open.has(p.id);
    return (
      <div key={p.id}>
        <div className="side-page tree-row" style={{ paddingLeft: depth * 14 }} draggable onDragStart={(e) => e.dataTransfer.setData(MIME, p.id)} onDragOver={(e) => e.preventDefault()} onDrop={drop(p.id)}>
          <button className="tree-arrow" aria-label={isOpen ? 'Close' : 'Open'} aria-expanded={isOpen} disabled={!kids.length} onClick={() => toggle(p.id)}>
            {kids.length ? (isOpen ? '▾' : '▸') : ''}
          </button>
          <button className="nav-item" onClick={() => navigate({ name: 'page', id: p.id })} title={p.title.trim() || 'Untitled'}>
            <span className="nav-ico">{p.icon ? <span className="page-icon" aria-hidden="true">{p.icon}</span> : <Icon name="pages" size={16} />}</span>
            <span className="lbl">{p.title.trim() || 'Untitled'}</span>
          </button>
        </div>
        {isOpen && kids.map((k) => row(k, depth + 1, [...trail, p.id]))}
      </div>
    );
  };
  return (
    <div className="side-section" aria-label="Pages">
      <div className="side-head" onDragOver={(e) => e.preventDefault()} onDrop={drop(null)}>Pages</div>
      {roots.map((p) => row(p, 0, []))}
    </div>
  );
}
