import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/react';
import { turnChoices } from '../../lib/office/notionBlocks';
import { ask, openMenu, type MenuItem } from '../../store/ui';
import { setHighlight, setTextColor } from '../blocks/richText';
import { applyBlock } from './blockCommands';
import { extractSelection } from '../../store/extract';
import { useAddons } from '../../addons/store';

/** Text colours and highlights, named as Notion names them (the light-mode shades, readable on both themes). */
const COLORS: { name: string; text: string; back: string }[] = [
  { name: 'Gray', text: '#787774', back: '#e3e2e0' },
  { name: 'Brown', text: '#9f6b53', back: '#eee0da' },
  { name: 'Orange', text: '#d9730d', back: '#fadec9' },
  { name: 'Yellow', text: '#cb912f', back: '#fdecc8' },
  { name: 'Green', text: '#448361', back: '#dbeddb' },
  { name: 'Blue', text: '#337ea9', back: '#d3e5ef' },
  { name: 'Purple', text: '#9065b0', back: '#e8deee' },
  { name: 'Pink', text: '#c14c8a', back: '#f5e0e9' },
  { name: 'Red', text: '#d44c47', back: '#ffe2dd' },
];

/** What kind of block the selection is in, for the "Turn into" label. */
function blockName(editor: Editor): string {
  if (editor.isActive('heading', { level: 1 })) return 'Heading 1';
  if (editor.isActive('heading', { level: 2 })) return 'Heading 2';
  if (editor.isActive('heading', { level: 3 })) return 'Heading 3';
  if (editor.isActive('taskList')) return 'To-do';
  if (editor.isActive('bulletList')) return 'Bulleted list';
  if (editor.isActive('orderedList')) return 'Numbered list';
  if (editor.isActive('blockquote')) return 'Quote';
  if (editor.isActive('codeBlock')) return 'Code';
  if (editor.isActive('toggleTitle')) return 'Toggle';
  return 'Text';
}

/**
 * Notion's toolbar over selected text: Turn into, link, bold, italic, underline, strikethrough, code and colour. It follows the
 * selection and goes away when the selection does; its buttons keep the selection (they never take the focus).
 */
export function SelectionBar({ editor, pageId }: { editor: Editor | null; pageId?: string }) {
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const [at, setAt] = useState<{ x: number; y: number; above: boolean } | null>(null);
  const addons = useAddons((s) => s.loaded);
  const bar = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!editor) return;
    const alive = () => !editor.isDestroyed && editor.isInitialized;
    const update = () => {
      if (!alive()) return;
      tick();
      const { empty } = editor.state.selection;
      const sel = window.getSelection();
      if (empty || !editor.view.hasFocus() || !sel || sel.rangeCount === 0) return setAt(null);
      const r = sel.getRangeAt(0).getBoundingClientRect();
      if (!r.width && !r.height) return setAt(null);
      const above = r.top > 70;
      setAt({ x: r.left + r.width / 2, y: above ? r.top - 8 : r.bottom + 8, above });
    };
    editor.on('selectionUpdate', update);
    editor.on('transaction', update);
    const onBlur = () => { timer = window.setTimeout(() => alive() && !editor.view.hasFocus() && setAt(null), 120); };
    let timer = 0;
    editor.on('blur', onBlur);
    return () => {
      window.clearTimeout(timer);
      editor.off('blur', onBlur);
      editor.off('selectionUpdate', update);
      editor.off('transaction', update);
    };
  }, [editor]);

  // The bar's real width is only known once it is drawn (touch screens make the buttons larger), so the left edge is fixed up after
  // drawing: centred on the selection, but never past either edge of the window.
  useLayoutEffect(() => {
    if (!at || !bar.current) return setLeft(null);
    const w = bar.current.offsetWidth;
    setLeft(Math.max(8, Math.min(at.x - w / 2, window.innerWidth - w - 8)));
  });

  if (!editor || !at) return null;
  const run = (f: () => void) => (e: { preventDefault: () => void }) => {
    e.preventDefault();
    f();
  };
  const c = () => editor.chain().focus();
  const turn = (anchor: HTMLElement) =>
    openMenu(anchor, turnChoices().map((b): MenuItem => ({ label: b.label, icon: null, check: blockName(editor) === b.label, action: () => applyBlock(editor, b.kind) })));
  const colours = (anchor: HTMLElement) =>
    openMenu(anchor, [
      { heading: 'Color' },
      { label: 'Default text', icon: null, action: () => setTextColor(editor, null) },
      ...COLORS.map((x): MenuItem => ({ label: `${x.name} text`, icon: null, action: () => setTextColor(editor, x.text) })),
      { separator: true },
      { heading: 'Background' },
      { label: 'No background', icon: null, action: () => setHighlight(editor, null) },
      ...COLORS.map((x): MenuItem => ({ label: `${x.name} background`, icon: null, action: () => setHighlight(editor, x.back) })),
    ]);
  const link = async () => {
    const current = (editor.getAttributes('link').href as string | undefined) ?? '';
    const url = await ask({ title: 'Link', initial: current, placeholder: 'https://…', okLabel: 'Link' });
    if (url === null) return;
    if (!url.trim()) c().unsetLink().run();
    else c().setLink({ href: /^(https?:|mailto:|\/|#)/i.test(url.trim()) ? url.trim() : 'https://' + url.trim() }).run();
  };
  const btn = (label: string, on: boolean, f: () => void, child: string, cls = '') => (
    <button type="button" className={`np-sel-btn ${cls}${on ? ' on' : ''}`} aria-label={label} title={label} aria-pressed={on} onMouseDown={run(f)}>
      {child}
    </button>
  );
  const style = { left: left ?? 8, top: at.y, transform: at.above ? 'translateY(-100%)' : 'none' };
  return createPortal(
    <div ref={bar} className="np-sel" role="toolbar" aria-label="Format selected text" style={style} onMouseDown={(e) => e.preventDefault()}>
      <button type="button" className="np-sel-turn" aria-label="Turn into" title="Turn into" onMouseDown={(e) => { e.preventDefault(); turn(e.currentTarget); }}>
        {blockName(editor)} ▾
      </button>
      <span className="np-sel-sep" />
      {btn('Link', editor.isActive('link'), () => void link(), '↗')}
      {btn('Bold', editor.isActive('bold'), () => c().toggleBold().run(), 'B', 'b')}
      {btn('Italic', editor.isActive('italic'), () => c().toggleItalic().run(), 'i', 'i')}
      {btn('Underline', editor.isActive('underline'), () => c().toggleUnderline().run(), 'U', 'u')}
      {btn('Strikethrough', editor.isActive('strike'), () => c().toggleStrike().run(), 'S', 's')}
      {btn('Code', editor.isActive('code'), () => c().toggleCode().run(), '</>', 'mono')}
      {pageId && (
        <>
          <span className="np-sel-sep" />
          {btn('Move the selection to a new page', false, () => extractSelection(editor, pageId), '⇥')}
        </>
      )}
      <span className="np-sel-sep" />
      <button type="button" className="np-sel-btn" aria-label="Text and background color" title="Color" onMouseDown={(e) => { e.preventDefault(); colours(e.currentTarget); }}>
        <span className="np-sel-a">A</span> ▾
      </button>
      {Object.entries(addons).map(([id, m]) => m.FormatTool && (
        <span key={id} className="np-sel-addon">
          <span className="np-sel-sep" />
          <m.FormatTool editor={editor} />
        </span>
      ))}
    </div>,
    document.body,
  );
}
