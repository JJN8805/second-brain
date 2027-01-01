import { useEffect, useState } from 'react';
import { nameIndex, resolveWiki } from '../../lib/linkSyntax';
import { previewOf, type Preview } from '../../lib/linkPreview';
import { libraryPages } from '../../lib/pages';
import { featureOn } from '../../store/features';
import { useNotes } from '../../store/notes';

/**
 * Hold the pointer over a `[[link]]` chip for a moment and a small card shows the page it leads to (as Obsidian's page preview does).
 * It only reads what is already in memory, never opens anything, and is not shown on touch screens (a tap follows the link).
 */
export function LinkPreview() {
  const [card, setCard] = useState<{ x: number; y: number; p: Preview } | null>(null);
  useEffect(() => {
    if (window.matchMedia?.('(pointer: coarse)').matches) return;
    let timer = 0;
    let current: Element | null = null;
    const hide = () => {
      window.clearTimeout(timer);
      current = null;
      setCard(null);
    };
    const over = (e: MouseEvent) => {
      if (!featureOn('links')) return;
      const el = (e.target as HTMLElement | null)?.closest?.('[data-mention]') ?? null;
      if (el === current) return;
      hide();
      if (!el) return;
      current = el;
      timer = window.setTimeout(() => {
        const raw = el.getAttribute('data-mention') ?? '';
        const w = resolveWiki(raw, nameIndex(libraryPages(useNotes.getState().pages)));
        const r = el.getBoundingClientRect();
        const p: Preview = w.page ? previewOf(w.page) : { title: w.title || raw, icon: '', kind: 'No page yet', words: 'No page has this name yet.' };
        setCard({ x: Math.max(8, Math.min(r.left, window.innerWidth - 330)), y: r.bottom + 6, p });
      }, 450);
    };
    document.addEventListener('mouseover', over);
    document.addEventListener('mousedown', hide, true);
    document.addEventListener('scroll', hide, true);
    document.addEventListener('keydown', hide, true);
    return () => {
      hide();
      document.removeEventListener('mouseover', over);
      document.removeEventListener('mousedown', hide, true);
      document.removeEventListener('scroll', hide, true);
      document.removeEventListener('keydown', hide, true);
    };
  }, []);
  if (!card) return null;
  const top = card.y + 150 > window.innerHeight ? Math.max(8, card.y - 170) : card.y;
  return (
    <div className="link-preview" role="tooltip" style={{ left: card.x, top }}>
      <div className="lp-head">
        {card.p.icon && <span className="lp-icon" aria-hidden="true">{card.p.icon}</span>}
        <strong>{card.p.title}</strong>
        <span className="lp-kind">{card.p.kind}</span>
      </div>
      {card.p.words && <p>{card.p.words}</p>}
    </div>
  );
}
