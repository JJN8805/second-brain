import { useEffect, useMemo, useState } from 'react';
import { buildCommands } from '../nav/commands';
import { comboOf, showCombo } from '../../lib/commandKeys';
import { MOD_LABEL } from '../../lib/util';
import { setCommandKey, useCommandKeys } from '../../store/commandKeys';

/** Settings → About: give any command in the palette (Ctrl+P) a shortcut of your own. */
export function CommandKeysEditor() {
  const keys = useCommandKeys((s) => s.keys);
  const [filter, setFilter] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  const mac = MOD_LABEL !== 'Ctrl';
  const commands = useMemo(() => buildCommands().filter((c) => !c.id.startsWith('capture-') && !c.id.startsWith('workspace-')), []);
  const shown = commands.filter((c) => !filter.trim() || c.title.toLowerCase().includes(filter.trim().toLowerCase()));

  useEffect(() => {
    if (!editing) return;
    // Captured before the dialog sees it, so Esc cancels instead of closing Settings.
    const onKey = (e: KeyboardEvent) => {
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') return void (setEditing(null), setError(''));
      if (e.key === 'Backspace' || e.key === 'Delete') {
        setCommandKey(editing, null);
        return void (setEditing(null), setError(''));
      }
      const combo = comboOf(e);
      if (!combo) return void setError('Press a letter, a digit or an F-key together with Ctrl or Alt.');
      const r = setCommandKey(editing, combo);
      if (!r.ok) return void setError(r.error);
      setEditing(null);
      setError('');
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [editing]);

  return (
    <div className="cmdkeys">
      <h4 className="kv-title">Your own shortcuts for commands</h4>
      <p className="muted">Click a command, then press the keys you want (Ctrl or Alt with a letter). Backspace removes it, Esc cancels.</p>
      <input className="field" type="search" placeholder="Find a command" aria-label="Find a command" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <div className="cmdkeys-list" role="list">
        {shown.map((c) => (
          <div key={c.id} className="cmdkeys-row" role="listitem">
            <span>{c.title}</span>
            <button
              className={'btn quickkey-btn' + (editing === c.id ? ' on' : '')}
              aria-label={`${c.title}: ${keys[c.id] ? showCombo(keys[c.id], mac) : 'no shortcut'}. Change`}
              onClick={() => {
                setError('');
                setEditing(editing === c.id ? null : c.id);
              }}
            >
              {editing === c.id ? 'Press keys…' : keys[c.id] ? showCombo(keys[c.id], mac) : 'Set'}
            </button>
          </div>
        ))}
        {!shown.length && <p className="muted">No command matches.</p>}
      </div>
      {error && <p className="quickkeys-error" role="alert">{error}</p>}
    </div>
  );
}
