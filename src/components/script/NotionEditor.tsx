import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Placeholder } from '@tiptap/extensions';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import type { NoteBlock } from '../../types';
import { COARSE } from '../../lib/touch';
import { filterBlocks, slashTrigger, turnChoices, type BlockChoice, type MenuChoice } from '../../lib/office/notionBlocks';
import { dateChoices, dateLabel } from '../../lib/office/notionInline';
import { TableKit } from '@tiptap/extension-table';
import { NodeSelection } from '@tiptap/pm/state';
import { linkText, suggestPages } from '../../lib/pageSuggest';
import { storeScriptFile } from '../../store/scriptFiles';
import { useNotes } from '../../store/notes';
import { openMenuAt, type MenuItem } from '../../store/ui';
import { updateBlock } from '../../store/notes';
import { useCanvas } from '../../store/canvas';
import { richExtensions } from '../blocks/richText';
import { usePageSuggest } from '../blocks/usePageSuggest';
import { BlockHandle } from './BlockHandle';
import { SelectionBar } from './SelectionBar';
import { SlashMenu, type SlashState } from './SlashMenu';
import { KeyboardBar } from './KeyboardBar';
import { applyBlock, duplicateBlock, moveBlock, topBlockAt } from './blockCommands';
import { DiagramBlock, MathBlock } from './mathNodes';
import { Bookmark, ButtonBlock, QueryBlock, EmbedBlock, Column, Columns, DateChip, FileBlock, Mentions, SubPage, Toc } from './notionNodes';
import { SyncedBlock } from './syncedBlock';
import { Callout, QuoteQuote, Toggle, ToggleTitle } from './notionExtensions';

/** What an empty line says, as in Notion: the line you are on says how to start; a heading, list item or to-do says what it is. */
function placeholderFor(editor: Editor, node: { type: { name: string }; attrs: Record<string, unknown> }, pos: number): string {
  if (node.type.name === 'heading') return `Heading ${node.attrs.level}`;
  // `editor.state` can be one step behind the document being drawn, so a position may not exist in it yet.
  let parentNode: { type: { name: string }; attrs: Record<string, unknown> } | null = null;
  try {
    parentNode = pos <= editor.state.doc.content.size ? editor.state.doc.resolve(pos).parent : null;
  } catch {
    parentNode = null;
  }
  if (node.type.name === 'toggleTitle') {
    const lvl = parentNode?.attrs.level as number | undefined;
    return lvl ? `Toggle heading ${lvl}` : 'Toggle';
  }
  const parent = parentNode?.type.name ?? '';
  if (parent === 'tableCell' || parent === 'tableHeader') return ''; // a cell is not a place to start a command
  if (parent === 'taskItem') return 'To-do';
  if (parent === 'listItem') return 'List';
  if (parent === 'blockquote') return 'Empty quote';
  return COARSE ? "Type '/' for commands…" : "Press '/' for commands…";
}

/**
 * The text of a script page, written like a Notion page: blocks you can start with a Markdown shortcut or the "/" menu, a handle beside
 * each block to move or change it, and a toolbar over selected text. Its words are the page's text box (`doc` marker), saved exactly
 * as a text box on a canvas is, so undo, sync, search, links and export work unchanged.
 */
export function NotionEditor({ block, pageId, focusRef, locked = false }: { block: NoteBlock; pageId: string; focusRef?: MutableRefObject<(() => void) | null>; locked?: boolean }) {
  const suggest = usePageSuggest(pageId);
  const suggestRef = useRef(suggest);
  suggestRef.current = suggest;
  const [slash, setSlash] = useState<SlashState | null>(null);
  const slashRef = useRef<SlashState | null>(null);
  const edRef = useRef<Editor | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const set = (s: SlashState | null) => {
    slashRef.current = s;
    setSlash(s);
  };

  /** Opens, updates or closes the "/" menu to match the text before the cursor. */
  const trackSlash = (ed: Editor) => {
    const { selection } = ed.state;
    if (!selection.empty || !ed.isFocused || !selection.$from.parent.isTextblock || selection.$from.parent.type.name === 'codeBlock') return set(null);
    const $from = selection.$from;
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc');
    const at = /(^|\s)@([^@\n]{0,24})$/.exec(before);
    if (at && !slashTrigger(before)) {
      const query = at[2];
      const dates: MenuChoice[] = dateChoices(query).map((d) => ({ kind: 'date:' + d.key, label: d.label, description: dateLabel(d.key), glyph: '📅', group: 'Dates' }));
      const pages: MenuChoice[] = suggestPages(useNotes.getState().pages, query, pageId).slice(0, 6).map((p) => ({ kind: 'page:' + p.id, label: p.title || 'Untitled', description: 'Link to this page', glyph: p.icon || '📄', group: 'Pages' }));
      const list = [...dates, ...pages];
      if (!list.length) return set(null);
      const c = ed.view.coordsAtPos(selection.from);
      const prev = slashRef.current;
      return set({ from: $from.start() + at.index + at[1].length, to: selection.from, query: '@' + query, mode: '@', items: list, index: prev && prev.mode === '@' ? Math.min(prev.index, list.length - 1) : 0, x: c.left, y: c.bottom });
    }
    const t = slashTrigger(before);
    if (!t) return set(null);
    const items = filterBlocks(t.query);
    if (!items.length) return set(null);
    const from = $from.start() + t.at;
    const c = ed.view.coordsAtPos(selection.from);
    const prev = slashRef.current;
    set({ from, to: selection.from, query: t.query, mode: '/', items, index: prev && prev.query === t.query ? Math.min(prev.index, items.length - 1) : 0, x: c.left, y: c.bottom });
  };

  const choose = (b: MenuChoice) => {
    const ed = edRef.current;
    const s = slashRef.current;
    if (!ed || !s) return;
    ed.chain().focus().deleteRange({ from: s.from, to: s.to }).run();
    set(null);
    if (b.kind.startsWith('date:')) ed.chain().focus().insertContent([{ type: 'dateChip', attrs: { date: b.kind.slice(5) } }, { type: 'text', text: ' ' }]).run();
    else if (b.kind.startsWith('page:')) ed.chain().focus().insertContent(linkText(b.label) + ' ').run();
    else applyBlock(ed, (b as BlockChoice).kind, pageId);
  };

  /** Pictures, GIFs, videos and recordings dropped or pasted into the page become blocks. */
  const takeFiles = (files: File[], ed: Editor): boolean => {
    const mine = files.filter((f) => /^(image|video|audio)\//.test(f.type));
    if (!mine.length) return false;
    void (async () => {
      for (const f of mine) {
        const stored = await storeScriptFile(f);
        if (stored && !ed.isDestroyed) ed.chain().focus().insertContent({ type: 'fileBlock', attrs: stored }).run();
      }
    })();
    return true;
  };

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: true, linkOnPaste: true } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      ...richExtensions,
      TableKit.configure({ table: { resizable: false } }),
      Toc,
      Columns,
      Column,
      DateChip,
      Bookmark,
      QueryBlock,
      EmbedBlock,
      MathBlock,
      DiagramBlock,
      FileBlock,
      SubPage,
      ButtonBlock,
      SyncedBlock,
      Mentions,
      Callout,
      ToggleTitle,
      Toggle,
      QuoteQuote,
      Placeholder.configure({ placeholder: ({ editor: ed, node, pos }) => placeholderFor(ed, node, pos), includeChildren: true }),
    ],
    content: block.html,
    onCreate: ({ editor: ed }) => void ((ed.storage as unknown as { queryBlock: { pageId: string } }).queryBlock.pageId = pageId),
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: { class: 'body prose np-prose', 'aria-label': 'Page text' },
      handlePaste: (_view, event) => (edRef.current ? takeFiles(Array.from(event.clipboardData?.files ?? []), edRef.current) : false),
      handleDrop: (_view, event) => {
        const files = Array.from((event as DragEvent).dataTransfer?.files ?? []);
        return files.length && edRef.current ? takeFiles(files, edRef.current) : false;
      },
      handleKeyDown: (view, event) => {
        const ed = edRef.current;
        const mod = event.ctrlKey || event.metaKey;
        if (ed && mod && event.shiftKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
          event.preventDefault();
          moveBlock(ed, event.key === 'ArrowUp' ? -1 : 1);
          return true;
        }
        if (ed && mod && !event.shiftKey && event.key.toLowerCase() === 'd' && !slashRef.current) {
          const at = topBlockAt(ed, ed.state.selection.from);
          if (at) {
            event.preventDefault();
            duplicateBlock(ed, at.from);
            return true;
          }
        }
        if (ed && mod && event.key === '/') {
          event.preventDefault();
          const at = topBlockAt(ed, ed.state.selection.from);
          const c = ed.view.coordsAtPos(ed.state.selection.from);
          if (at) {
            openMenuAt(document.body, c.left, c.bottom, [
              { heading: 'Turn into' },
              ...turnChoices().map((b): MenuItem => ({ label: b.label, icon: null, action: () => applyBlock(ed, b.kind, pageId) })),
              { separator: true },
              { label: 'Duplicate  (Ctrl+D)', action: () => duplicateBlock(ed, at.from) },
            ]);
          }
          return true;
        }
        if (ed && event.key === 'Escape' && !slashRef.current && !suggestRef.current.popup) {
          const at = topBlockAt(ed, ed.state.selection.from);
          if (at && !(ed.state.selection instanceof NodeSelection)) {
            ed.view.dispatch(ed.state.tr.setSelection(NodeSelection.create(ed.state.doc, at.from)));
            return true;
          }
        }
        const s = slashRef.current;
        if (s) {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            const n = s.items.length;
            set({ ...s, index: (s.index + (event.key === 'ArrowDown' ? 1 : n - 1)) % n });
            return true;
          }
          if ((event.key === 'Enter' || event.key === 'Tab') && !event.isComposing) {
            choose(s.items[s.index]);
            return true;
          }
          if (event.key === 'Escape') {
            set(null);
            return true;
          }
        }
        return suggestRef.current.onKeyDown(view, event);
      },
    },
    onUpdate: ({ editor: ed }) => {
      updateBlock<NoteBlock>(pageId, block.id, (b) => {
        b.html = ed.getHTML();
      }, { history: { key: 'text:' + block.id } });
      suggestRef.current.track(ed);
      trackSlash(ed);
    },
    onSelectionUpdate: ({ editor: ed }) => {
      suggestRef.current.track(ed);
      trackSlash(ed);
    },
    onFocus: ({ editor: ed }) => useCanvas.setState({ activeEditor: ed }),
    onBlur: ({ editor: ed }) => {
      suggestRef.current.close();
      set(null);
      window.setTimeout(() => {
        if (!ed.isFocused && useCanvas.getState().activeEditor === ed) useCanvas.setState({ activeEditor: null });
      }, 0);
    },
  });

  useEffect(() => {
    edRef.current = editor;
    if (focusRef) focusRef.current = editor ? () => editor.commands.focus('start') : null;
    return () => {
      if (focusRef) focusRef.current = null;
      if (editor && useCanvas.getState().activeEditor === editor) useCanvas.setState({ activeEditor: null });
    };
  }, [editor, focusRef]);

  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.setEditable(!locked);
  }, [editor, locked]);

  // Content changed from outside the editor (undo, redo, sync, another window).
  useEffect(() => {
    if (editor && !editor.isDestroyed && editor.getHTML() !== block.html) editor.commands.setContent(block.html, { emitUpdate: false });
  }, [editor, block.html]);

  /** A click on the empty space under the last block carries on writing there, as in Notion. */
  const clickBelow = () => {
    if (!editor) return;
    const last = editor.state.doc.lastChild;
    const chain = editor.chain().focus();
    if (!last || last.type.name !== 'paragraph' || last.content.size > 0) chain.insertContentAt(editor.state.doc.content.size, { type: 'paragraph' });
    chain.focus('end').run();
  };

  return (
    <div className="np-body" ref={wrap}>
      {!locked && <BlockHandle editor={editor} wrap={wrap} pageId={pageId} />}
      <EditorContent editor={editor} className="text-editor np-editor" />
      <div className="np-below" onClick={locked ? undefined : clickBelow} aria-hidden="true" />
      {!locked && <SelectionBar editor={editor} pageId={pageId} />}
      {!locked && <KeyboardBar editor={editor} />}
      {slash && <SlashMenu state={slash} onPick={choose} onHover={(i) => set({ ...slash, index: i })} />}
      {suggest.popup}
    </div>
  );
}
