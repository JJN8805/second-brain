/**
 * A formula (LaTeX, drawn by KaTeX) and a diagram (Mermaid) on a script page. Both are plain `div`s with the source in a data
 * attribute, so an older version or an export shows the source words; the libraries are loaded only when a page holds one.
 * KaTeX runs with `trust: false` and a size limit; Mermaid with `securityLevel: 'strict'` and no HTML labels, and its picture is
 * sanitised again before it is shown.
 */
import { Node, mergeAttributes } from '@tiptap/react';
import 'katex/dist/katex.min.css';
import { cleanDiagram, cleanTex, diagramText, mathText } from '../../lib/office/mathText';
import { ask } from '../../store/ui';

const FORMAT_HINT = 'Write the formula in LaTeX, for example \\frac{a}{b} or x^2 + y^2 = z^2.';

export const MathBlock = Node.create({
  name: 'mathBlock',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return { tex: { default: '', parseHTML: (el) => cleanTex(el.getAttribute('data-math')), renderHTML: (a) => ({ 'data-math': cleanTex(a.tex) }) } };
  },
  parseHTML: () => [{ tag: 'div[data-math]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes), mathText(node.attrs.tex as string)],
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement('div');
      dom.className = 'np-math';
      dom.contentEditable = 'false';
      dom.tabIndex = 0;
      dom.title = 'Click to change the formula';
      const tex = cleanTex(node.attrs.tex);
      const fallback = () => {
        dom.textContent = tex ? mathText(tex) : 'Empty formula. Click to write one.';
        dom.classList.add('np-math-plain');
      };
      fallback();
      if (tex.trim()) {
        void import('katex')
          .then((k) => {
            const html = k.default.renderToString(tex, { displayMode: true, throwOnError: false, trust: false, maxSize: 20, maxExpand: 500, strict: 'ignore' });
            dom.classList.remove('np-math-plain');
            dom.innerHTML = html;
          })
          .catch(fallback);
      }
      const edit = async () => {
        const next = await ask({ title: 'Formula', text: FORMAT_HINT, initial: tex, okLabel: 'Save', placeholder: 'E = mc^2' });
        const pos = typeof getPos === 'function' ? getPos() : undefined;
        if (next === null || pos === undefined) return;
        editor.chain().focus().command(({ tr }) => (tr.setNodeMarkup(pos, undefined, { tex: cleanTex(next) }), true)).run();
      };
      dom.addEventListener('click', () => void edit());
      dom.addEventListener('keydown', (e) => (e.key === 'Enter' ? void edit() : undefined));
      return { dom, ignoreMutation: () => true };
    };
  },
});

let mermaidReady: Promise<typeof import('mermaid').default> | null = null;
const loadMermaid = () =>
  (mermaidReady ??= import('mermaid').then((m) => {
    m.default.initialize({ startOnLoad: false, securityLevel: 'strict', flowchart: { htmlLabels: false }, theme: 'neutral' } as Parameters<typeof m.default.initialize>[0] & { flowchart: { htmlLabels: boolean } });
    return m.default;
  }));
let diagramSeq = 0;

export const DiagramBlock = Node.create({
  name: 'diagramBlock',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return { src: { default: '', parseHTML: (el) => cleanDiagram(el.getAttribute('data-diagram')), renderHTML: (a) => ({ 'data-diagram': cleanDiagram(a.src) }) } };
  },
  parseHTML: () => [{ tag: 'div[data-diagram]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes), diagramText(node.attrs.src as string)],
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement('div');
      dom.className = 'np-diagram';
      dom.contentEditable = 'false';
      dom.tabIndex = 0;
      dom.title = 'Click to change the diagram';
      const src = cleanDiagram(node.attrs.src);
      const plain = (why: string) => {
        dom.textContent = '';
        const m = document.createElement('div');
        m.className = 'np-diagram-note';
        m.textContent = why;
        const pre = document.createElement('pre');
        pre.textContent = src;
        dom.append(m, pre);
      };
      if (!src.trim()) plain('Empty diagram. Click to write one.');
      else {
        dom.textContent = 'Drawing the diagram…';
        void loadMermaid()
          .then((m) => m.render(`np-d${++diagramSeq}`, src))
          .then(({ svg }) => {
            // The picture goes in an <img>: an image never runs script or loads anything from outside, and it keeps Mermaid's own styles.
            const width = /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) [\d.]+"/.exec(svg)?.[1];
            const img = document.createElement('img');
            img.alt = src.slice(0, 200);
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
            img.style.width = '100%';
            if (width) img.style.maxWidth = `${Math.ceil(Number(width))}px`;
            dom.textContent = '';
            dom.append(img);
          })
          .catch(() => {
            document.getElementById(`dnp-d${diagramSeq}`)?.remove(); // Mermaid leaves its error picture in the page
            plain('This diagram could not be drawn. Click to fix it.');
          });
      }
      const edit = async () => {
        const next = await ask({ title: 'Diagram', text: 'Write it in Mermaid, for example: graph TD; A-->B; B-->C', initial: src, okLabel: 'Save', placeholder: 'graph TD; A-->B' });
        const pos = typeof getPos === 'function' ? getPos() : undefined;
        if (next === null || pos === undefined) return;
        editor.chain().focus().command(({ tr }) => (tr.setNodeMarkup(pos, undefined, { src: cleanDiagram(next) }), true)).run();
      };
      dom.addEventListener('click', () => void edit());
      dom.addEventListener('keydown', (e) => (e.key === 'Enter' ? void edit() : undefined));
      return { dom, ignoreMutation: () => true };
    };
  },
});
