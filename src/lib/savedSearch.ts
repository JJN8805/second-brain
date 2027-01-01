/** Searches kept by name (pure): read back from the saved setting, repaired on the way. */
export interface SavedSearch {
  id: string;
  name: string;
  q: string;
}
export const MAX_SAVED = 30;

export function parseSaved(raw: string | null | undefined): SavedSearch[] {
  if (!raw) return [];
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(v)) return [];
  const out: SavedSearch[] = [];
  const seen = new Set<string>();
  for (const x of v) {
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    const id = typeof o.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(o.id) ? o.id : '';
    const name = typeof o.name === 'string' ? o.name.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
    const q = typeof o.q === 'string' ? o.q.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
    if (id && name && q && !seen.has(id)) {
      seen.add(id);
      out.push({ id, name, q });
    }
  }
  return out.slice(0, MAX_SAVED);
}

/** Adds a search (or, with the same name, replaces it). Returns the same list when there is nothing to keep. */
export function withSaved(list: SavedSearch[], name: string, q: string, id: string): SavedSearch[] {
  const n = name.replace(/\s+/g, ' ').trim().slice(0, 60);
  const query = q.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!n || !query) return list;
  const rest = list.filter((s) => s.name.toLowerCase() !== n.toLowerCase());
  return [...rest, { id, name: n, q: query }].slice(-MAX_SAVED);
}
export const withoutSaved = (list: SavedSearch[], id: string): SavedSearch[] => list.filter((s) => s.id !== id);
