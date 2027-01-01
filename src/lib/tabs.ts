/** Rules for the open pages shown as tabs (pure). */
export const MAX_TABS = 12;

/** Opens `id`: already open stays where it is; a new one goes at the end, and the oldest tab that is not `id` goes if there are too many. */
export function openTab(tabs: readonly string[], id: string): string[] {
  if (tabs.includes(id)) return [...tabs];
  const next = [...tabs, id];
  while (next.length > MAX_TABS) next.splice(next[0] === id ? 1 : 0, 1);
  return next;
}

/** Closes `id`. `active` is the page on screen; the result says which tab to show next (null = none left) when the active one was closed. */
export function closeTab(tabs: readonly string[], id: string, active: string | null): { tabs: string[]; next: string | null } {
  const at = tabs.indexOf(id);
  if (at < 0) return { tabs: [...tabs], next: active };
  const rest = tabs.filter((t) => t !== id);
  if (active !== id) return { tabs: rest, next: active };
  return { tabs: rest, next: rest[Math.min(at, rest.length - 1)] ?? null };
}

/** Keeps only the tabs whose page still exists, in order and once each. */
export const pruneTabs = (tabs: readonly string[], exists: (id: string) => boolean): string[] => [...new Set(tabs)].filter(exists);

/** Moves the tab at `from` to `to`. */
export function moveTab(tabs: readonly string[], from: number, to: number): string[] {
  if (from < 0 || from >= tabs.length || to < 0 || to >= tabs.length || from === to) return [...tabs];
  const next = [...tabs];
  const [t] = next.splice(from, 1);
  next.splice(to, 0, t);
  return next;
}

/** A side page is allowed unless it is the page on screen. */
export const canSplit = (active: string | null, side: string | null): boolean => !!side && side !== active;
