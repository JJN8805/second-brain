import type { FocusEvent, KeyboardEvent } from 'react';
import { COARSE } from '../../lib/touch';

/** Props for a one-line cell input on a phone: keep the cell in view above the keyboard and let Enter put the keyboard away. */
export function cellTouch() {
  if (!COARSE) return {};
  return {
    enterKeyHint: 'done' as const,
    onFocus: (e: FocusEvent<HTMLInputElement>) => {
      const el = e.currentTarget;
      setTimeout(() => el.scrollIntoView({ block: 'center', inline: 'nearest' }), 300);
    },
    onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') e.currentTarget.blur();
    },
  };
}
