import { ScriptScreen } from '../script/ScriptScreen';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { pageApp } from '../../lib/office/app';
import { useNotes } from '../../store/notes';
import { setSidePage, useTabs } from '../../store/tabs';
import { navigate } from '../../lib/route';
import { useFeature } from '../../store/features';
import { usePhone } from '../ui/usePhone';

/** A script page shown beside the page on screen (read and write both). Other kinds of page are opened in the main view. */
export function SplitPane({ active }: { active: string | null }) {
  const side = useTabs((s) => s.side);
  const page = useNotes((s) => (side ? s.pages[side] : undefined));
  const on = useFeature('tabs');
  const phone = usePhone();
  if (!on || phone || !side || !page || side === active) return null;
  const isScript = ['doc', 'script'].includes(pageApp(page) ?? '');
  return (
    <aside className="split-pane" aria-label="Page shown beside">
      <div className="split-head">
        <span className="split-title">{page.title || 'Untitled'}</span>
        <button type="button" className="btn" onClick={() => (setSidePage(null), navigate({ name: 'page', id: side }))}>Open in main view</button>
        <button type="button" className="btn" aria-label="Close the side page" onClick={() => setSidePage(null)}>×</button>
      </div>
      <div className="split-body">
        {isScript ? (
          <ErrorBoundary resetKey={side} fallback={() => <p className="muted">This page could not be shown here.</p>}>
            <ScriptScreen key={side} pageId={side} />
          </ErrorBoundary>
        ) : (
          <p className="muted">Only script pages can be shown beside. Open this one in the main view.</p>
        )}
      </div>
    </aside>
  );
}
