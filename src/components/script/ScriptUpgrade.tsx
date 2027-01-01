import { useEffect } from 'react';
import type { Draft } from 'immer';
import type { Block } from '../../types';
import { scriptBlock } from '../../lib/office/app';
import { scriptNoteToDoc } from '../../lib/script/legacy';
import { mutatePage, useNotes } from '../../store/notes';

/**
 * A script made by an older version opens here once: it is turned into a Word-style document (same words, same order, the special
 * script layout dropped) as ONE undo step, and the page then opens as the document it now is. Nothing is deleted: Undo brings the old
 * script back, and the text of every element is in the document.
 */
export function ScriptUpgrade({ pageId }: { pageId: string }) {
  const found = useNotes((s) => !!scriptBlock(s.pages[pageId]?.blocks ?? []));
  useEffect(() => {
    if (!found) return;
    mutatePage(pageId, (p) => {
      const i = p.blocks.findIndex((b) => b.type === 'note' && b.style === 'code' && !!b.script?.page);
      if (i < 0) return;
      p.blocks[i] = scriptNoteToDoc(p.blocks[i] as never) as Draft<Block>;
    });
  }, [found, pageId]);
  return (
    <div className="doc-screen" role="status">
      <p className="doc-status">Turning this script into a document…</p>
    </div>
  );
}
