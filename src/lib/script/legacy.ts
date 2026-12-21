/**
 * A script made by an older version, turned into a document (pure). The old page was Fountain text in a code note; the new one is a
 * Word-style document, so the same words keep their order and only the special layout is dropped: the title becomes a heading, a scene
 * heading a heading, a character's name bold, and so on. Every piece of text is kept (notes and synopses too), so nothing is lost.
 */
import type { NoteBlock } from '../../types';
import { escapeHtml } from '../util';
import { parseScript } from './fountain';
import type { ScriptDoc, ScriptEl } from './model';

const para = (text: string, style?: string) => `<p${style ? ` style="${style}"` : ''}>${text}</p>`;

function elementHtml(e: ScriptEl): string {
  const t = escapeHtml(e.text);
  switch (e.type) {
    case 'scene': return `<h2>${t}</h2>`;
    case 'section': return e.level && e.level > 1 ? `<h3>${t}</h3>` : `<h2>${t}</h2>`;
    case 'character': return para(`<strong>${t}</strong>`);
    case 'parenthetical': return para(`<em>${/^\(.*\)$/.test(e.text.trim()) ? t : `(${t})`}</em>`);
    case 'synopsis': return para(`<em>${t}</em>`);
    case 'transition': return para(t, 'text-align: right');
    case 'centered': return para(t, 'text-align: center');
    case 'pagebreak': return '<p></p>';
    default: return t ? para(t) : '<p></p>';
  }
}

/** The document's words as HTML: the title page first (the title as a heading), then every element in order. */
export function scriptDocToHtml(doc: ScriptDoc): string {
  const out: string[] = [];
  const title = doc.meta.find(([k]) => k.toLowerCase() === 'title')?.[1];
  if (title) out.push(`<h1>${escapeHtml(title)}</h1>`);
  for (const [k, v] of doc.meta) if (v && k.toLowerCase() !== 'title') out.push(para(`<em>${escapeHtml(k)}: ${escapeHtml(v)}</em>`));
  for (const e of doc.els) out.push(elementHtml(e));
  return out.join('') || '<p></p>';
}

/** The Fountain text of an old script page as document HTML. */
export const fountainToHtml = (code: string): string => scriptDocToHtml(parseScript(code));

/** The same box as a Word-style document: same id and place, the words as formatted text, the script marker gone. */
export function scriptNoteToDoc(note: NoteBlock): NoteBlock {
  const { script: _script, code: _code, ...rest } = note;
  return { ...rest, style: 'text', html: fountainToHtml(note.code ?? ''), doc: { page: true }, w: Math.max(note.w, 816) } as NoteBlock;
}
