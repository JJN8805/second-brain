import { create } from 'zustand';
import { closeTab, openTab, pruneTabs } from '../lib/tabs';

/** Open pages as tabs, and the page shown beside the one on screen. Kept while the app is open, not saved. */
export const useTabs = create<{ tabs: string[]; side: string | null }>(() => ({ tabs: [], side: null }));

export const rememberTab = (id: string) => useTabs.setState((s) => (s.tabs.includes(id) ? s : { tabs: openTab(s.tabs, id) }));
export const forgetMissingTabs = (exists: (id: string) => boolean) =>
  useTabs.setState((s) => {
    const tabs = pruneTabs(s.tabs, exists);
    const side = s.side && exists(s.side) ? s.side : null;
    return tabs.length === s.tabs.length && side === s.side ? s : { tabs, side };
  });

/** Closes a tab; returns the page to go to when the active one was closed ('' = the library), or null when the screen should stay. */
export function closeTabAt(id: string, active: string | null): string | null {
  const r = closeTab(useTabs.getState().tabs, id, active);
  useTabs.setState((s) => ({ tabs: r.tabs, side: s.side === id ? null : s.side }));
  return active === id ? r.next ?? '' : null;
}

export const setSidePage = (id: string | null) => useTabs.setState({ side: id });
