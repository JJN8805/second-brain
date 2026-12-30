import { describe, expect, it } from 'vitest';
import { embedContent, embedText, headingsOfHtml, parseEmbedText, sectionHtml, topLevel, withoutEmbeds } from '../src/lib/office/embed';

const doc = '<h1>Garden</h1><p>Intro</p><h2>Beds</h2><p>Raised</p><ul><li>one</li><li>two</li></ul><h2>Tools</h2><p>Spade</p><h1>Other</h1><p>x</p>';

describe('embedding a page', () => {
  it('splits html into its top-level pieces, keeping nested lists whole', () => {
    expect(topLevel('<p>a</p><ul><li>b</li><li><p>c</p></li></ul><hr><p>d<br>e</p>')).toEqual(['<p>a</p>', '<ul><li>b</li><li><p>c</p></li></ul>', '<hr>', '<p>d<br>e</p>']);
  });
  it('takes a section up to the next heading of the same or a higher level', () => {
    expect(sectionHtml(doc, 'Beds')).toBe('<h2>Beds</h2><p>Raised</p><ul><li>one</li><li>two</li></ul>');
    expect(sectionHtml(doc, 'garden')).toBe('<h1>Garden</h1><p>Intro</p><h2>Beds</h2><p>Raised</p><ul><li>one</li><li>two</li></ul><h2>Tools</h2><p>Spade</p>');
    expect(sectionHtml(doc, 'Nothing')).toBeNull();
    expect(sectionHtml(doc, '')).toBe(doc);
  });
  it('lists the headings', () => {
    expect(headingsOfHtml(doc).map((h) => `${h.level}:${h.text}`)).toEqual(['1:Garden', '2:Beds', '2:Tools', '1:Other']);
  });
  it('never shows an embed inside an embed', () => {
    const html = '<p>a</p><div data-embed="" data-embed-page="x" data-embed-heading="">![[X]]</div><p>b</p>';
    expect(withoutEmbeds(html)).toBe('<p>a</p><p>b</p>');
    expect(embedContent(html, '')).toBe('<p>a</p><p>b</p>');
  });
  it('writes and reads the typed form', () => {
    expect(embedText('Garden', 'Beds')).toBe('![[Garden#Beds]]');
    expect(embedText('', '')).toBe('![[Untitled]]');
    expect(parseEmbedText('![[Garden#Beds]]')).toEqual({ title: 'Garden', heading: 'Beds' });
    expect(parseEmbedText('![[Garden]]')).toEqual({ title: 'Garden', heading: '' });
    expect(parseEmbedText('[[Garden]]')).toBeNull();
  });
  it('copes with odd html without hanging', () => {
    expect(topLevel('<p>unclosed')).toEqual(['<p>unclosed']);
    expect(topLevel('</p></p>text')).toEqual(['text']);
    expect(topLevel('')).toEqual([]);
  });
});
