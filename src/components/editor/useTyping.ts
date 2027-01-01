import { useEffect, useState } from 'react';
import { isTextEntry } from '../../lib/util';
import { trackKeyboardInset } from './keyboardInset';

/**
 * On a touch screen: true while a text field in the page area has the focus, which is when the on-screen keyboard is up. The page then
 * gives the keyboard's room back (the add tools and zoom buttons step aside) and docks the formatting bar just above the keyboard.
 * Also keeps `--kb` (the keyboard's height as the page sees it) up to date for the bar.
 */
export function useTyping(enabled: boolean): boolean {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let timer = 0;
    // A read-only field (a frame's title until it is selected) brings up no keyboard, so it is not typing.
    const inPage = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('.ed-body') && isTextEntry(t) && !(t instanceof HTMLInputElement && t.readOnly);
    const onIn = (e: FocusEvent) => {
      window.clearTimeout(timer);
      setTyping(inPage(e.target));
    };
    const onOut = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setTyping(false), 80); // a new focus right after (box to box) cancels it
    };
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    const stopInset = trackKeyboardInset();
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
      stopInset();
    };
  }, [enabled]);
  return enabled && typing;
}
