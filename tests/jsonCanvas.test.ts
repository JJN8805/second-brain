import { describe, expect, it } from 'vitest';
import { jsonCanvasToPage, pageToJsonCanvas } from '../src/lib/jsonCanvas';
import type { Block, Page } from '../src/types';

const strip = (h: string) => h.replace(/<[^>]+>/g, '');
const helpers = { markdown: strip, filePath: () => '' };
const mk = (blocks: Block[], arrows: Page['arrows'] = []): Page => ({ id: 'p', title: 'T', groupId: null, blocks, arrows, created: 1, updated: 1, rev: 1, sheet: null });
const note = (id: string, x: number, y: number, html: string, extra: object = {}): Block => ({ id, type: 'note', style: 'text', x, y, w: 200, h: 80, z: 1, html, ...extra }) as Block;

describe('JSON Canvas', () => {
  it('exports boxes, frames and arrows', () => {
    const page = mk(
      [
        { id: 'f', type: 'frame', x: 0, y: 0, w: 600, h: 400, z: 0, title: 'Ideas', color: 'red', collapsed: false } as Block,
        note('a', 20, 20, '<p>Hello</p>', { tint: 'yellow' }),
        { id: 'c', type: 'checklist', x: 300, y: 20, w: 200, h: 80, z: 1, items: [{ id: 'i', text: 'Milk', done: true }] } as Block,
      ],
      [{ id: 'r', from: 'a', to: 'c', heads: 'one', style: 'solid', z: 1 }],
    );
    const out = pageToJsonCanvas(page, helpers);
    expect(out.nodes.map((n) => n.type)).toEqual(['group', 'text', 'text']);
    expect(out.nodes[0]).toMatchObject({ label: 'Ideas', color: '1' });
    expect(out.nodes[1]).toMatchObject({ text: 'Hello', color: '3' });
    expect(out.nodes[2].text).toBe('- [x] Milk');
    expect(out.edges[0]).toMatchObject({ fromNode: 'a', toNode: 'c', fromSide: 'right', toSide: 'left', toEnd: 'arrow', fromEnd: 'none' });
  });

  it('round-trips the text, the group and the arrow', () => {
    const page = mk(
      [{ id: 'f', type: 'frame', x: 0, y: 0, w: 600, h: 400, z: 0, title: 'G', color: 'blue', collapsed: false } as Block, note('a', 20, 20, '<p>One</p>'), note('b', 700, 20, '<p>Two</p>')],
      [{ id: 'r', from: 'a', to: 'b', heads: 'both', style: 'solid', z: 1 }],
    );
    const back = jsonCanvasToPage(JSON.stringify(pageToJsonCanvas(page, { markdown: (h) => strip(h), filePath: () => '' })), 'x');
    expect(back.blocks).toHaveLength(3);
    const frame = back.blocks.find((b) => b.type === 'frame')!;
    const one = back.blocks.find((b) => b.type === 'note' && b.html.includes('One'))!;
    const two = back.blocks.find((b) => b.type === 'note' && b.html.includes('Two'))!;
    expect(one.frameId).toBe(frame.id);
    expect(two.frameId ?? null).toBeNull();
    expect(back.arrows).toHaveLength(1);
    expect(back.arrows[0]).toMatchObject({ from: one.id, to: two.id, heads: 'both' });
  });

  it('moves negative positions into view and gives arrows the format default (an arrow at the end)', () => {
    const doc = { nodes: [{ id: 'a', type: 'text', x: -500, y: -300, width: 100, height: 50, text: '**hi**' }, { id: 'b', type: 'text', x: 0, y: 0, width: 100, height: 50, text: 'yo' }], edges: [{ id: 'e', fromNode: 'a', toNode: 'b' }] };
    const r = jsonCanvasToPage(JSON.stringify(doc));
    expect(Math.min(...r.blocks.map((b) => b.x))).toBeGreaterThanOrEqual(0);
    expect(r.blocks[0].type === 'note' && r.blocks[0].html).toContain('<strong>hi</strong>');
    expect(r.arrows[0].heads).toBe('one');
  });

  it('is safe with hostile input', () => {
    expect(() => jsonCanvasToPage('nope')).toThrow(/JSON Canvas/);
    expect(() => jsonCanvasToPage('{"nodes":5}')).toThrow(/JSON Canvas/);
    const bad = { nodes: [{ id: 'a', type: 'text', x: 1e99, y: NaN, width: -5, height: 'x', text: '<img src=x onerror=alert(1)>' }, { id: 'a', type: 'text', text: 'dup' }, { id: 'l', type: 'link', url: 'javascript:alert(1)' }, { id: 'f', type: 'file', file: '../../etc/passwd' }, null, 7, { type: 'text' }], edges: [{ fromNode: 'zz', toNode: 'a' }, null, { fromNode: 'a', toNode: 'a' }] };
    const r = jsonCanvasToPage(JSON.stringify(bad));
    for (const b of r.blocks) {
      expect(b.x).toBeLessThan(300000);
      if (b.type === 'note') expect(b.html).not.toMatch(/<img|href="javascript:/i);
    }
    expect(r.arrows).toEqual([]);
    expect(r.skipped).toBeGreaterThan(0);
  });

  it('caps the number of nodes', () => {
    const nodes = Array.from({ length: 4000 }, (_, i) => ({ id: 'n' + i, type: 'text', x: i, y: 0, width: 10, height: 10, text: 'x' }));
    expect(jsonCanvasToPage(JSON.stringify({ nodes })).blocks.length).toBe(3000);
  });
});
