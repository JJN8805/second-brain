/**
 * The kinds of block a script page offers (pure), the way Notion's "/" menu does: a name, a one-line description, a glyph, and the words
 * that find it. The same list feeds the "/" menu and the block handle's "Turn into" menu, so the two never disagree.
 */
export type BlockKind =
  | 'text' | 'h1' | 'h2' | 'h3' | 'todo' | 'bullet' | 'number' | 'toggle' | 'quote' | 'callout' | 'divider' | 'code' | 'link'
  | 'th1' | 'th2' | 'th3' | 'toc' | 'col2' | 'col3' | 'table' | 'bookmark' | 'media' | 'subpage' | 'button' | 'synced' | 'date' | 'query' | 'template' | 'embed' | 'math' | 'diagram';

/** What the "/" and "@" menus list: a block, or (for "@") a date or a page. */
export interface MenuChoice {
  kind: string;
  label: string;
  description: string;
  glyph: string;
  /** The heading it is listed under. */
  group?: string;
}

export interface BlockChoice extends MenuChoice {
  kind: BlockKind;
  /** Other words that find it ("/todo", "/ul", "/h1"). */
  keywords: string[];
  /** Can a block be turned into this (a divider and a page link cannot: they have no text of their own). */
  turn: boolean;
}

export const BLOCKS: readonly BlockChoice[] = [
  { kind: 'text', label: 'Text', description: 'Just start writing with plain text.', glyph: 'Aa', keywords: ['paragraph', 'plain', 'p'], turn: true },
  { kind: 'h1', label: 'Heading 1', description: 'Big section heading.', glyph: 'H1', keywords: ['h1', 'title', 'large', 'heading'], turn: true },
  { kind: 'h2', label: 'Heading 2', description: 'Medium section heading.', glyph: 'H2', keywords: ['h2', 'subtitle', 'medium', 'heading'], turn: true },
  { kind: 'h3', label: 'Heading 3', description: 'Small section heading.', glyph: 'H3', keywords: ['h3', 'small', 'heading'], turn: true },
  { kind: 'todo', label: 'To-do list', description: 'Track tasks with a to-do list.', glyph: '☑', keywords: ['todo', 'task', 'checkbox', 'check', 'tick'], turn: true },
  { kind: 'bullet', label: 'Bulleted list', description: 'Create a simple bulleted list.', glyph: '•', keywords: ['ul', 'unordered', 'list', 'bullets'], turn: true },
  { kind: 'number', label: 'Numbered list', description: 'Create a list with numbering.', glyph: '1.', keywords: ['ol', 'ordered', 'list', 'numbers'], turn: true },
  { kind: 'toggle', label: 'Toggle list', description: 'Hide and show content inside.', glyph: '▸', keywords: ['collapse', 'expand', 'details', 'fold'], turn: true },
  { kind: 'quote', label: 'Quote', description: 'Capture a quote.', glyph: '“', keywords: ['blockquote', 'citation'], turn: true },
  { kind: 'callout', label: 'Callout', description: 'Make writing stand out.', glyph: '💡', keywords: ['note', 'info', 'tip', 'box', 'highlight'], turn: true },
  { kind: 'divider', label: 'Divider', description: 'Visually divide blocks.', glyph: '—', keywords: ['hr', 'line', 'rule', 'separator', '---'], turn: false },
  { kind: 'code', label: 'Code', description: 'Capture a code snippet.', glyph: '</>', keywords: ['snippet', 'pre', 'monospace', 'program'], turn: true },
  { kind: 'link', label: 'Link to page', description: 'Link to another page in your notes.', glyph: '↗', keywords: ['page', 'mention', 'wiki', '[['], turn: false },
  { kind: 'th1', label: 'Toggle heading 1', description: 'A big heading that folds what is under it.', glyph: '▸H1', keywords: ['toggle', 'collapsible', 'h1', 'heading'], turn: true, group: 'Advanced' },
  { kind: 'th2', label: 'Toggle heading 2', description: 'A medium heading that folds what is under it.', glyph: '▸H2', keywords: ['toggle', 'collapsible', 'h2', 'heading'], turn: true, group: 'Advanced' },
  { kind: 'th3', label: 'Toggle heading 3', description: 'A small heading that folds what is under it.', glyph: '▸H3', keywords: ['toggle', 'collapsible', 'h3', 'heading'], turn: true, group: 'Advanced' },
  { kind: 'toc', label: 'Table of contents', description: 'List the headings of this page.', glyph: '☰', keywords: ['toc', 'outline', 'contents', 'index'], turn: false, group: 'Advanced' },
  { kind: 'col2', label: '2 columns', description: 'Put blocks side by side.', glyph: '▥', keywords: ['columns', 'side', 'layout', 'two'], turn: true, group: 'Advanced' },
  { kind: 'col3', label: '3 columns', description: 'Three blocks side by side.', glyph: '▦', keywords: ['columns', 'side', 'layout', 'three'], turn: true, group: 'Advanced' },
  { kind: 'table', label: 'Table', description: 'A simple grid of cells.', glyph: '▤', keywords: ['grid', 'rows', 'cells'], turn: false, group: 'Advanced' },
  { kind: 'button', label: 'Button', description: 'A button that adds a to-do, a line or the date.', glyph: '◉', keywords: ['action', 'template', 'add'], turn: false, group: 'Advanced' },
  { kind: 'synced', label: 'Synced block', description: 'Show the same content on several pages.', glyph: '⟳', keywords: ['sync', 'mirror', 'shared', 'copy'], turn: false, group: 'Advanced' },
  { kind: 'query', label: 'Live search', description: 'List the pages that match a search, kept up to date.', glyph: '🔎', keywords: ['query', 'search', 'filter', 'find', 'list'], turn: false, group: 'Advanced' },
  { kind: 'template', label: 'Template', description: 'Insert one of your templates here, filling in the date and title.', glyph: '📋', keywords: ['insert', 'snippet', 'boilerplate', 'variables'], turn: false, group: 'Advanced' },
  { kind: 'embed', label: 'Show a page here', description: 'Show another page, or one section of it, live. Also typed as ![[Page]].', glyph: '⧉', keywords: ['embed', 'transclude', 'include', 'mirror', 'section'], turn: false, group: 'Advanced' },
  { kind: 'math', label: 'Formula', description: 'A math formula written in LaTeX.', glyph: '∑', keywords: ['math', 'latex', 'equation', 'katex', 'tex'], turn: false, group: 'Advanced' },
  { kind: 'diagram', label: 'Diagram', description: 'A flowchart or other diagram written in Mermaid.', glyph: '⛓', keywords: ['mermaid', 'flowchart', 'graph', 'sequence', 'chart'], turn: false, group: 'Advanced' },
  { kind: 'subpage', label: 'Page', description: 'A page inside this page.', glyph: '📄', keywords: ['subpage', 'child', 'nested', 'new page'], turn: false, group: 'Advanced' },
  { kind: 'media', label: 'Picture, video or audio', description: 'Upload a file from this computer.', glyph: '🖼', keywords: ['image', 'photo', 'gif', 'video', 'audio', 'file', 'upload'], turn: false, group: 'Media' },
  { kind: 'bookmark', label: 'Bookmark', description: 'Save a link as a card.', glyph: '🔖', keywords: ['link', 'url', 'web', 'website'], turn: false, group: 'Media' },
  { kind: 'date', label: 'Date', description: 'Insert today’s date as a chip.', glyph: '📅', keywords: ['today', 'time', 'day', 'calendar'], turn: false, group: 'Inline' },
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9[\]-]+/g, '');

/**
 * The blocks that match what was typed after "/", best first: a name that starts with it, then a keyword that starts with it, then
 * the words anywhere. Spaces are ignored ("/heading 1" finds Heading 1) and nothing typed gives the whole list.
 */
export function filterBlocks(query: string, list: readonly BlockChoice[] = BLOCKS): BlockChoice[] {
  const q = norm(query);
  if (!q) return [...list];
  const rank = (b: BlockChoice): number => {
    const name = norm(b.label);
    if (name.startsWith(q)) return 0;
    if (b.keywords.some((k) => norm(k).startsWith(q))) return 1;
    if (name.includes(q) || b.keywords.some((k) => norm(k).includes(q))) return 2;
    if (norm(b.description).includes(q)) return 3;
    return -1;
  };
  return list
    .map((b, i) => ({ b, i, r: rank(b) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.b);
}

/** The blocks a block can be turned into. */
export const turnChoices = (): BlockChoice[] => BLOCKS.filter((b) => b.turn);

/**
 * The "/" the menu is answering, if the text before the cursor ends in one: it must start the line or follow a space, and what is
 * typed after it must stay short and free of other slashes. Returns where the slash is and what follows it.
 */
export function slashTrigger(before: string): { at: number; query: string } | null {
  const m = /(^|\s)\/([^/\n]{0,24})$/.exec(before);
  if (!m) return null;
  return { at: m.index + m[1].length, query: m[2] };
}
