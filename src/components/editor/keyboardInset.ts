/**
 * Keeps the CSS variable `--kb` equal to the height of the on-screen keyboard as the page sees it (the window keeps its full height
 * while the keyboard covers the bottom; `visualViewport` is what shrinks). Returns the function that stops it. Shared by the canvas
 * editor's format bar and the script page's keyboard bar.
 */
export function trackKeyboardInset(): () => void {
  const vv = window.visualViewport;
  const inset = () => document.documentElement.style.setProperty('--kb', `${Math.max(0, Math.round(window.innerHeight - (vv?.height ?? window.innerHeight) - (vv?.offsetTop ?? 0)))}px`);
  vv?.addEventListener('resize', inset);
  vv?.addEventListener('scroll', inset);
  inset();
  return () => {
    vv?.removeEventListener('resize', inset);
    vv?.removeEventListener('scroll', inset);
    document.documentElement.style.removeProperty('--kb');
  };
}
