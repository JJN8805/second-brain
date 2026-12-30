import { create } from 'zustand';
import { parseSaved, withSaved, withoutSaved, type SavedSearch } from '../lib/savedSearch';
import { newId } from '../lib/util';
import { getStorage } from './notes';
import { ask, openMenu, toast } from './ui';

const KEY = 'search.saved';
export const useSaved = create<{ items: SavedSearch[]; loaded: boolean }>(() => ({ items: [], loaded: false }));

export async function loadSaved() {
  if (useSaved.getState().loaded) return;
  useSaved.setState({ loaded: true });
  try {
    useSaved.setState({ items: parseSaved(await getStorage().getSetting(KEY)) });
  } catch (e) {
    console.warn('Saved searches', e);
  }
}
const persist = (items: SavedSearch[]) => {
  useSaved.setState({ items });
  void getStorage().setSetting(KEY, JSON.stringify(items));
};

export async function saveSearch(q: string) {
  const name = await ask({ title: 'Save this search', initial: q.slice(0, 40), okLabel: 'Save', text: 'Give it a name; it will be offered whenever the search box is empty.' });
  if (!name?.trim()) return;
  persist(withSaved(useSaved.getState().items, name, q, newId().slice(0, 12)));
  toast(`Saved the search “${name.trim()}”.`);
}
export const removeSaved = (id: string) => persist(withoutSaved(useSaved.getState().items, id));

export function deleteSavedMenu(anchor: HTMLElement) {
  const items = useSaved.getState().items;
  openMenu(anchor, items.length ? items.map((s) => ({ label: `Delete “${s.name}”`, danger: true, action: () => removeSaved(s.id) })) : [{ label: 'No saved searches', action: () => {} }]);
}
