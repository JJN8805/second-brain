import { Fragment, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { MenuChoice } from '../../lib/office/notionBlocks';
import { COARSE } from '../../lib/touch';

export interface SlashState {
  /** Where the "/" is in the document, and where the typed query ends. */
  from: number;
  to: number;
  query: string;
  items: MenuChoice[];
  /** '/' = blocks, '@' = a date or a page. */
  mode: '/' | '@';
  index: number;
  /** The caret's place on screen. */
  x: number;
  y: number;
}

const WIDTH = 324;
const MAX_H = 340;

/** Notion's "/" menu: a floating list of blocks under the caret, filtered as you type, chosen with the keys or the pointer. */
export function SlashMenu({ state, onPick, onHover }: { state: SlashState; onPick: (b: MenuChoice) => void; onHover: (i: number) => void }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [state.index, state.items]);
  const below = state.y + MAX_H + 12 < window.innerHeight;
  const left = Math.max(8, Math.min(state.x, window.innerWidth - WIDTH - 8));
  // On a phone the keyboard covers the lower part of the window, so the menu sits just above the keyboard's bar, wherever the caret is.
  const style = COARSE ? { left: 8, right: 8, width: 'auto', bottom: 'calc(var(--kb, 0px) + 56px)', maxHeight: 'min(46vh, 340px)' } : below ? { left, top: state.y + 6 } : { left, bottom: window.innerHeight - state.y + 26 };
  return createPortal(
    <div ref={list} className="np-slash" role="listbox" aria-label="Insert a block" style={style} onMouseDown={(e) => e.preventDefault()}>
      {state.items.map((b, i) => (
        <Fragment key={b.kind}>
        {(i === 0 || (b.group ?? defaultGroup(state)) !== (state.items[i - 1].group ?? defaultGroup(state))) && <div className="np-slash-head">{b.group ?? defaultGroup(state)}</div>}
        <button type="button" role="option" aria-selected={i === state.index} className={'np-slash-row' + (i === state.index ? ' on' : '')} onMouseMove={() => i !== state.index && onHover(i)} onClick={() => onPick(b)}>
          <span className="np-slash-glyph" aria-hidden="true">{b.glyph}</span>
          <span className="np-slash-text">
            <strong>{b.label}</strong>
            <span>{b.description}</span>
          </span>
        </button>
        </Fragment>
      ))}
    </div>,
    document.body,
  );
}

const defaultGroup = (s: SlashState) => (s.mode === '@' ? 'Dates and pages' : 'Basic blocks');
