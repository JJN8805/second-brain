import { describe, expect, it } from 'vitest';
import { htmlToMarkdown } from '../src/export/export';

describe('Markdown of script blocks', () => {
  const md = htmlToMarkdown('<div data-toc="1">Table of contents</div><table><tbody><tr><th>A</th><th>B|c</th></tr><tr><td>1</td><td>2</td></tr></tbody></table><div data-bookmark data-url="https://example.com" data-title="Ex">x</div><div data-bookmark data-url="javascript:alert(1)" data-title="Bad">x</div><div data-button data-label="Go">Go</div>');
  it('writes a table as a Markdown table', () => {
    expect(md).toContain('| A | B\\|c |');
    expect(md).toContain('| --- | --- |');
    expect(md).toContain('| 1 | 2 |');
  });
  it('writes a bookmark as a link, never a script address, and leaves out the contents list and buttons', () => {
    expect(md).toContain('[Ex](https://example.com)');
    expect(md).not.toContain('javascript');
    expect(md).not.toContain('Table of contents');
    expect(md).not.toContain('Go');
  });
});
