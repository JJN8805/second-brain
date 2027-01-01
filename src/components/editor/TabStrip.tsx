import { useEffect } from 'react';
import { useNotes } from '../../store/notes';
import { closeTabAt, forgetMissingTabs, rememberTab, setSidePage, useTabs } from '../../store/tabs';
import { openMenu } from '../../store/ui';
import { navigate } from '../../lib/route';
import { pageApp } from '../../lib/office/app';
import { useFeature } from '../../store/features';
import { usePhone } from '../ui/usePhone';

/** Keeps the tab list in step with the page on screen. Renders nothing. */
export function useTabTracking(activePage: string | null) {
  const pages = useNotes((s) => s.pages);
  useEffect(() => {
    if (activePage && pages[activePage]) rememberTab(activePage);
    forgetMissingTabs((id) => !!pages[id]);
  }, [activePage, pages]);
}

const go = (id: string) => navigate(id ? { name: 'page', id } : { name: 'library' });

/** The row of open pages above the page (two or more): click to show, × or middle-click to close, right-click or Alt+click to open beside. */
export function TabStrip({ active }: { active: string | null }) {
  const tabs = useTabs((s) => s.tabs);
  const pages = useNotes((s) => s.pages);
  const on = useFeature('tabs');
  const phone = usePhone();
  if (!on || phone || tabs.length < 2) return null;
  const close = (id: string) => {
    const next = closeTabAt(id, active);
    if (next !== null) go(next);
  };
  const menu = (anchor: HTMLElement, id: string) =>
    openMenu(anchor, [
      ...(id !== active && ['doc', 'script'].includes(pageApp(pages[id]) ?? '') ? [{ label: 'Open beside', icon: null, action: () => setSidePage(id) }] : []),
      { label: 'Close', icon: null, action: () => close(id) },
      { label: 'Close the others', icon: null, action: () => tabs.filter((t) => t !== id).forEach((t) => closeTabAt(t, null)) },
    ]);
  return (
    <div className="tabstrip" role="tablist" aria-label="Open pages">
      {tabs.map((id) => (
        <div key={id} className={`tab${id === active ? ' on' : ''}`} role="presentation">
          <button
            type="button"
            role="tab"
            aria-selected={id === active}
            className="tab-title"
            title={pages[id]?.title || 'Untitled'}
            onClick={(e) => (e.altKey && id !== active && ['doc', 'script'].includes(pageApp(pages[id]) ?? '') ? setSidePage(id) : go(id))}
            onAuxClick={(e) => e.button === 1 && close(id)}
            onContextMenu={(e) => (e.preventDefault(), menu(e.currentTarget, id))}
          >
            {pages[id]?.icon ? `${pages[id].icon} ` : ''}{pages[id]?.title || 'Untitled'}
          </button>
          <button type="button" className="tab-x" aria-label={`Close ${pages[id]?.title || 'Untitled'}`} onClick={() => close(id)}>×</button>
        </div>
      ))}
    </div>
  );
}
