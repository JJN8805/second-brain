import { beforeEach, describe, expect, it, vi } from 'vitest';

// nav.ts listens on `window`, which vitest's node environment does not have: give it a bare event target before it loads.
const win = new EventTarget();
vi.stubGlobal('window', win);

const { closeNav, openNav, useNav } = await import('../src/store/nav');

beforeEach(() => closeNav());
const goBack = () => win.dispatchEvent(new Event('hashchange'));

describe('the search box and the command palette close when the page changes under them', () => {
  it('Back (a hash change) closes the search box', () => {
    openNav('switcher');
    goBack();
    expect(useNav.getState().open).toBeNull();
  });
  it('and the command palette', () => {
    openNav('commands');
    goBack();
    expect(useNav.getState().open).toBeNull();
  });
  it('leaves the outline, graph and 3D overlays open', () => {
    for (const o of ['outline', 'graph', 'space'] as const) {
      openNav(o);
      goBack();
      expect(useNav.getState().open).toBe(o);
    }
  });
  it('does nothing when nothing is open', () => {
    goBack();
    expect(useNav.getState().open).toBeNull();
  });
});
