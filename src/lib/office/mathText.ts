/** Pure limits and text forms for math and diagram blocks of a script page. */
export const MAX_TEX = 4000;
export const MAX_DIAGRAM = 6000;

export const cleanTex = (v: unknown): string => (typeof v === 'string' ? v.replace(/\u0000/g, '').slice(0, MAX_TEX) : '');
export const cleanDiagram = (v: unknown): string => (typeof v === 'string' ? v.replace(/\u0000/g, '').slice(0, MAX_DIAGRAM) : '');

/** The words an old version, a Word file and a plain export show for a formula. */
export const mathText = (tex: string): string => `$$ ${cleanTex(tex).trim()} $$`;
/** The same for a diagram. */
export const diagramText = (src: string): string => '```mermaid\n' + cleanDiagram(src).trim() + '\n```';

/** Markdown for each (the formula between $$ lines, the diagram in a ```mermaid fence that cannot be closed from inside). */
export const mathMarkdown = (tex: string): string => `\n\n$$\n${cleanTex(tex).trim().replace(/\$\$/g, '$ $')}\n$$\n\n`;
export const diagramMarkdown = (src: string): string => `\n\n\`\`\`mermaid\n${cleanDiagram(src).trim().replace(/```/g, "'''")}\n\`\`\`\n\n`;

