import { useEffect, useMemo, useState } from 'react';
import type { ReminderEvery } from '../../types';
import { useNotes } from '../../store/notes';
import { addReminder, closeReminderForm, editReminder, openReminderForm, removeReminder, settleReminders, tickReminder, useReminderForm } from '../../store/reminders';
import { EVERY_CHOICES, GROUP_LABEL, buildRemind, collectReminders, defaultWhen, describeEvery, describeWhen, groupReminders, type ReminderEntry } from '../../lib/reminders';
import { navigate } from '../../lib/route';
import { Icon } from '../ui/Icon';

/**
 * Reminders: things to be told about at a time, like a phone's task list. Each has words, a day, a time and how often it comes back.
 * They are list items under the hood, so the phone and the computer remind you the way they already do for a list item.
 */
export function RemindersView() {
  const pages = useNotes((s) => s.pages);
  const query = useNotes((s) => s.query);
  const editing = useReminderForm((s) => s.editing);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  const all = useMemo(() => collectReminders(Object.values(pages)), [pages]);
  useEffect(() => settleReminders(), [all]);
  const q = query.trim().toLowerCase();
  const shown = q ? all.filter((e) => e.text.toLowerCase().includes(q)) : all;
  const groups = useMemo(() => groupReminders(shown, now), [shown, now]);
  const open = all.filter((e) => !(e.done && !e.remind.every)).length;
  return (
    <>
      <div className="main-head">
        <div className="main-title">
          <h1>Reminders</h1>
          <p>{open ? `${open} coming up. You are told on this computer and on your phone at the time you set.` : 'Nothing to be reminded of yet.'}</p>
        </div>
        <button className="btn primary" onClick={() => openReminderForm('')}>
          <Icon name="plus" size={14} /> New reminder
        </button>
      </div>
      {editing === '' && <ReminderForm key="new" />}
      {groups.length ? (
        groups.map(({ group, items }) => (
          <section key={group} className={'rem-group rem-' + group} aria-label={GROUP_LABEL[group]}>
            <h2 className="rem-head">
              {GROUP_LABEL[group]} <span>{items.length}</span>
            </h2>
            <ul className="rem-list">
              {items.map((e) => (editing === e.itemId ? <li key={e.itemId}><ReminderForm entry={e} /></li> : <Row key={e.itemId} e={e} now={now} />))}
            </ul>
          </section>
        ))
      ) : editing === '' ? null : (
        <div className="empty rem-empty">
          <Icon name="bell" size={28} />
          <p>{q ? 'No reminder matches your search.' : 'Add a reminder and it will tell you, here and on your phone.'}</p>
          {!q && <button className="btn primary" onClick={() => openReminderForm('')}>New reminder</button>}
        </div>
      )}
    </>
  );
}

function Row({ e, now }: { e: ReminderEntry; now: number }) {
  const done = e.done && !e.remind.every;
  const every = describeEvery(e);
  return (
    <li className={'rem-row' + (done ? ' done' : '')}>
      <input type="checkbox" className="rem-tick" checked={done} aria-label={e.remind.every ? `Done: ${e.text} (the next one is set)` : done ? `Not done: ${e.text}` : `Done: ${e.text}`} onChange={() => tickReminder(e.itemId)} />
      <button className="rem-main" onClick={() => openReminderForm(e.itemId)} title="Change this reminder">
        <span className="rem-text">{e.text}</span>
        <span className="rem-meta">
          <span className="rem-when">{describeWhen(e, now)}</span>
          {every && (
            <span className="rem-every">
              <Icon name="repeat" size={12} /> {every}
            </span>
          )}
          {!e.own && <span className="rem-from">from {e.pageTitle || 'Untitled'}</span>}
        </span>
      </button>
      {!e.own && (
        <button className="icon-btn" aria-label={`Open ${e.pageTitle || 'the page'}`} title="Open the page it is on" onClick={() => navigate({ name: 'page', id: e.pageId })}>
          <Icon name="pages" size={16} />
        </button>
      )}
      <button className="icon-btn" aria-label={`Remove the reminder: ${e.text}`} title={e.own ? 'Delete' : 'Remove the reminder (the item stays on its list)'} onClick={() => removeReminder(e.itemId)}>
        <Icon name="trash" size={16} />
      </button>
    </li>
  );
}

/** Words, a day, a time and how often: the same four answers a phone's task asks for. */
function ReminderForm({ entry }: { entry?: ReminderEntry }) {
  const start = entry ? { date: entry.remind.date, time: entry.remind.time } : defaultWhen();
  const [text, setText] = useState(entry?.text ?? '');
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  const [every, setEvery] = useState<ReminderEvery | ''>(entry?.remind.every ?? '');
  const remind = buildRemind(date, time, every);
  const save = () => {
    if (!text.trim() || !remind) return;
    if (entry) editReminder(entry.itemId, { text, remind });
    else addReminder(text, remind);
    closeReminderForm();
  };
  return (
    <form className="rem-form" onSubmit={(ev) => { ev.preventDefault(); save(); }} onKeyDown={(ev) => ev.key === 'Escape' && closeReminderForm()}>
      <input className="field" autoFocus value={text} maxLength={500} placeholder="Remind me to…" aria-label="What to remind you about" onChange={(ev) => setText(ev.target.value)} />
      <div className="rem-when-row">
        <label>
          <span>Day</span>
          <input className="field" type="date" value={date} onChange={(ev) => setDate(ev.target.value)} />
        </label>
        <label>
          <span>Time</span>
          <input className="field" type="time" value={time} onChange={(ev) => setTime(ev.target.value)} />
        </label>
        <label>
          <span>Repeat</span>
          <select className="field" value={every} onChange={(ev) => setEvery(ev.target.value as ReminderEvery | '')}>
            {EVERY_CHOICES.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="rem-actions">
        <button type="button" className="btn" onClick={closeReminderForm}>Cancel</button>
        <button type="submit" className="btn primary" disabled={!text.trim() || !remind}>{entry ? 'Save' : 'Add reminder'}</button>
      </div>
    </form>
  );
}
