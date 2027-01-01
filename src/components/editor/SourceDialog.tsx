import { useEffect, useState } from 'react';
import { useNotes } from '../../store/notes';
import { closeSourceView, useSourceView } from '../../store/sourceView';
import { toast } from '../../store/ui';

/** "Show as Markdown": the page's words as the Markdown a file export would write, read-only, with a Copy button. Nothing leaves the computer. */
export function SourceDialog() {
  const pageId = useSourceView((s) => s.pageId);
  const page = useNotes((s) => (pageId ? s.pages[pageId] : undefined));
  const [text, setText] = useState('');
  useEffect(() => {
    if (!page) return setText('');
    let live = true;
    void import('../../export/export').then(({ pageToMarkdown }) => {
      if (live) setText(pageToMarkdown(page, () => '', '', () => '', () => null));
    });
    return () => {
      live = false;
    };
    // The text is worked out once when it opens: it should not shift while it is being read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId]);
  if (!pageId || !page) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied the Markdown');
    } catch {
      toast('Couldn’t copy. Select the text and copy it by hand.');
    }
  };
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && closeSourceView()}>
      <div className="dialog source-dialog" role="dialog" aria-modal="true" aria-label="Markdown source" onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), closeSourceView())}>
        <h3>Markdown of “{page.title || 'Untitled'}”</h3>
        <textarea className="source-text" readOnly value={text} aria-label="Markdown" spellCheck={false} autoFocus />
        <div className="dialog-actions">
          <button className="btn" onClick={closeSourceView}>Close</button>
          <button className="btn primary" onClick={() => void copy()}>Copy</button>
        </div>
      </div>
    </div>
  );
}
