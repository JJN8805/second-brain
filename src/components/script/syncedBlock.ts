/**
 * A synced block: one piece of content shown on several pages and edited in any of them, as in Notion. The content lives on the page
 * where it was made (`doc.synced[id]`, saved like the rest of that page, so it syncs and backs up with it); a copy elsewhere is a
 * small node (`data-synced-page`, `data-synced`) that holds a live editor on that content. Deleting the original page leaves the copies
 * saying so, not losing anything silently.
 */
import { Node, mergeAttributes, Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { docBlock } from '../../lib/office/app';
import { isSafeId } from '../../storage/validate';
import { updateBlock, useNotes } from '../../store/notes';
import type { NoteBlock } from '../../types';
import { richExtensions } from '../blocks/richText';
import { newId } from '../../lib/util';

const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

export const syncedHtml = (page: string, id: string): string | null => {
  const html = docBlock(useNotes.getState().pages[page]?.blocks ?? [])?.doc?.synced?.[id];
  return typeof html === 'string' ? html : null;
};

/** Writes the content of a synced block back to the page that owns it. */
export function saveSynced(page: string, id: string, html: string) {
  const note = docBlock(useNotes.getState().pages[page]?.blocks ?? []);
  if (!note) return;
  updateBlock<NoteBlock>(page, note.id, (b) => {
    if (b.doc) b.doc = { ...b.doc, synced: { ...(b.doc.synced ?? {}), [id]: html } };
  }, { history: { key: 'synced:' + id } });
}

/** Makes a new synced block on `page` (its own first content) and returns the node's attributes. */
export function makeSynced(page: string, html = '<p></p>'): { page: string; id: string } {
  const id = 's' + newId().slice(0, 8);
  saveSynced(page, id, html);
  return { page, id };
}

/** Every synced block on any page here, for "use an existing one": where it lives, its id and its first words. */
export function allSynced(): { page: string; id: string; title: string; preview: string }[] {
  const out: { page: string; id: string; title: string; preview: string }[] = [];
  for (const p of Object.values(useNotes.getState().pages)) {
    const synced = docBlock(p.blocks)?.doc?.synced;
    if (synced) for (const [id, html] of Object.entries(synced)) out.push({ page: p.id, id, title: p.title || 'Untitled', preview: textOf(html).slice(0, 50) || 'Empty' });
  }
  return out.slice(0, 40);
}

export const SyncedBlock = Node.create({
  name: 'syncedBlock',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      page: { default: '', parseHTML: (el) => (isSafeId(el.getAttribute('data-synced-page')) ? el.getAttribute('data-synced-page') : ''), renderHTML: (a) => ({ 'data-synced-page': a.page }) },
      id: { default: '', parseHTML: (el) => (isSafeId(el.getAttribute('data-synced')) ? el.getAttribute('data-synced') : ''), renderHTML: (a) => ({ 'data-synced': a.id }) },
    };
  },
  parseHTML: () => [{ tag: 'div[data-synced]', getAttrs: (el) => (isSafeId((el as HTMLElement).getAttribute('data-synced')) && isSafeId((el as HTMLElement).getAttribute('data-synced-page')) ? null : false) }],
  renderHTML: ({ node, HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes), textOf(syncedHtml(node.attrs.page as string, node.attrs.id as string) ?? '')],
  addNodeView() {
    return ({ node }) => {
      const page = node.attrs.page as string;
      const id = node.attrs.id as string;
      const dom = document.createElement('div');
      dom.className = 'np-synced';
      const tag = document.createElement('div');
      tag.className = 'np-synced-tag';
      tag.contentEditable = 'false';
      const host = document.createElement('div');
      host.className = 'np-synced-body';
      dom.append(tag, host);
      const original = () => syncedHtml(page, id);
      const paintTag = () => {
        const p = useNotes.getState().pages[page];
        tag.textContent = original() === null ? 'Synced block: the original is gone' : `Synced block · from ${p?.title || 'Untitled'}`;
      };
      paintTag();
      let inner: Editor | null = null;
      if (original() !== null) {
        inner = new Editor({
          element: host,
          extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] } }), TaskList, TaskItem.configure({ nested: true }), ...richExtensions],
          content: original() ?? '',
          editorProps: { attributes: { class: 'body prose np-prose' } },
          onUpdate: ({ editor }) => saveSynced(page, id, editor.getHTML()),
        });
      }
      // Ctrl+End / Ctrl+Home inside a nested editor would jump to the end of the whole page's editor; keep them in this block.
      host.addEventListener('keydown', (e) => {
        if (!(e.ctrlKey || e.metaKey) || e.shiftKey || (e.key !== 'End' && e.key !== 'Home') || !inner || inner.isDestroyed) return;
        e.preventDefault();
        inner.commands.focus(e.key === 'End' ? 'end' : 'start');
      });
      const off = useNotes.subscribe(() => {
        paintTag();
        const now = original();
        if (inner && !inner.isDestroyed && now !== null && !inner.isFocused && inner.getHTML() !== now) inner.commands.setContent(now, { emitUpdate: false });
      });
      return {
        dom,
        stopEvent: () => true, // the inner editor handles every key and pointer event
        ignoreMutation: () => true,
        destroy: () => {
          off();
          inner?.destroy();
        },
      };
    };
  },
});
