import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Editor } from '@tiptap/react';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { turnChoices } from '../../lib/office/notionBlocks';
import { ask, openMenu, type MenuItem } from '../../store/ui';
import { CALLOUT_COLORS } from './notionExtensions';
import { Icon } from '../ui/Icon';
import { featureOn } from '../../store/features';
import { copyWikiLink } from '../../store/wikiLinks';
import { addBelow, applyBlock, deleteBlock, duplicateBlock, topBlockAt } from './blockCommands';

interface Hover {
  /** Distance from the top of the wrapper, and where the block starts in the document. */
  top: number;
  from: number;
  to: number;
}

/**
 * The two small buttons Notion shows in the left margin beside the block under the pointer: "+" adds a block below (and opens the
 * "/" menu), and the six dots open the block's menu when clicked (Turn into, Duplicate, Delete) or move the block when dragged.
 * Only where there is a pointer to hover with; a phone has the "/" menu and the selection bar instead.
 */
export function BlockHandle({ editor, wrap, pageId }: { editor: Editor | null; wrap: RefObject<HTMLDivElement | null>; pageId: string }) {
  const [hover, setHover] = useState<Hover | null>(null);
  const last = useRef<Hover | null>(null);
  last.current = hover;

  useEffect(() => {
    const el = wrap.current;
    if (!el || !editor) return;
    const onMove = (e: MouseEvent) => {
      if (editor.isDestroyed) return;
      const box = editor.view.dom.getBoundingClientRect();
      // Over the margin, look at the line the pointer is level with, so the buttons can be reached without losing the block.
      const x = Math.min(Math.max(e.clientX, box.left + 8), box.right - 8);
      const hit = editor.view.posAtCoords({ left: x, top: e.clientY });
      const top = hit ? topBlockAt(editor, hit.pos) : null;
      const dom = top ? editor.view.nodeDOM(top.from) : null;
      if (!top || !(dom instanceof HTMLElement)) return setHover(null);
      const r = dom.getBoundingClientRect();
      const line = parseFloat(getComputedStyle(dom).lineHeight);
      const offset = Number.isFinite(line) ? Math.max(0, (line - 24) / 2) : 0;
      const next = { top: r.top - el.getBoundingClientRect().top + offset, from: top.from, to: top.to };
      const cur = last.current;
      if (!cur || cur.top !== next.top || cur.from !== next.from) setHover(next);
    };
    const onLeave = () => setHover(null);
    el.addEventListener('mousemove', onMove);
    el.addEventListener('mouseleave', onLeave);
    return () => {
      el.removeEventListener('mousemove', onMove);
      el.removeEventListener('mouseleave', onLeave);
    };
  }, [editor, wrap]);

  if (!editor || !hover) return null;

  const menu = (anchor: HTMLElement) => {
    const { from } = hover;
    const select = () => editor.view.dispatch(editor.state.tr.setSelection(TextSelection.near(editor.state.doc.resolve(from + 1))));
    const items: MenuItem[] = [
      { heading: 'Turn into' },
      ...turnChoices().map((b): MenuItem => ({ label: b.label, icon: null, action: () => { select(); applyBlock(editor, b.kind); } })),
      { separator: true },
      ...calloutItems(editor, from),
      { label: 'Into 2 columns', icon: null, action: () => { select(); applyBlock(editor, 'col2'); } },
      ...headingLink(editor, from, pageId),
      { label: 'Duplicate', action: () => duplicateBlock(editor, from) },
      { label: 'Delete', danger: true, action: () => deleteBlock(editor, from) },
    ];
    openMenu(anchor, items);
  };

  return (
    <div className="np-handle" style={{ top: hover.top }} contentEditable={false}>
      <button type="button" className="np-handle-btn" aria-label="Add a block below" title="Click to add a block below" onMouseDown={(e) => e.preventDefault()} onClick={() => addBelow(editor, hover.to)}>
        <Icon name="plus" size={16} />
      </button>
      <button
        type="button"
        className="np-handle-btn np-drag"
        aria-label="Block options"
        title="Drag to move, click for options"
        draggable
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => menu(e.currentTarget)}
        onDragStart={(e) => {
          const sel = NodeSelection.create(editor.state.doc, hover.from);
          editor.view.dispatch(editor.state.tr.setSelection(sel));
          editor.view.dragging = { slice: sel.content(), move: true };
          e.dataTransfer.effectAllowed = 'move';
          const dom = editor.view.nodeDOM(hover.from);
          if (dom instanceof HTMLElement) e.dataTransfer.setDragImage(dom, 0, 0);
        }}
      >
        <span aria-hidden="true">⋮⋮</span>
      </button>
    </div>
  );
}

/** For a callout: its colour and its icon. */
function calloutItems(editor: Editor, from: number): MenuItem[] {
  const node = editor.state.doc.nodeAt(from);
  if (!node || node.type.name !== 'callout') return [];
  const set = (attrs: Record<string, unknown>) => editor.view.dispatch(editor.state.tr.setNodeMarkup(from, undefined, { ...node.attrs, ...attrs }));
  return [
    { heading: 'Callout' },
    { label: 'Change icon…', icon: null, action: async () => { const v = await ask({ title: 'Callout icon', initial: String(node.attrs.icon ?? '💡'), okLabel: 'Set', text: 'One emoji or symbol.' }); if (v?.trim() && [...v.trim()].length <= 4) set({ icon: v.trim() }); } },
    { label: 'Grey', icon: null, check: !node.attrs.color, action: () => set({ color: '' }) },
    ...CALLOUT_COLORS.map((c): MenuItem => ({ label: c[0].toUpperCase() + c.slice(1), icon: null, check: node.attrs.color === c, action: () => set({ color: c }) })),
    { separator: true },
  ];
}

/** For a heading (or a toggle heading): "Copy link to this heading", written [[Page#Heading]]. */
function headingLink(editor: Editor, from: number, pageId: string): MenuItem[] {
  const node = editor.state.doc.nodeAt(from);
  if (!node || !featureOn('links')) return [];
  const isHeading = node.type.name === 'heading' || (node.type.name === 'toggle' && !!node.attrs.level);
  const text = (node.type.name === 'toggle' ? node.firstChild?.textContent : node.textContent)?.trim();
  if (!isHeading || !text) return [];
  return [{ label: 'Copy link to this heading', icon: 'link', action: () => void copyWikiLink(pageId, { heading: text }) }];
}
