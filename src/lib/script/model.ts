/**
 * What an older version stored for a script page (pure types). Script pages used to be a code note holding Fountain text (fountain.io) with
 * a layout (screenplay, stage, TV…). They are now written as ordinary documents in the Word-style editor; this is only what is needed to
 * read one made earlier and turn it into a document (`legacy.ts`).
 */
export type ScriptFormat = 'screenplay' | 'tv' | 'stage' | 'av' | 'audio' | 'manuscript';
export const SCRIPT_FORMAT_IDS: readonly ScriptFormat[] = ['screenplay', 'tv', 'stage', 'av', 'audio', 'manuscript'];
export const isScriptFormat = (v: unknown): v is ScriptFormat => typeof v === 'string' && (SCRIPT_FORMAT_IDS as readonly string[]).includes(v);

export type ElType = 'scene' | 'action' | 'character' | 'dialogue' | 'parenthetical' | 'transition' | 'centered' | 'section' | 'synopsis' | 'pagebreak';

export interface ScriptEl {
  type: ElType;
  text: string;
  /** A section's depth (1 = `#`). */
  level?: number;
  /** A character cue spoken at the same time as the next one (Fountain `^`). */
  dual?: boolean;
}

export interface ScriptDoc {
  /** The title page: `[key, value]` in order (Title, Credit, Author, Draft date, Contact…). */
  meta: [string, string][];
  els: ScriptEl[];
}
