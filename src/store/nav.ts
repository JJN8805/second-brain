import { create } from 'zustand';

/** Which navigation overlay is open: the command palette (Ctrl+P), the quick switcher (Ctrl+O), the page outline, the link graph, or a page in 3D. */
export type NavOverlay = 'commands' | 'switcher' | 'outline' | 'graph' | 'space' | null;

export const useNav = create<{ open: NavOverlay }>(() => ({ open: null }));

export const openNav = (open: Exclude<NavOverlay, null>) => useNav.setState({ open });
export const closeNav = () => useNav.setState({ open: null });

// Going back or forward (the phone's Back button, Alt+Left) changes the page under an open search box or command palette, so it closes
// with it: otherwise it stays on top of a page it was not opened from. The bigger overlays (outline, graph, 3D) are left alone.
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const o = useNav.getState().open;
    if (o === 'commands' || o === 'switcher') closeNav();
  });
}
