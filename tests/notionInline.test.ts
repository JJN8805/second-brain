import { describe, expect, it } from 'vitest';
import { dateChoices, dateLabel, fileIdsInHtml, hostOf, isDateKey, mentionsIn, parseDateWord, safeHttpUrl, subpageIdsInHtml } from '../src/lib/office/notionInline';

const wed = new Date(2026, 4, 6); // Wednesday 6 May 2026

describe('dates typed after @', () => {
  it('knows today, tomorrow, weekdays and exact dates', () => {
    expect(parseDateWord('today', wed)).toBe('2026-05-06');
    expect(parseDateWord('tomorrow', wed)).toBe('2026-05-07');
    expect(parseDateWord('fri', wed)).toBe('2026-05-08');
    expect(parseDateWord('wednesday', wed)).toBe('2026-05-13'); // the NEXT one, never today
    expect(parseDateWord('next week', wed)).toBe('2026-05-13');
    expect(parseDateWord('2026-02-30', wed)).toBeNull();
    expect(parseDateWord('banana', wed)).toBeNull();
  });
  it('offers matching choices and a typed date first', () => {
    expect(dateChoices('to', wed).map((c) => c.label)).toEqual(['Today', 'Tomorrow']);
    expect(dateChoices('2026-12-25', wed)[0]).toEqual({ label: 'Dec 25, 2026', key: '2026-12-25' });
    expect(isDateKey('2026-12-25')).toBe(true);
    expect(dateLabel('nonsense')).toBe('nonsense');
  });
});

describe('addresses and ids read from text', () => {
  it('lets only http and https addresses through', () => {
    expect(safeHttpUrl('example.com/a')).toBe('https://example.com/a');
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('data:text/html,<b>')).toBeNull();
    expect(safeHttpUrl('file:///etc/passwd')).toBeNull();
    expect(safeHttpUrl('')).toBeNull();
    expect(hostOf('https://www.example.com/x')).toBe('example.com');
  });
  it('finds only well-formed file and sub-page ids', () => {
    const html = '<div data-file="abc123" data-kind="image"></div><div data-file="../../etc"></div><div data-subpage="p-1"></div><div data-subpage="a b"></div>';
    expect(fileIdsInHtml(html)).toEqual(['abc123']);
    expect(subpageIdsInHtml(html)).toEqual(['p-1']);
  });
  it('finds [[mentions]]', () => {
    expect(mentionsIn('see [[Trip plan]] and [[Ideas]] but not [[ ]x').map((m) => m.title)).toEqual(['Trip plan', 'Ideas']);
  });
});
