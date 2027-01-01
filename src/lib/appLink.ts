/**
 * Addresses that open or add to Second Brain from outside it (pure): `secondbrain://open?page=<id>`, `secondbrain://open?title=…&heading=…`,
 * `secondbrain://new?title=…&text=…`, `secondbrain://search?q=…`, `secondbrain://today`. Whatever arrives this way is untrusted: every
 * piece is checked and capped here, and the app asks before it adds anything (see store/appLinks.ts). `secondbrain://pair` is the sync
 * pairing link and is read elsewhere (lib/pairing.ts), never here.
 */
import { isSafeId } from '../storage/validate';

export type AppLink =
  | { kind: 'open'; page?: string; title?: string; heading?: string; block?: string }
  | { kind: 'new'; title: string; text: string }
  | { kind: 'search'; q: string }
  | { kind: 'today' };

const one = (s: string | null, max: number): string => (s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, max);

/** What an address means, or null when it is not one of ours or is not well formed. */
export function parseAppLink(raw: string): AppLink | null {
  const t = raw.trim();
  if (t.length > 8000) return null;
  const m = /^secondbrain:\/\/([a-z]+)\/?(?:\?(.*))?$/i.exec(t);
  if (!m) return null;
  let q: URLSearchParams;
  try {
    q = new URLSearchParams(m[2] ?? '');
  } catch {
    return null;
  }
  switch (m[1].toLowerCase()) {
    case 'open': {
      const page = q.get('page');
      const title = one(q.get('title'), 200).trim();
      if (page !== null && !isSafeId(page)) return null;
      if (!page && !title) return null;
      const block = q.get('block');
      const heading = one(q.get('heading'), 200).trim();
      return { kind: 'open', ...(page ? { page } : {}), ...(!page && title ? { title } : {}), ...(heading ? { heading } : {}), ...(block && isSafeId(block) ? { block } : {}) };
    }
    case 'new': {
      const text = one(q.get('text'), 4000).trim();
      const title = one(q.get('title'), 200).replace(/\s+/g, ' ').trim();
      return text || title ? { kind: 'new', title, text: text || title } : null;
    }
    case 'search': {
      const s = one(q.get('q'), 200).trim();
      return s ? { kind: 'search', q: s } : null;
    }
    case 'today':
      return { kind: 'today' };
    default:
      return null;
  }
}

/** The address that opens a page (and a heading or a box on it). */
export function openLink(pageId: string, place?: { heading?: string; block?: string }): string {
  const q = new URLSearchParams({ page: pageId });
  if (place?.block) q.set('block', place.block);
  else if (place?.heading) q.set('heading', place.heading);
  return `secondbrain://open?${q.toString()}`;
}

/** The address that offers to add a note (for a bookmarklet or a shortcut). */
export function newLink(text: string, title = ''): string {
  const q = new URLSearchParams({ text });
  if (title) q.set('title', title);
  return `secondbrain://new?${q.toString()}`;
}
