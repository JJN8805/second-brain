/** Pure rules for moving text between script pages: a title for an extracted piece, and the html after a merge. */
import { htmlToText } from './util';

/** A title for a page made from a selection: its first line, cut at a word, at most 60 characters. */
export function titleFromHtml(html: string): string {
  const first = htmlToText(html).split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  if (first.length <= 60) return first;
  const cut = first.slice(0, 60);
  const at = cut.lastIndexOf(' ');
  return (at > 20 ? cut.slice(0, at) : cut).trim();
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The target's html with the source's added at the end under a heading of the source's title (the title is escaped). */
export function mergedHtml(targetHtml: string, sourceTitle: string, sourceHtml: string): string {
  const head = sourceTitle.trim() ? `<h2>${esc(sourceTitle.trim())}</h2>` : '';
  return `${targetHtml}${head}${sourceHtml}`;
}
