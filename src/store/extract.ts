/** Moving words between script pages: pull a selection out into a new sub-page, or merge one page into another. */
import { DOMSerializer } from '@tiptap/pm/model';
import type { Editor } from '@tiptap/react';
import type { NoteBlock } from '../types';
import { renameLinksIn } from '../lib/linkSyntax';
import { mergedHtml, titleFromHtml } from '../lib/pageMerge';
import { pageApp } from '../lib/office/app';
import { quickSearch } from '../lib/quickSearch';
import { libraryPages } from '../lib/pages';
import { sanitizeHtml } from '../lib/util';
import { flushPage } from './notes/save';
import { deletePage, mutatePage, updateBlock, useNotes } from './notes';
import { createSubPage, textBoxOf } from './subpages';
import { ask, confirmDanger, openMenuAt, toast } from './ui';

/** The selected content as html (sanitised), or '' when nothing is selected. */
export function selectedHtml(editor: Editor): string {
  const { from, to, empty } = editor.state.selection;
  if (empty) return '';
  const frag = DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.state.doc.slice(from, to).content);
  const div = document.createElement('div');
  div.append(frag);
  return sanitizeHtml(div.innerHTML);
}

/** Replaces the selection with a row for a new page that holds it. Returns the new page's id, or null. */
export function extractSelection(editor: Editor, parentId: string): string | null {
  const html = selectedHtml(editor);
  if (!html.trim() || !parentId) return null;
  const child = createSubPage(parentId, titleFromHtml(html));
  const box = textBoxOf(child.id);
  if (box) updateBlock<NoteBlock>(child.id, box.id, (b) => void (b.html = html), { history: 'none' });
  editor.chain().focus().insertContent({ type: 'subPage', attrs: { id: child.id } }).run();
  // the parent must hold the row before the child leaves the library lists
  void flushPage(parentId);
  toast(`Moved the selection to a new page${child.title ? ` “${child.title}”` : ''}.`);
  return child.id;
}

/** Adds `sourceId`'s text to the end of `targetId` under the source's title, points every link at the source to the target, then trashes the source. */
export async function mergePages(sourceId: string, targetId: string): Promise<boolean> {
  const pages = useNotes.getState().pages;
  const source = pages[sourceId];
  const target = pages[targetId];
  const from = source && textBoxOf(sourceId);
  const into = target && textBoxOf(targetId);
  if (!source || !target || sourceId === targetId || !from || !into) return false;
  updateBlock<NoteBlock>(targetId, into.id, (b) => void (b.html = mergedHtml(b.html, source.title, from.html)));
  const oldTitle = source.title.trim();
  const newTitle = target.title.trim();
  if (oldTitle && newTitle && oldTitle !== newTitle) {
    for (const p of Object.values(useNotes.getState().pages)) {
      if (p.id === sourceId || p.id === targetId) continue;
      const next = renameLinksIn(p.blocks, oldTitle, newTitle);
      if (next !== p.blocks) mutatePage(p.id, (d) => void (d.blocks = next as never), { history: 'none' });
    }
  }
  await flushPage(targetId);
  await deletePage(sourceId, { quiet: true });
  toast(`Merged “${oldTitle || 'Untitled'}” into “${newTitle || 'Untitled'}”. The old page is in the Trash.`);
  return true;
}

/** Asks which page to merge into (type a few words), then confirms. */
export async function mergeFlow(sourceId: string): Promise<void> {
  const source = useNotes.getState().pages[sourceId];
  if (!source || !textBoxOf(sourceId)) return void toast('Only a script page can be merged.');
  const words = await ask({ title: 'Merge this page into…', text: 'Type a few words of the other page’s title.', okLabel: 'Find', placeholder: 'Page title' });
  if (!words?.trim()) return;
  const pool = libraryPages(useNotes.getState().pages).filter((p) => p.id !== sourceId && ['doc', 'script'].includes(pageApp(p) ?? ''));
  const hits = quickSearch(pool, words.trim(), 8);
  if (!hits.length) return void toast('No script page matches that.');
  const choose = async (targetId: string) => {
    const t = useNotes.getState().pages[targetId];
    const ok = await confirmDanger('Merge pages?', `“${source.title || 'Untitled'}” will be added to the end of “${t?.title || 'Untitled'}” and moved to the Trash. Links to it will point to the other page.`, 'Merge');
    if (ok) await mergePages(sourceId, targetId);
  };
  openMenuAt(document.body, window.innerWidth / 2, window.innerHeight / 3, hits.map((h) => ({ label: h.page.title || 'Untitled', icon: null, action: () => void choose(h.page.id) })));
}
