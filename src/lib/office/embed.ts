/**
 * Pure rules for showing one page (or one section of it) inside another: `![[Page]]` and `![[Page#Heading]]`.
 * Works on the stored html text, with no DOM, so it can be tested and used anywhere.
 */
const VOID = new Set(['br', 'hr', 'img', 'input', 'col', 'wbr']);

/** The top-level pieces of well-formed html ("<p>…</p><ul>…</ul>"): text between them is kept as its own piece. */
export function topLevel(html: string): string[] {
  const out: string[] = [];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?(\/?)>/g;
  let depth = 0;
  let start = 0;
  let last = 0;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const closing = m[1] === '/';
    const name = m[2].toLowerCase();
    const selfClosing = m[3] === '/' || VOID.has(name);
    if (depth === 0 && m.index > last && html.slice(last, m.index).trim()) out.push(html.slice(last, m.index));
    if (closing && depth === 0) {
      last = m.index + m[0].length; // a stray closing tag is dropped
      continue;
    }
    if (closing) depth--;
    else if (!selfClosing) {
      if (depth === 0) start = m.index;
      depth++;
    }
    if (depth === 0) {
      out.push(html.slice(closing ? start : m.index, m.index + m[0].length));
      last = m.index + m[0].length;
    }
  }
  if (html.slice(last).trim()) out.push(html.slice(last));
  return out;
}

const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const textOf = (h: string) => decode(h.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
const levelOf = (piece: string): number => {
  const m = /^<h([1-6])\b/i.exec(piece);
  return m ? Number(m[1]) : 0;
};

/** The headings of the html as `{level, text}`, for a picker. */
export function headingsOfHtml(html: string): { level: number; text: string }[] {
  return topLevel(html).flatMap((p) => (levelOf(p) ? [{ level: levelOf(p), text: textOf(p) }] : []));
}

/** The section that starts at the heading called `heading` (any case) and runs to the next heading of the same or a higher level; null if there is no such heading. */
export function sectionHtml(html: string, heading: string): string | null {
  const want = heading.trim().toLowerCase();
  if (!want) return html;
  const pieces = topLevel(html);
  const at = pieces.findIndex((p) => levelOf(p) && textOf(p).toLowerCase() === want);
  if (at < 0) return null;
  const level = levelOf(pieces[at]);
  let end = pieces.length;
  for (let i = at + 1; i < pieces.length; i++) {
    const l = levelOf(pieces[i]);
    if (l && l <= level) {
      end = i;
      break;
    }
  }
  return pieces.slice(at, end).join('');
}

/** Removes any embedded page from html, so a page shown inside another never shows a third (no loops, no runaway nesting). */
export function withoutEmbeds(html: string): string {
  return topLevel(html)
    .filter((p) => !/^<div\b[^>]*\bdata-embed\b/i.test(p))
    .join('');
}

/** What an embed shows: the page's text (or one section), with no embeds of its own. null = the heading is not there. */
export function embedContent(html: string, heading: string): string | null {
  const part = sectionHtml(withoutEmbeds(html), heading);
  return part;
}

/** The `![[Title#Heading]]` words an old version (and every export) shows in place of the embed. */
export const embedText = (title: string, heading: string): string => `![[${title || 'Untitled'}${heading ? '#' + heading : ''}]]`;

/** Reads a typed `![[Title]]` / `![[Title#Heading]]` (the whole string) into its parts, or null. */
export function parseEmbedText(s: string): { title: string; heading: string } | null {
  const m = /^!\[\[([^\]\n|#]{1,200})(?:#([^\]\n|]{1,200}))?\]\]$/.exec(s);
  return m ? { title: m[1].trim(), heading: (m[2] ?? '').trim() } : null;
}
