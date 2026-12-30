import { describe, expect, it } from 'vitest';
import { fillVariables, formatDate } from '../src/lib/templateVars';

const now = new Date(2026, 11, 3, 9, 5, 7); // Thursday 3 December 2026

describe('template variables', () => {
  it('fills the date, time and title', () => {
    expect(fillVariables('{{date}} {{time}} {{title}}', { title: 'Plan', now })).toBe('2026-12-03 09:05 Plan');
  });
  it('takes your own format', () => {
    expect(fillVariables('{{date:dddd D MMMM YYYY}}', { title: '', now })).toBe('Thursday 3 December 2026');
    expect(fillVariables('{{time:H.mm.ss}}', { title: '', now })).toBe('9.05.07');
    expect(formatDate(now, '[Week of] MMM D, YY')).toBe('Week of Dec 3, 26');
  });
  it('leaves unknown variables alone and is case-insensitive about names', () => {
    expect(fillVariables('{{foo}} {{DATE}}', { title: '', now })).toBe('{{foo}} 2026-12-03');
  });
  it('escapes a title put into HTML, so it can never add markup', () => {
    expect(fillVariables('<p>{{title}}</p>', { title: '<img src=x onerror=1>', now }, true)).toBe('<p>&lt;img src=x onerror=1&gt;</p>');
    expect(fillVariables('{{title}}', { title: '<b>', now })).toBe('<b>');
  });
  it('uses Untitled for an empty title', () => {
    expect(fillVariables('{{title}}', { title: '', now })).toBe('Untitled');
  });
});
