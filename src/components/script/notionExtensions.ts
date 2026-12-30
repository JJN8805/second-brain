/**
 * The two blocks a script page has beyond ordinary rich text, and the Markdown shortcuts Notion has that the editor does not:
 *   Callout   a tinted box with an icon, holding any blocks (`<div data-callout data-icon="💡">…</div>`)
 *   Toggle    a line that hides and shows the blocks under it (`<div data-toggle data-open="true"><p data-toggle-title>…</p>…</div>`)
 *   "> "      makes a toggle (Notion's meaning of it; a quote is `"` + space, or the / menu)
 * Both blocks are plain `div`s and `p`s with data attributes, so an older app version, a thumbnail and the Word/Markdown exports
 * still show their words.
 */
import { Extension, InputRule, Node, mergeAttributes, wrappingInputRule } from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';

const ICON = /^.{1,8}$/u;
export const CALLOUT_COLORS = ['brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red'];

export const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes() {
    return {
      icon: {
        default: '💡',
        parseHTML: (el) => {
          const v = el.getAttribute('data-icon') ?? '';
          return ICON.test(v) ? v : '💡';
        },
        renderHTML: (attrs) => ({ 'data-icon': attrs.icon }),
      },
      /** A named tint (see CALLOUT_COLORS); '' = grey. */
      color: {
        default: '',
        parseHTML: (el) => {
          const v = el.getAttribute('data-color') ?? '';
          return CALLOUT_COLORS.includes(v) ? v : '';
        },
        renderHTML: (attrs) => (attrs.color ? { 'data-color': attrs.color } : {}),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-callout]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-callout': '' }), 0];
  },
});

/** The line of a toggle that is always shown. */
export const ToggleTitle = Node.create({
  name: 'toggleTitle',
  content: 'inline*',
  defining: true,
  selectable: false,
  parseHTML() {
    return [{ tag: 'p[data-toggle-title]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['p', mergeAttributes(HTMLAttributes, { 'data-toggle-title': '' }), 0];
  },
});

export const Toggle = Node.create({
  name: 'toggle',
  group: 'block',
  content: 'toggleTitle block*',
  defining: true,
  priority: 200, // before the quote's own "> " rule
  addAttributes() {
    return {
      open: {
        default: true,
        parseHTML: (el) => el.getAttribute('data-open') !== 'false',
        renderHTML: (attrs) => ({ 'data-open': attrs.open ? 'true' : 'false' }),
      },
      /** 1-3 = a toggle heading (the title is drawn as that heading); 0 = a plain toggle. */
      level: {
        default: 0,
        parseHTML: (el) => {
          const n = Number(el.getAttribute('data-level'));
          return n === 1 || n === 2 || n === 3 ? n : 0;
        },
        renderHTML: (attrs) => (attrs.level ? { 'data-level': String(attrs.level) } : {}),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-toggle]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-toggle': '' }), 0];
  },
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement('div');
      dom.setAttribute('data-toggle', '');
      dom.setAttribute('data-open', String(node.attrs.open));
      if (node.attrs.level) dom.setAttribute('data-level', String(node.attrs.level));
      const arrow = document.createElement('button');
      arrow.type = 'button';
      arrow.className = 'np-toggle-arrow';
      arrow.contentEditable = 'false';
      arrow.tabIndex = -1;
      arrow.setAttribute('aria-label', 'Open or close the toggle');
      arrow.addEventListener('mousedown', (e) => e.preventDefault()); // keep the cursor where it was
      arrow.addEventListener('click', () => {
        const pos = getPos();
        if (typeof pos !== 'number') return;
        const current = editor.state.doc.nodeAt(pos);
        if (!current) return;
        editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, open: !current.attrs.open }));
      });
      const content = document.createElement('div');
      content.className = 'np-toggle-body';
      dom.append(arrow, content);
      return {
        dom,
        contentDOM: content,
        update: (next) => {
          if (next.type !== node.type) return false;
          dom.setAttribute('data-open', String(next.attrs.open));
          if (next.attrs.level) dom.setAttribute('data-level', String(next.attrs.level));
          else dom.removeAttribute('data-level');
          return true;
        },
      };
    };
  },
  addInputRules() {
    return [
      new InputRule({
        find: /^>\s$/,
        handler: ({ state, range }) => {
          const { toggle, toggleTitle, paragraph } = state.schema.nodes;
          const $from = state.doc.resolve(range.from);
          if ($from.parent.type !== paragraph) return null;
          const tr = state.tr.delete(range.from, range.to);
          const $at = tr.doc.resolve(range.from);
          const start = $at.before();
          const para = $at.parent;
          tr.replaceWith(start, start + para.nodeSize, toggle.create({ open: true }, toggleTitle.create(null, para.content)));
          tr.setSelection(TextSelection.near(tr.doc.resolve(start + 2)));
          return;
        },
      }),
    ];
  },
});

/** A double quote and a space at the start of a line make a quote block, as in Notion. */
export const QuoteQuote = Extension.create({
  name: 'quoteQuote',
  addInputRules() {
    const type = this.editor.schema.nodes.blockquote;
    return type ? [wrappingInputRule({ find: /^"\s$/, type })] : [];
  },
});
