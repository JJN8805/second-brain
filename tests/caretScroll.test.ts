import { describe, expect, it } from 'vitest';
import { scrollDelta } from '../src/lib/caretScroll';

describe('scrolling the caret above the keyboard', () => {
  it('does nothing when the caret is clear of the keyboard', () => {
    expect(scrollDelta(300, 600)).toBe(0);
  });
  it('scrolls by what is hidden, plus the margin', () => {
    expect(scrollDelta(650, 600)).toBe(66); // 50 hidden + 16 margin
    expect(scrollDelta(600, 600, 20)).toBe(20);
  });
  it('never scrolls back up', () => {
    expect(scrollDelta(10, 600)).toBe(0);
  });
  it('ignores impossible numbers', () => {
    expect(scrollDelta(NaN, 600)).toBe(0);
    expect(scrollDelta(300, Infinity)).toBe(0);
  });
});
