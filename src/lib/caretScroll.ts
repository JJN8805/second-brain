/**
 * How far a page must scroll so the caret is not hidden behind the on-screen keyboard and the bar docked above it.
 * `caretBottom` is the caret's lower edge and `visibleBottom` the lowest visible screen row (both in window coordinates); `margin` is
 * the room to leave under the caret. Returns 0 when the caret is already clear, and never scrolls back up (writing at the top of a long
 * page must not jump).
 */
export function scrollDelta(caretBottom: number, visibleBottom: number, margin = 16): number {
  if (!Number.isFinite(caretBottom) || !Number.isFinite(visibleBottom)) return 0;
  const over = caretBottom + margin - visibleBottom;
  return over > 0 ? Math.ceil(over) : 0;
}
