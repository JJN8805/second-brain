import { describe, expect, it } from 'vitest';
import { htmlToMarkdown } from '../src/export/export';
import { MAX_DIAGRAM, MAX_TEX, cleanDiagram, cleanTex, diagramMarkdown, diagramText, mathMarkdown, mathText } from '../src/lib/office/mathText';
import { readFileSync } from 'node:fs';

describe('formulas and diagrams on a script page', () => {
  it('limits and cleans what is stored', () => {
    expect(cleanTex('x\u0000y')).toBe('xy');
    expect(cleanTex('a'.repeat(MAX_TEX + 50))).toHaveLength(MAX_TEX);
    expect(cleanTex(7)).toBe('');
    expect(cleanDiagram('a'.repeat(MAX_DIAGRAM + 50))).toHaveLength(MAX_DIAGRAM);
  });
  it('shows words where the picture cannot be', () => {
    expect(mathText(' E=mc^2 ')).toBe('$$ E=mc^2 $$');
    expect(diagramText('graph TD\nA-->B')).toBe('```mermaid\ngraph TD\nA-->B\n```');
  });
  it('cannot be broken out of in Markdown', () => {
    expect(mathMarkdown('a $$ b')).not.toContain('a $$ b');
    expect(diagramMarkdown('A --> B\n```\nevil')).not.toMatch(/```\nevil/);
  });
  it('are on the sanitiser allow-list (the browser check runs the real sanitiser), and written to Markdown', () => {
    const util = readFileSync('src/lib/util.ts', 'utf8');
    for (const a of ['data-math', 'data-diagram', 'data-query', 'data-embed', 'data-embed-page', 'data-embed-heading']) expect(util).toContain(`'${a}'`);
    const md = htmlToMarkdown('<p>a</p><div data-math="x^2">$$ x^2 $$</div><div data-diagram="graph TD; A--&gt;B">d</div>');
    expect(md).toContain('$$\nx^2\n$$');
    expect(md).toContain('```mermaid\ngraph TD; A-->B\n```');
  });
});
