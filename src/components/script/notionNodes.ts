/**
 * More blocks for a script page, beyond callouts and toggles (those are in `notionExtensions.ts`): a table of contents, columns,
 * a date chip, a bookmark, pictures/video/audio, a sub-page row and a button. Each is a plain element with data attributes, written so
 * that an older app version, a thumbnail and the Word/Markdown exports still show its words (a date chip's text is the date, a
 * bookmark is a link, a file or sub-page is its name). Everything read back from stored text is checked first (`lib/office/notionInline.ts`).
 */
import { Extension, InputRule, Node, mergeAttributes, type Editor, type JSONContent } from '@tiptap/react';
import { Plugin } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { dateKey, dateLabel, hostOf, isDateKey, mentionsIn, safeHttpUrl } from '../../lib/office/notionInline';
import { isSafeId } from '../../storage/validate';
import { getStorage } from '../../store/notes';
import { openWikiLink } from '../../store/wikiLinks';
import { useNotes } from '../../store/notes';
import { navigate } from '../../lib/route';
import { cleanQuery, kindOfPage, runQuery } from '../../lib/queryRun';
import { embedContent, embedText } from '../../lib/office/embed';
import { docBlock } from '../../lib/office/app';
import { nameIndex, resolveWiki } from '../../lib/linkSyntax';
import { libraryPages } from '../../lib/pages';
import { sanitizeHtml } from '../../lib/util';

/* ---------------- table of contents ---------------- */

export interface Heading {
  level: number;
  text: string;
  pos: number;
}

export function headingsOf(editor: Editor): Heading[] {
  const out: Heading[] = [];
  editor.state.doc.descendants((n, pos) => {
    if (n.type.name === 'heading') out.push({ level: n.attrs.level as number, text: n.textContent, pos });
    else if (n.type.name === 'toggle' && n.attrs.level) out.push({ level: n.attrs.level as number, text: n.firstChild?.textContent ?? '', pos });
  });
  return out;
}

export const Toc = Node.create({
  name: 'toc',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  parseHTML: () => [{ tag: 'div[data-toc]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-toc': '' }), 'Table of contents'],
  addNodeView() {
    return ({ editor }) => {
      const dom = document.createElement('div');
      dom.className = 'np-toc';
      dom.setAttribute('data-toc', '');
      dom.contentEditable = 'false';
      const render = () => {
        dom.textContent = '';
        const list = headingsOf(editor);
        if (!list.length) {
          const e = document.createElement('span');
          e.className = 'np-toc-none';
          e.textContent = 'Add headings to the page and they will be listed here.';
          dom.append(e);
          return;
        }
        for (const h of list) {
          const a = document.createElement('button');
          a.type = 'button';
          a.className = `np-toc-row l${h.level}`;
          a.textContent = h.text || 'Untitled';
          a.addEventListener('mousedown', (ev) => ev.preventDefault());
          a.addEventListener('click', () => {
            const el = editor.view.nodeDOM(h.pos);
            if (el instanceof HTMLElement) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            editor.chain().focus().setTextSelection(Math.min(h.pos + 1, editor.state.doc.content.size)).run();
          });
          dom.append(a);
        }
      };
      render();
      editor.on('update', render);
      return { dom, destroy: () => void editor.off('update', render), ignoreMutation: () => true };
    };
  },
});

/* ---------------- columns ---------------- */

export const Column = Node.create({
  name: 'column',
  content: 'block+',
  isolating: true,
  defining: true,
  parseHTML: () => [{ tag: 'div[data-column]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-column': '' }), 0],
});

export const Columns = Node.create({
  name: 'columns',
  group: 'block',
  content: 'column{2,5}',
  isolating: true,
  defining: true,
  parseHTML: () => [{ tag: 'div[data-columns]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-columns': '' }), 0],
});

/** The JSON of `n` empty columns, the first holding `first` blocks when given. */
export const columnsContent = (n: number, first?: JSONContent[]): JSONContent => ({
  type: 'columns',
  content: Array.from({ length: n }, (_v, i) => ({ type: 'column', content: i === 0 && first?.length ? first : [{ type: 'paragraph' }] })),
});

/* ---------------- a date ---------------- */

export const DateChip = Node.create({
  name: 'dateChip',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return { date: { default: '', parseHTML: (el) => (isDateKey(el.getAttribute('data-date')) ? el.getAttribute('data-date') : ''), renderHTML: (a) => ({ 'data-date': a.date }) } };
  },
  parseHTML: () => [{ tag: 'span[data-date]', getAttrs: (el) => (isDateKey((el as HTMLElement).getAttribute('data-date')) ? null : false) }],
  renderHTML: ({ node, HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { class: 'np-date' }), dateLabel(node.attrs.date as string)],
});

/* ---------------- a bookmark ---------------- */

export const Bookmark = Node.create({
  name: 'bookmark',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      url: { default: '', parseHTML: (el) => safeHttpUrl(el.getAttribute('data-url')) ?? '', renderHTML: (a) => ({ 'data-url': a.url }) },
      title: { default: '', parseHTML: (el) => (el.getAttribute('data-title') ?? '').slice(0, 200), renderHTML: (a) => ({ 'data-title': a.title }) },
    };
  },
  parseHTML: () => [{ tag: 'div[data-bookmark]', getAttrs: (el) => (safeHttpUrl((el as HTMLElement).getAttribute('data-url')) ? null : false) }],
  renderHTML: ({ node, HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-bookmark': '' }),
    ['a', { href: node.attrs.url, target: '_blank', rel: 'noopener noreferrer' }, (node.attrs.title as string) || hostOf(node.attrs.url as string)],
  ],
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div');
      dom.className = 'np-bookmark';
      dom.contentEditable = 'false';
      const a = document.createElement('a');
      a.href = safeHttpUrl(node.attrs.url) ?? '#';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      const t = document.createElement('strong');
      t.textContent = (node.attrs.title as string) || hostOf(node.attrs.url as string);
      const u = document.createElement('span');
      u.textContent = hostOf(node.attrs.url as string);
      a.append(t, u);
      dom.append(a);
      return { dom };
    };
  },
});

/* ---------------- pictures, video and audio ---------------- */

export type FileKindAttr = 'image' | 'video' | 'audio';

export const FileBlock = Node.create({
  name: 'fileBlock',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      fileId: { default: '', parseHTML: (el) => (isSafeId(el.getAttribute('data-file')) ? el.getAttribute('data-file') : ''), renderHTML: (a) => ({ 'data-file': a.fileId }) },
      kind: { default: 'image', parseHTML: (el) => (['image', 'video', 'audio'].includes(el.getAttribute('data-kind') ?? '') ? el.getAttribute('data-kind') : 'image'), renderHTML: (a) => ({ 'data-kind': a.kind }) },
      name: { default: '', parseHTML: (el) => (el.getAttribute('data-name') ?? '').slice(0, 200), renderHTML: (a) => ({ 'data-name': a.name }) },
    };
  },
  parseHTML: () => [{ tag: 'div[data-file]', getAttrs: (el) => (isSafeId((el as HTMLElement).getAttribute('data-file')) ? null : false) }],
  renderHTML: ({ node, HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes), (node.attrs.name as string) || 'File'],
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('figure');
      dom.className = 'np-file';
      dom.contentEditable = 'false';
      const id = node.attrs.fileId as string;
      const kind = node.attrs.kind as FileKindAttr;
      const name = (node.attrs.name as string) || 'File';
      let alive = true;
      const note = document.createElement('figcaption');
      note.textContent = name;
      dom.append(note);
      void getStorage()
        .imageUrl(id)
        .then((url) => {
          if (!alive) return;
          if (!url) {
            note.textContent = `${name} (the file was not found)`;
            return;
          }
          const el = kind === 'audio' ? document.createElement('audio') : kind === 'video' ? document.createElement('video') : document.createElement('img');
          if (el instanceof HTMLImageElement) {
            el.alt = name;
            el.draggable = false;
          } else {
            el.controls = true;
            el.preload = 'metadata';
          }
          el.src = url;
          dom.prepend(el);
        })
        .catch(() => alive && (note.textContent = `${name} (the file was not found)`));
      return { dom, destroy: () => void (alive = false) };
    };
  },
});

/* ---------------- a sub-page ---------------- */

export const SubPage = Node.create({
  name: 'subPage',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return { id: { default: '', parseHTML: (el) => (isSafeId(el.getAttribute('data-subpage')) ? el.getAttribute('data-subpage') : ''), renderHTML: (a) => ({ 'data-subpage': a.id }) } };
  },
  parseHTML: () => [{ tag: 'div[data-subpage]', getAttrs: (el) => (isSafeId((el as HTMLElement).getAttribute('data-subpage')) ? null : false) }],
  renderHTML: ({ node, HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes), `[[${useNotes.getState().pages[node.attrs.id as string]?.title || 'Untitled'}]]`],
  addNodeView() {
    return ({ node }) => {
      const id = node.attrs.id as string;
      const dom = document.createElement('button');
      dom.type = 'button';
      dom.className = 'np-subpage';
      dom.contentEditable = 'false';
      const paint = () => {
        const p = useNotes.getState().pages[id];
        dom.textContent = '';
        const i = document.createElement('span');
        i.className = 'np-subpage-icon';
        i.textContent = p?.icon || '📄';
        const t = document.createElement('span');
        t.className = 'np-subpage-title';
        t.textContent = p ? p.title || 'Untitled' : 'Page not found';
        dom.append(i, t);
      };
      paint();
      const off = useNotes.subscribe(paint);
      dom.addEventListener('click', () => {
        if (useNotes.getState().pages[id]) navigate({ name: 'page', id });
      });
      return { dom, destroy: off, ignoreMutation: () => true };
    };
  },
});

/* ---------------- a button ---------------- */

export type ButtonAction = 'todo' | 'text' | 'date';

export const ButtonBlock = Node.create({
  name: 'buttonBlock',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      label: { default: 'Button', parseHTML: (el) => (el.getAttribute('data-label') ?? 'Button').slice(0, 60), renderHTML: (a) => ({ 'data-label': a.label }) },
      action: { default: 'todo', parseHTML: (el) => (['todo', 'text', 'date'].includes(el.getAttribute('data-action') ?? '') ? el.getAttribute('data-action') : 'todo'), renderHTML: (a) => ({ 'data-action': a.action }) },
      text: { default: '', parseHTML: (el) => (el.getAttribute('data-text') ?? '').slice(0, 300), renderHTML: (a) => ({ 'data-text': a.text }) },
      where: { default: 'bottom', parseHTML: (el) => (el.getAttribute('data-where') === 'top' ? 'top' : 'bottom'), renderHTML: (a) => ({ 'data-where': a.where }) },
    };
  },
  parseHTML: () => [{ tag: 'div[data-button]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-button': '' }), node.attrs.label as string],
  addNodeView() {
    return ({ node, editor }) => {
      const dom = document.createElement('div');
      dom.className = 'np-button-wrap';
      dom.contentEditable = 'false';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'np-button';
      b.textContent = (node.attrs.label as string) || 'Button';
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => runButton(editor, node.attrs as { action: ButtonAction; text: string; where: 'top' | 'bottom' }));
      dom.append(b);
      return { dom, ignoreMutation: () => true };
    };
  },
});

/** What a button adds: a to-do with its text, a line of text, or today's date — at the top or the bottom of the page. */
export function runButton(editor: Editor, a: { action: ButtonAction; text: string; where: 'top' | 'bottom' }) {
  const text = a.text || (a.action === 'todo' ? 'New to-do' : '');
  const content =
    a.action === 'todo'
      ? { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }] }] }
      : a.action === 'date'
        ? { type: 'paragraph', content: [{ type: 'dateChip', attrs: { date: dateKey(new Date()) } }] }
        : { type: 'paragraph', content: text ? [{ type: 'text', text }] : [] };
  const at = a.where === 'top' ? 0 : editor.state.doc.content.size;
  editor.chain().insertContentAt(at, content).run();
}

/* ---------------- [[page]] mentions ---------------- */

/** Draws every `[[Title]]` in the text as a chip and opens the page when it is clicked (the words stay plain text, so "Linked from" and older versions are unchanged). */
export const Mentions = Extension.create({
  name: 'mentions',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations: (state) => {
            const out: Decoration[] = [];
            state.doc.descendants((n, pos) => {
              if (!n.isText || !n.text) return;
              for (const m of mentionsIn(n.text)) out.push(Decoration.inline(pos + m.index, pos + m.index + m.title.length + 4, { class: 'np-mention', 'data-mention': m.title }));
            });
            return DecorationSet.create(state.doc, out);
          },
          handleClick: (_view, _pos, event) => {
            const el = (event.target as HTMLElement | null)?.closest?.('[data-mention]');
            const raw = el?.getAttribute('data-mention')?.trim();
            if (!raw) return false;
            void openWikiLink(raw);
            return true;
          },
        },
      }),
    ];
  },
});

/* ---------------- a live search ---------------- */

/** A search written in the words of the search box (`is:script edited:week -draft path:work`), listing the pages that match, live. */
export const QueryBlock = Node.create({
  name: 'queryBlock',
  group: 'block',
  addStorage: () => ({ pageId: '' }),
  atom: true,
  draggable: true,
  addAttributes() {
    return { q: { default: '', parseHTML: (el) => cleanQuery(el.getAttribute('data-query')), renderHTML: (a) => ({ 'data-query': cleanQuery(a.q) }) } };
  },
  parseHTML: () => [{ tag: 'div[data-query]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes), `Search: ${cleanQuery(node.attrs.q)}`],
  addNodeView() {
    return ({ node, editor }) => {
      const dom = document.createElement('div');
      dom.className = 'np-query';
      dom.contentEditable = 'false';
      const q = cleanQuery(node.attrs.q);
      const paint = () => {
        const st = useNotes.getState();
        const own = (editor.storage as unknown as { queryBlock?: { pageId: string } }).queryBlock?.pageId ?? '';
        const found = runQuery(Object.values(st.pages), Object.values(st.groups), q, kindOfPage, own);
        dom.textContent = '';
        const head = document.createElement('div');
        head.className = 'np-query-head';
        head.textContent = `${q || 'Empty search'} · ${found.length}${found.length >= 50 ? '+' : ''}`;
        dom.append(head);
        for (const p of found) {
          const a = document.createElement('button');
          a.type = 'button';
          a.className = 'np-query-row';
          a.textContent = `${p.icon ? p.icon + ' ' : ''}${p.title || 'Untitled'}`;
          a.addEventListener('click', () => navigate({ name: 'page', id: p.id }));
          dom.append(a);
        }
        if (!found.length) {
          const none = document.createElement('div');
          none.className = 'np-query-none';
          none.textContent = 'No pages match.';
          dom.append(none);
        }
      };
      paint();
      let timer = 0;
      const off = useNotes.subscribe(() => {
        window.clearTimeout(timer);
        timer = window.setTimeout(paint, 400); // the pages change on every keystroke: do not redo the list each time
      });
      return { dom, destroy: () => { window.clearTimeout(timer); off(); }, ignoreMutation: () => true };
    };
  },
});

/* ---------------- another page, shown inside this one ---------------- */

/** `![[Page]]` / `![[Page#Heading]]`: the other page's text (or one section of it), read-only and live. Click the title to open it. */
export const EmbedBlock = Node.create({
  name: 'embedBlock',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      page: { default: '', parseHTML: (el) => (isSafeId(el.getAttribute('data-embed-page')) ? el.getAttribute('data-embed-page') : ''), renderHTML: (a) => ({ 'data-embed-page': a.page }) },
      heading: { default: '', parseHTML: (el) => (el.getAttribute('data-embed-heading') ?? '').slice(0, 200), renderHTML: (a) => ({ 'data-embed-heading': a.heading }) },
    };
  },
  parseHTML: () => [{ tag: 'div[data-embed]', getAttrs: (el) => (isSafeId((el as HTMLElement).getAttribute('data-embed-page')) ? null : false) }],
  renderHTML: ({ node, HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-embed': '' }), embedText(useNotes.getState().pages[node.attrs.page as string]?.title ?? '', node.attrs.heading as string)],
  addNodeView() {
    return ({ node, editor }) => {
      const id = node.attrs.page as string;
      const heading = node.attrs.heading as string;
      const dom = document.createElement('div');
      dom.className = 'np-embed';
      dom.contentEditable = 'false';
      const head = document.createElement('button');
      head.type = 'button';
      head.className = 'np-embed-head';
      const body = document.createElement('div');
      body.className = 'np-embed-body';
      dom.append(head, body);
      const paint = () => {
        const own = (editor.storage as unknown as { queryBlock?: { pageId: string } }).queryBlock?.pageId ?? '';
        const p = useNotes.getState().pages[id];
        head.textContent = p ? `${p.icon ? p.icon + ' ' : ''}${p.title || 'Untitled'}${heading ? ' › ' + heading : ''}` : 'Page not found';
        const note = p && docBlock(p.blocks);
        const shown = !p || id === own ? null : note ? embedContent(note.html, heading) : embedContent(p.blocks.map((b) => (b.type === 'note' ? b.html : '')).join(''), heading);
        body.innerHTML = shown === null ? '' : sanitizeHtml(shown);
        if (shown === null) {
          const m = document.createElement('p');
          m.className = 'np-embed-none';
          m.textContent = !p ? 'This page is gone.' : id === own ? 'A page cannot show itself.' : `There is no heading “${heading}” on that page.`;
          body.append(m);
        }
      };
      paint();
      let timer = 0;
      const off = useNotes.subscribe(() => {
        window.clearTimeout(timer);
        timer = window.setTimeout(paint, 400);
      });
      head.addEventListener('click', () => {
        if (useNotes.getState().pages[id]) navigate({ name: 'page', id });
      });
      return { dom, destroy: () => { window.clearTimeout(timer); off(); }, ignoreMutation: () => true };
    };
  },
  addInputRules() {
    return [
      new InputRule({
        find: /!\[\[([^\]\n|#]{1,200})(?:#([^\]\n|]{1,200}))?\]\]$/,
        handler: ({ state, range, match, chain }) => {
          const title = match[1].trim();
          const target = resolveWiki(title, nameIndex(libraryPages(useNotes.getState().pages))).page;
          if (!target) return null;
          const $from = state.doc.resolve(range.from);
          if ($from.parent.textContent.slice(0, range.from - $from.start()).trim()) return null; // only at the start of a line
          chain().deleteRange(range).insertContent({ type: 'embedBlock', attrs: { page: target.id, heading: (match[2] ?? '').trim() } }).run();
        },
      }),
    ];
  },
});
