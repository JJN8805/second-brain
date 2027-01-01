import { describe, expect, it } from 'vitest';
import { MAX_TABS, canSplit, closeTab, moveTab, openTab, pruneTabs } from '../src/lib/tabs';

describe('tabs', () => {
  it('opens a page once and keeps order', () => {
    expect(openTab(['a', 'b'], 'c')).toEqual(['a', 'b', 'c']);
    expect(openTab(['a', 'b'], 'a')).toEqual(['a', 'b']);
  });
  it('drops the oldest tab when there are too many, never the one just opened', () => {
    const many = Array.from({ length: MAX_TABS }, (_, i) => 't' + i);
    const next = openTab(many, 'new');
    expect(next).toHaveLength(MAX_TABS);
    expect(next[next.length - 1]).toBe('new');
    expect(next).not.toContain('t0');
  });
  it('closing the active tab moves to its neighbour, else to the library', () => {
    expect(closeTab(['a', 'b', 'c'], 'b', 'b')).toEqual({ tabs: ['a', 'c'], next: 'c' });
    expect(closeTab(['a', 'b', 'c'], 'c', 'c')).toEqual({ tabs: ['a', 'b'], next: 'b' });
    expect(closeTab(['a'], 'a', 'a')).toEqual({ tabs: [], next: null });
    expect(closeTab(['a', 'b'], 'a', 'b')).toEqual({ tabs: ['b'], next: 'b' });
    expect(closeTab(['a', 'b'], 'zz', 'b')).toEqual({ tabs: ['a', 'b'], next: 'b' });
  });
  it('forgets pages that are gone and moves tabs', () => {
    expect(pruneTabs(['a', 'b', 'a', 'c'], (id) => id !== 'b')).toEqual(['a', 'c']);
    expect(moveTab(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveTab(['a', 'b'], 5, 0)).toEqual(['a', 'b']);
  });
  it('does not show a page beside itself', () => {
    expect(canSplit('a', 'a')).toBe(false);
    expect(canSplit('a', null)).toBe(false);
    expect(canSplit('a', 'b')).toBe(true);
  });
});
