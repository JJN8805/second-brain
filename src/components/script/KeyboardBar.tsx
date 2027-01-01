import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/react';
import { COARSE } from '../../lib/touch';
import { scrollDelta } from '../../lib/caretScroll';
import { trackKeyboardInset } from '../editor/keyboardInset';

/** Height of the bar, so the caret can be kept clear of it. */
export const BAR_H = 48;

/**
 * On a touch screen, while the script page has the focus: the keys a phone keyboard lacks, in a bar docked just above the keyboard (as
 * Notion's and Bear's phone apps do): the "/" menu, heading, bold, italic, lists, to-do, indent and put the keyboard away. Its buttons
 * never take the focus, so the keyboard stays up and the selection stays. Also keeps the caret in view above the keyboard.
 */
export function KeyboardBar({ editor }: { editor: Editor | null }) {
  const [focused, setFocused] = useState(false);
  const [, tick] = useState(0);

  useEffect(() => {
    if (!COARSE || !editor) return;
    let timer = 0;
    const onFocus = () => { window.clearTimeout(timer); setFocused(true); };
    const onBlur = () => { window.clearTimeout(timer); timer = window.setTimeout(() => setFocused(false), 120); };
    const alive = () => !editor.isDestroyed && editor.isInitialized;
    const onMove = () => {
      if (!alive()) return;
      tick((n) => n + 1);
      if (!editor.isFocused) return;
      // Keep the caret above the keyboard and this bar: scroll the page by what is hidden.
      const vv = window.visualViewport;
      const visibleBottom = (vv ? vv.offsetTop + vv.height : window.innerHeight) - BAR_H;
      try {
        const at = editor.view.coordsAtPos(editor.state.selection.head);
        const by = scrollDelta(at.bottom, visibleBottom);
        if (by) document.querySelector('.np-scroll')?.scrollBy({ top: by });
      } catch { /* a position not drawn yet */ }
    };
    editor.on('focus', onFocus);
    editor.on('blur', onBlur);
    editor.on('selectionUpdate', onMove);
    editor.on('transaction', onMove);
    const stopInset = trackKeyboardInset();
    setFocused(editor.isFocused);
    return () => {
      window.clearTimeout(timer);
      editor.off('focus', onFocus);
      editor.off('blur', onBlur);
      editor.off('selectionUpdate', onMove);
      editor.off('transaction', onMove);
      stopInset();
    };
  }, [editor]);

  // While the bar is up the page keeps room under the last line, so it can be scrolled clear of the keyboard and the bar.
  useEffect(() => {
    if (!COARSE) return;
    const root = document.documentElement;
    if (focused) root.setAttribute('data-np-keys', '');
    else root.removeAttribute('data-np-keys');
    return () => root.removeAttribute('data-np-keys');
  }, [focused]);

  if (!COARSE || !editor || !focused) return null;
  const c = () => editor.chain().focus();
  const key = (label: string, on: boolean, f: () => void, child: string, cls = '') => (
    <button
      type="button"
      className={`np-kb-btn ${cls}${on ? ' on' : ''}`}
      aria-label={label}
      title={label}
      aria-pressed={on}
      onMouseDown={(e) => e.preventDefault()}
      onClick={f}
    >
      {child}
    </button>
  );
  const inList = editor.isActive('bulletList') || editor.isActive('orderedList') || editor.isActive('taskList');
  const item = editor.isActive('taskItem') ? 'taskItem' : 'listItem';
  return createPortal(
    <div className="np-kbar" role="toolbar" aria-label="Writing keys" style={{ bottom: 'var(--kb, 0px)' }} onMouseDown={(e) => e.preventDefault()}>
      {key('Insert a block (the “/” menu)', false, () => c().insertContent('/').run(), '/', 'kb-slash')}
      {key('Heading', editor.isActive('heading'), () => (editor.isActive('heading') ? c().setParagraph().run() : c().toggleHeading({ level: 2 }).run()), 'H')}
      {key('Bold', editor.isActive('bold'), () => c().toggleBold().run(), 'B', 'kb-b')}
      {key('Italic', editor.isActive('italic'), () => c().toggleItalic().run(), 'i', 'kb-i')}
      {key('Bulleted list', editor.isActive('bulletList'), () => c().toggleBulletList().run(), '•')}
      {key('To-do list', editor.isActive('taskList'), () => c().toggleTaskList().run(), '☑')}
      {key('Indent', false, () => (inList ? c().sinkListItem(item).run() : c().insertContent('\u00a0\u00a0').run()), '→')}
      {key('Outdent', false, () => c().liftListItem(item).run(), '←')}
      {key('Put the keyboard away', false, () => editor.commands.blur(), '⌄', 'kb-done')}
    </div>,
    document.body,
  );
}
