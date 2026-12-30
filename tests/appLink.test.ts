import { describe, expect, it } from 'vitest';
import { newLink, openLink, parseAppLink } from '../src/lib/appLink';

describe('secondbrain:// addresses', () => {
  it('reads the four kinds', () => {
    expect(parseAppLink('secondbrain://open?page=abc_123')).toEqual({ kind: 'open', page: 'abc_123' });
    expect(parseAppLink('secondbrain://open?title=Plans&heading=Budget')).toEqual({ kind: 'open', title: 'Plans', heading: 'Budget' });
    expect(parseAppLink('secondbrain://new?title=T&text=hello%20there')).toEqual({ kind: 'new', title: 'T', text: 'hello there' });
    expect(parseAppLink('secondbrain://search?q=tax')).toEqual({ kind: 'search', q: 'tax' });
    expect(parseAppLink('secondbrain://today')).toEqual({ kind: 'today' });
  });
  it('refuses anything else, unsafe ids, pairing links and oversized input', () => {
    for (const bad of ['', 'https://example.com', 'secondbrain://pair?a=1.2.3.4&c=ABCDEFGH', 'secondbrain://open?page=../../x', 'secondbrain://open', 'secondbrain://new', 'secondbrain://delete?page=a', 'javascript:alert(1)', 'secondbrain://search?q=']) {
      expect(parseAppLink(bad), bad).toBeNull();
    }
    expect(parseAppLink('secondbrain://new?text=' + 'a'.repeat(9000))).toBeNull();
    const long = parseAppLink('secondbrain://new?text=' + 'a'.repeat(5000));
    expect(long && long.kind === 'new' && long.text.length).toBe(4000);
  });
  it('round-trips the addresses it makes', () => {
    expect(parseAppLink(openLink('p1', { heading: 'A & B' }))).toEqual({ kind: 'open', page: 'p1', heading: 'A & B' });
    expect(parseAppLink(newLink('x y', 'T'))).toEqual({ kind: 'new', title: 'T', text: 'x y' });
  });
});
