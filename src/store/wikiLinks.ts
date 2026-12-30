/** Following, copying and repairing [[links]]: opening a link (to a page, a heading or a box), copying one, keeping links right when a page is renamed, and turning a plain mention into a link. */
import { aliasesOf, formatLink, linkFirstMention, linkSafeTitle, nameIndex, normName, renameLinksIn, resolveWiki, unlinkedMentions, type Mention } from '../lib/linkSyntax';
import { outline } from '../lib/links';
import { isTemplate, libraryPages } from '../lib/pages';
import { docBlock } from '../lib/office/app';
import { followLink } from './boxLinks';
import { mutatePage, undo, updateBlock, useNotes } from './notes';
import { toast } from './ui';
import type { NoteBlock } from '../types';

/** Waits (up to about a second) for something to be on screen, then calls `then` with it. */
function whenThere(find: () => HTMLElement | null, then: (el: HTMLElement) => void) {
  let tries = 0;
  const look = () => {
    const el = find();
    if (el) then(el);
    else if (++tries < 40) window.setTimeout(look, 30);
  };
  look();
}

const headingEl = (text: string): HTMLElement | null => {
  const want = normName(text);
  for (const el of document.querySelectorAll<HTMLElement>('.np-editor h1, .np-editor h2, .np-editor h3, .np-editor [data-toggle] > [data-toggle-title], .np-editor [data-toggle] > :first-child')) {
    if (normName(el.textContent ?? '') === want) return el;
  }
  return null;
};

/** Opens what the inside of a `[[link]]` means. Returns false (with a note) when no page has that name. */
export async function openWikiLink(raw: string, from?: string): Promise<boolean> {
  const pages = useNotes.getState().pages;
  const w = resolveWiki(raw, nameIndex(libraryPages(pages)));
  if (!w.page) {
    toast(`No page is called “${w.title || raw.trim()}” yet.`);
    return false;
  }
  const page = w.page;
  if (page.id !== from) {
    const { navigate } = await import('../lib/route'); // loaded when needed: it reads the window address
    navigate({ name: 'page', id: page.id });
  }
  if (w.block) {
    await followLink({ page: page.id, block: w.block });
  } else if (w.heading) {
    const heading = w.heading;
    if (docBlock(page.blocks)) {
      whenThere(() => headingEl(heading), (el) => el.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    } else {
      const hit = outline(page).find((o) => normName(o.text) === normName(heading));
      if (hit) await followLink({ page: page.id, block: hit.blockId });
      else toast(`Opened “${page.title || 'Untitled'}”; it has no heading “${heading}”.`);
    }
  }
  return true;
}

/** Puts a link to a page (or a heading, or a box) on the clipboard. */
export async function copyWikiLink(pageId: string, place?: { heading?: string; block?: string }): Promise<void> {
  const page = useNotes.getState().pages[pageId];
  const title = linkSafeTitle(page?.title ?? '');
  if (!page || !title) return void toast('Give the page a name first; a link is written with it.');
  const text = formatLink(title, place);
  try {
    await navigator.clipboard.writeText(text);
    toast(`Copied ${text}`);
  } catch {
    toast(`Couldn’t reach the clipboard. The link is ${text}`, undefined, 9000);
  }
}

/* ---------------- renaming ---------------- */

const editing = new Map<string, string>();
/** Call when someone starts typing in a page's title: remembers what it was. */
export const beginTitleEdit = (pageId: string) => {
  if (!editing.has(pageId)) editing.set(pageId, useNotes.getState().pages[pageId]?.title ?? '');
};
/** Call when they finish (the field loses focus): links to the old title are rewritten to the new one. */
export function endTitleEdit(pageId: string) {
  const old = editing.get(pageId);
  editing.delete(pageId);
  const now = useNotes.getState().pages[pageId]?.title;
  if (old !== undefined && now !== undefined) renameLinks(pageId, old, now);
}

/** Rewrites [[old title]] (also with #place or |words) on every page to the new title, when the renamed page is the one that old title meant. Returns how many pages changed. */
export function renameLinks(pageId: string, oldTitle: string, newTitle: string): number {
  const from = oldTitle.trim();
  const to = linkSafeTitle(newTitle);
  if (!from || !to || normName(from) === normName(to) || /[\[\]|\n]/.test(from)) return 0;
  const pages = useNotes.getState().pages;
  const me = pages[pageId];
  if (!me || isTemplate(me)) return 0;
  // Only if the old title meant this page (a second page with the same title may have been the one people linked to).
  const before = nameIndex(libraryPages({ ...pages, [pageId]: { ...me, title: from } }));
  if (before.get(normName(from))?.id !== pageId) return 0;
  let changed = 0;
  for (const p of Object.values(pages)) {
    const next = renameLinksIn(p.blocks, from, to);
    if (next === p.blocks) continue;
    changed++;
    mutatePage(p.id, (d) => void (d.blocks = next as never), { history: 'none' });
  }
  if (changed) toast(`Updated the links to “${to}” on ${changed} page${changed === 1 ? '' : 's'}.`);
  return changed;
}

/* ---------------- aliases ---------------- */

/** Sets the other names of a script page or database. */
export function setAliases(pageId: string, aliases: string[]) {
  const note = docBlock(useNotes.getState().pages[pageId]?.blocks ?? []);
  if (!note) return;
  const mine = useNotes.getState().pages[pageId];
  const taken = new Set(libraryPages(useNotes.getState().pages).filter((p) => p.id !== pageId).map((p) => normName(p.title)));
  const seen = new Set<string>();
  const clean = aliases
    .map((a) => linkSafeTitle(a))
    .filter((a): a is string => !!a && !taken.has(normName(a)) && normName(a) !== normName(mine?.title ?? ''))
    .filter((a) => !seen.has(normName(a)) && !!seen.add(normName(a)));
  updateBlock<NoteBlock>(pageId, note.id, (b) => {
    if (!b.doc) return;
    const next = { ...b.doc };
    if (clean.length) next.aliases = clean.slice(0, 10);
    else delete next.aliases;
    b.doc = next;
  });
}
export const currentAliases = (pageId: string): string[] => aliasesOf(useNotes.getState().pages[pageId]);

/* ---------------- unlinked mentions ---------------- */

/** Writes a link where a page's name was only written as words. One undo step on the page that changed (the toast's Undo). */
export function linkMention(targetId: string, m: Mention) {
  const pages = useNotes.getState().pages;
  const target = pages[targetId];
  const source = pages[m.pageId];
  if (!target || !source) return;
  const block = source.blocks.find((b) => b.id === m.blockId);
  if (!block || block.type !== 'note') return void toast('That text has changed; look again.');
  const html = linkFirstMention(block.html, m.matched, target.title);
  if (html === block.html) return void toast('That text has changed; look again.');
  updateBlock<NoteBlock>(m.pageId, m.blockId, (b) => void (b.html = html));
  toast(`Linked “${m.matched}” on ${source.title || 'Untitled'}.`, { label: 'Undo', run: () => void undo(m.pageId) });
}

export const mentionsOf = (pageId: string): Mention[] => unlinkedMentions(pageId, useNotes.getState().pages);
