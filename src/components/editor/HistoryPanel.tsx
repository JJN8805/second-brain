import { useEffect, useState } from 'react';
import type { Snapshot } from '../../storage/types';
import { getStorage, restoreSnapshot, useNotes } from '../../store/notes';
import { diffText, unchanged } from '../../lib/textDiff';
import { pageText } from '../../lib/pageText';
import { Thumbnail } from '../library/Thumbnail';

const fmt = (t: number) => {
  const d = new Date(t);
  const day = new Date();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === day.toDateString()) return `Today ${time}`;
  day.setDate(day.getDate() - 1);
  if (d.toDateString() === day.toDateString()) return `Yesterday ${time}`;
  return `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${time}`;
};

/** Earlier versions of this page, kept on this device only. */
export function HistoryPanel({ pageId, onClose }: { pageId: string; onClose: () => void }) {
  const [snaps, setSnaps] = useState<Snapshot[] | null>(null);
  const [diffId, setDiffId] = useState<string | null>(null);
  const current = useNotes((st) => st.pages[pageId]);

  useEffect(() => {
    let live = true;
    getStorage()
      .listSnapshots(pageId)
      .then((l) => live && setSnaps(l))
      .catch(() => live && setSnaps([]));
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => {
      live = false;
      window.removeEventListener('keydown', key);
    };
  }, [pageId, onClose]);

  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog history" role="dialog" aria-label="Page history">
        <h2>History</h2>
        <p>Earlier versions of this page, kept on this device only: hourly for 2 days, then daily for 30 days.</p>
        {snaps === null ? null : snaps.length === 0 ? (
          <p>No earlier versions yet. They appear as you keep editing this page.</p>
        ) : (
          <ul className="history-list">
            {snaps.map((s) => (
              <li key={s.id} className="history-item">
                <div className="history-thumb">
                  <Thumbnail blocks={s.blocks} arrows={s.arrows} />
                </div>
                <div className="history-info">
                  <div className="card-title">{fmt(s.taken)}</div>
                  <div className="card-meta">
                    {s.blocks.length} box{s.blocks.length === 1 ? '' : 'es'}
                    {s.title ? ` · ${s.title}` : ''}
                  </div>
                  <button className="btn" aria-pressed={diffId === s.id} onClick={() => setDiffId(diffId === s.id ? null : s.id)}>
                    {diffId === s.id ? 'Hide changes' : 'Show changes'}
                  </button>{' '}
                  <button
                    className="btn"
                    onClick={async () => {
                      await restoreSnapshot(pageId, s);
                      onClose();
                    }}
                  >
                    Restore this version
                  </button>
                  {diffId === s.id && current && <Changes before={pageText({ title: s.title ?? '', blocks: s.blocks })} after={pageText({ title: current.title, blocks: current.blocks })} />}
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="row">
          <button className="btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

/** The words of an earlier version against the page now: removed words struck through in red, new words in green. */
function Changes({ before, after }: { before: string; after: string }) {
  const parts = diffText(before, after);
  if (unchanged(parts)) return <p className="history-diff same">This version has the same words as the page now.</p>;
  return (
    <p className="history-diff" aria-label="Changes since this version">
      {parts.map((p, i) => (p.kind === 'same' ? <span key={i}>{p.text}</span> : p.kind === 'add' ? <ins key={i}>{p.text}</ins> : <del key={i}>{p.text}</del>))}
    </p>
  );
}
