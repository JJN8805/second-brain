import { useState } from 'react';
import { docBlock } from '../../lib/office/app';
import { parsePropText, setPageProp } from '../../store/pageProps';
import { useNotes } from '../../store/notes';

/** The properties of a script page (a name and a value each), above its text. Shown when it has some, or on pressing "Add property". */
export function PageProps({ pageId, locked }: { pageId: string; locked: boolean }) {
  const props = useNotes((s) => docBlock(s.pages[pageId]?.blocks ?? [])?.doc?.props);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const entries = Object.entries(props ?? {});
  if (!entries.length && !adding) {
    return locked ? null : (
      <div className="np-props np-props-empty">
        <button type="button" className="np-ghost" onClick={() => setAdding(true)}>+ Add property</button>
      </div>
    );
  }
  const commit = () => {
    const n = name.trim();
    setAdding(false);
    setName('');
    if (n) setPageProp(pageId, n, '');
  };
  return (
    <div className="np-props" role="group" aria-label="Properties">
      {entries.map(([k, v]) => (
        <label key={k} className="np-prop">
          <span className="np-prop-name">{k}</span>
          {Array.isArray(v) ? (
            <input className="np-prop-value" aria-label={k} value={v.join(', ')} readOnly={locked} onChange={(e) => setPageProp(pageId, k, e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} />
          ) : v === true ? (
            <input type="checkbox" aria-label={k} checked disabled={locked} onChange={() => setPageProp(pageId, k, undefined)} />
          ) : (
            <input className="np-prop-value" aria-label={k} value={String(v)} readOnly={locked} onChange={(e) => setPageProp(pageId, k, parsePropText(e.target.value) ?? '')} />
          )}
          {!locked && <button type="button" className="np-prop-x" aria-label={`Remove ${k}`} title="Remove" onClick={() => setPageProp(pageId, k, undefined)}>×</button>}
        </label>
      ))}
      {adding && (
        <input
          className="np-prop-new"
          autoFocus
          aria-label="Name of the new property"
          placeholder="Property name"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') (setAdding(false), setName(''));
          }}
        />
      )}
      {!adding && !locked && <button type="button" className="np-ghost" onClick={() => setAdding(true)}>+ Add property</button>}
    </div>
  );
}
