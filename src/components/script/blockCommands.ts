/** Changing the block under the cursor into another kind (the "/" menu and "Turn into" both use this). */
import type { Editor } from '@tiptap/react';
import '@tiptap/extension-table';
import { TextSelection } from '@tiptap/pm/state';
import type { BlockKind } from '../../lib/office/notionBlocks';
import { dateKey, safeHttpUrl } from '../../lib/office/notionInline';
import { createSubPage } from '../../store/subpages';
import { flushPage } from '../../store/notes/save';
import { pickFile, storeScriptFile } from '../../store/scriptFiles';
import { ask, openMenuAt, toast } from '../../store/ui';
import { allSynced, makeSynced } from './syncedBlock';
import { columnsContent, type ButtonAction } from './notionNodes';
import { navigate } from '../../lib/route';
import { fillVariables } from '../../lib/templateVars';
import { isTemplate, libraryPages } from '../../lib/pages';
import { quickSearch } from '../../lib/quickSearch';
import { sanitizeHtml, textToHtml, blockText } from '../../lib/util';
import { useNotes } from '../../store/notes';
import { cleanQuery } from '../../lib/queryRun';

/** Makes the text block that holds the cursor the title of a new toggle. */
export function makeToggle(editor: Editor, level = 0): boolean {
  const { state, view } = editor;
  const { $from } = state.selection;
  const block = $from.parent;
  if (!block.isTextblock || !state.schema.nodes.toggle) return false;
  const start = $from.before();
  const toggle = state.schema.nodes.toggle.create({ open: true, level }, state.schema.nodes.toggleTitle.create(null, block.content));
  const tr = state.tr.replaceWith(start, start + block.nodeSize, toggle);
  tr.setSelection(TextSelection.near(tr.doc.resolve(start + 2)));
  view.dispatch(tr);
  return true;
}

/** Turns the block at the cursor into `kind` (a divider is added below instead; a page link starts the "[[" picker). `pageId` is the page being edited (sub-pages and synced blocks need it). */
export function applyBlock(editor: Editor, kind: BlockKind, pageId = ''): void {
  const chain = () => editor.chain().focus();
  switch (kind) {
    case 'text': chain().clearNodes().run(); break;
    case 'h1': chain().clearNodes().setHeading({ level: 1 }).run(); break;
    case 'h2': chain().clearNodes().setHeading({ level: 2 }).run(); break;
    case 'h3': chain().clearNodes().setHeading({ level: 3 }).run(); break;
    case 'todo': chain().clearNodes().toggleTaskList().run(); break;
    case 'bullet': chain().clearNodes().toggleBulletList().run(); break;
    case 'number': chain().clearNodes().toggleOrderedList().run(); break;
    case 'quote': chain().clearNodes().toggleBlockquote().run(); break;
    case 'code': chain().clearNodes().setCodeBlock().run(); break;
    case 'callout': chain().clearNodes().wrapIn('callout').run(); break;
    case 'toggle': chain().clearNodes().run(); makeToggle(editor); break;
    case 'divider': chain().setHorizontalRule().run(); break;
    case 'link': chain().insertContent('[[').run(); break;
    case 'th1': case 'th2': case 'th3': chain().clearNodes().run(); makeToggle(editor, Number(kind[2])); break;
    case 'toc': chain().insertContent({ type: 'toc' }).run(); break;
    case 'col2': case 'col3': intoColumns(editor, kind === 'col2' ? 2 : 3); break;
    case 'table': chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(); break;
    case 'date': chain().insertContent({ type: 'dateChip', attrs: { date: dateKey(new Date()) } }).insertContent(' ').run(); break;
    case 'bookmark': void addBookmark(editor); break;
    case 'query': void addQuery(editor); break;
    case 'embed': void addEmbed(editor, pageId); break;
    case 'math': chain().insertContent({ type: 'mathBlock', attrs: { tex: 'E = mc^2' } }).run(); break;
    case 'diagram': chain().insertContent({ type: 'diagramBlock', attrs: { src: 'graph TD\n  A[Start] --> B[Next]' } }).run(); break;
    case 'template': addTemplate(editor, pageId); break;
    case 'media': void addMedia(editor); break;
    case 'subpage': addSubPage(editor, pageId); break;
    case 'button': void addButton(editor); break;
    case 'synced': addSynced(editor, pageId); break;
  }
}

/** Wraps the block at the cursor in `n` columns (its words in the first, the others empty). */
function intoColumns(editor: Editor, n: number) {
  const { $from } = editor.state.selection;
  const at = topBlockAt(editor, $from.pos);
  const node = at ? editor.state.doc.nodeAt(at.from) : null;
  if (!at || !node) return;
  if (node.type.name === 'columns') return;
  editor.chain().focus().insertContentAt({ from: at.from, to: at.to }, columnsContent(n, [node.toJSON()])).run();
}

/** Offers the saved templates and inserts the chosen one at the cursor with `{{date}}`, `{{time}}` and `{{title}}` filled in. */
function addTemplate(editor: Editor, pageId: string) {
  const st = useNotes.getState();
  const templates = Object.values(st.pages).filter(isTemplate).sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  const at = editor.view.coordsAtPos(editor.state.selection.from);
  if (!templates.length) return void toast('You have no templates yet. Save a page as a template from its ⋯ menu.');
  const title = st.pages[pageId]?.title ?? '';
  openMenuAt(document.body, at.left, at.bottom, templates.slice(0, 40).map((t) => ({
    label: t.title || 'Untitled template',
    icon: null,
    action: () => {
      const now = new Date();
      const html = t.blocks.map((b) => (b.type === 'note' && b.html ? b.html : b.type === 'note' ? '' : textToHtml(blockText(b)))).filter(Boolean).join('');
      editor.chain().focus().insertContent(sanitizeHtml(fillVariables(html, { title, now }, true))).run();
    },
  })));
}

/** Asks for the other page's title (add "#Heading" for one section), then shows it here. */
async function addEmbed(editor: Editor, pageId: string) {
  const raw = await ask({ title: 'Show a page here', text: 'Type the title of the page. Add #Heading to show only that section.', okLabel: 'Find', placeholder: 'Garden plan#Beds' });
  if (!raw?.trim()) return;
  const [titleWords, ...rest] = raw.split('#');
  const heading = rest.join('#').trim().slice(0, 200);
  const pool = libraryPages(useNotes.getState().pages).filter((p) => p.id !== pageId);
  const hits = quickSearch(pool, titleWords.trim(), 8);
  if (!hits.length) return void toast('No page matches that.');
  const put = (id: string) => editor.chain().focus().insertContent({ type: 'embedBlock', attrs: { page: id, heading } }).run();
  if (hits.length === 1) return put(hits[0].page.id);
  const at = editor.view.coordsAtPos(editor.state.selection.from);
  openMenuAt(document.body, at.left, at.bottom, hits.map((h) => ({ label: h.page.title || 'Untitled', icon: null, action: () => put(h.page.id) })));
}

async function addQuery(editor: Editor) {
  const raw = await ask({ title: 'Live search', text: 'Words to find, with is:script, edited:week, path:Group, -word, "a phrase" or /regex/.', okLabel: 'Add', placeholder: 'edited:week -draft' });
  const q = cleanQuery(raw);
  if (!q) return;
  editor.chain().focus().insertContent({ type: 'queryBlock', attrs: { q } }).run();
}

async function addBookmark(editor: Editor) {
  const raw = await ask({ title: 'Bookmark', text: 'Paste a link. Nothing is fetched: the card shows the address.', okLabel: 'Add', placeholder: 'https://…' });
  if (!raw?.trim()) return;
  const url = safeHttpUrl(raw);
  if (!url) return void toast('That is not a web address (it must start with http or https).');
  editor.chain().focus().insertContent({ type: 'bookmark', attrs: { url, title: '' } }).run();
}

async function addMedia(editor: Editor) {
  const file = await pickFile('image/*,video/*,audio/*');
  if (!file) return;
  const stored = await storeScriptFile(file);
  if (stored) editor.chain().focus().insertContent({ type: 'fileBlock', attrs: stored }).run();
}

function addSubPage(editor: Editor, pageId: string) {
  if (!pageId) return;
  const child = createSubPage(pageId);
  editor.chain().focus().insertContent({ type: 'subPage', attrs: { id: child.id } }).run();
  // the parent must hold the row before the child leaves the library lists, so save it first
  void flushPage(pageId).then(() => navigate({ name: 'page', id: child.id }));
}

async function addButton(editor: Editor) {
  const label = await ask({ title: 'New button', text: 'What should the button say?', okLabel: 'Next', placeholder: 'Add a task' });
  if (!label?.trim()) return;
  const at = editor.view.coordsAtPos(editor.state.selection.from);
  const choose = (action: ButtonAction, where: 'top' | 'bottom') => async () => {
    const text = action === 'date' ? '' : (await ask({ title: 'What does it add?', okLabel: 'Create', placeholder: action === 'todo' ? 'The to-do text' : 'The text' })) ?? '';
    editor.chain().focus().insertContent({ type: 'buttonBlock', attrs: { label: label.trim().slice(0, 60), action, text: text.slice(0, 300), where } }).run();
  };
  openMenuAt(document.body, at.left, at.bottom, [
    { heading: 'When pressed, add…' },
    { label: 'A to-do at the bottom', icon: null, action: choose('todo', 'bottom') },
    { label: 'A to-do at the top', icon: null, action: choose('todo', 'top') },
    { label: 'A line of text at the bottom', icon: null, action: choose('text', 'bottom') },
    { label: 'Today’s date at the bottom', icon: null, action: choose('date', 'bottom') },
  ]);
}

function addSynced(editor: Editor, pageId: string) {
  if (!pageId) return;
  const at = editor.view.coordsAtPos(editor.state.selection.from);
  const others = allSynced();
  openMenuAt(document.body, at.left, at.bottom, [
    { label: 'New synced block', icon: null, action: () => editor.chain().focus().insertContent({ type: 'syncedBlock', attrs: makeSynced(pageId) }).run() },
    ...(others.length ? [{ heading: 'Or show one that exists' } as const] : []),
    ...others.map((o) => ({ label: `${o.preview} — ${o.title}`, icon: null, action: () => editor.chain().focus().insertContent({ type: 'syncedBlock', attrs: { page: o.page, id: o.id } }).run() })),
  ]);
}

/** Swaps the top-level block at the cursor with its neighbour (Ctrl+Shift+Up/Down). Returns whether it moved. */
export function moveBlock(editor: Editor, dir: -1 | 1): boolean {
  const { state, view } = editor;
  const at = topBlockAt(editor, state.selection.from);
  if (!at) return false;
  const $ = state.doc.resolve(at.from);
  const index = $.index(0);
  const to = index + dir;
  if (to < 0 || to >= state.doc.childCount) return false;
  const a = state.doc.child(index);
  const b = state.doc.child(to);
  const start = dir < 0 ? at.from - b.nodeSize : at.from;
  const tr = state.tr.replaceWith(start, start + a.nodeSize + b.nodeSize, dir < 0 ? [a, b] : [b, a]);
  const caret = dir < 0 ? start + 1 : start + b.nodeSize + 1;
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(caret, tr.doc.content.size))));
  view.dispatch(tr.scrollIntoView());
  return true;
}

/** The position and size of the top-level block that holds `pos`. */
export function topBlockAt(editor: Editor, pos: number): { from: number; to: number } | null {
  const $p = editor.state.doc.resolve(pos);
  if ($p.depth === 0) {
    const n = $p.nodeAfter;
    return n ? { from: $p.pos, to: $p.pos + n.nodeSize } : null;
  }
  return { from: $p.before(1), to: $p.after(1) };
}

/** Puts a copy of the block right under it. */
export function duplicateBlock(editor: Editor, from: number): void {
  const node = editor.state.doc.nodeAt(from);
  if (!node) return;
  editor.view.dispatch(editor.state.tr.insert(from + node.nodeSize, node));
}

/** Removes the block; a page always keeps one (empty) paragraph. */
export function deleteBlock(editor: Editor, from: number): void {
  const { state, view } = editor;
  const node = state.doc.nodeAt(from);
  if (!node) return;
  const tr = state.tr;
  if (state.doc.childCount === 1) tr.replaceWith(from, from + node.nodeSize, state.schema.nodes.paragraph.create());
  else tr.delete(from, from + node.nodeSize);
  view.dispatch(tr);
}

/** Puts an empty paragraph with a "/" under the block, so the menu opens there. */
export function addBelow(editor: Editor, to: number): void {
  editor.chain().focus().insertContentAt(to, { type: 'paragraph', content: [{ type: 'text', text: '/' }] }).run();
}
