import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BRUSHES, DEFAULT_PREFS, DEFAULT_STYLE, PALETTE, SHAPES, STICKERS, appStatePatch, cleanColor, cleanStyle, elementPatch, excalidrawTool, hasStyle,
  parsePrefs, savePadding, styleForBrush, styleOfElement, toolFor,
} from '../src/lib/drawTools';

describe('what each tool means to Excalidraw', () => {
  it('brushes are freehand, shapes keep their names, select and pick are the pointer', () => {
    expect(BRUSHES.map((b) => excalidrawTool(b.id))).toEqual(['freedraw', 'freedraw', 'freedraw', 'freedraw']);
    expect(SHAPES.map((s) => excalidrawTool(s.id))).toEqual(['rectangle', 'ellipse', 'diamond', 'line', 'arrow']);
    expect(excalidrawTool('eraser')).toBe('eraser');
    for (const t of ['select', 'pick', 'sticker', 'fill'] as const) expect(excalidrawTool(t)).toBe('selection');
  });
  it('a keyboard shortcut in Excalidraw moves the rail to the matching tool', () => {
    expect(toolFor('freedraw', 'marker', 'rectangle')).toBe('marker');
    expect(toolFor('ellipse', 'pen', 'pen')).toBe('ellipse');
    expect(toolFor('eraser', 'pen', 'pen')).toBe('eraser');
    expect(toolFor('selection', 'pen', 'pencil')).toBe('pick');
    expect(toolFor('selection', 'pen', 'sticker')).toBe('sticker'); // placing a sticker keeps Excalidraw on its pointer
    expect(toolFor('selection', 'pen', 'fill')).toBe('fill');
    expect(toolFor('hand', 'pen', 'marker')).toBe('marker');
  });
  it('only tools that draw something have a style panel', () => {
    expect(hasStyle('pencil')).toBe(true);
    expect(hasStyle('eraser')).toBe(false);
    expect(hasStyle('select')).toBe(false);
  });
});

describe('brushes', () => {
  it('each brush brings its own width and see-through amount and keeps the colour', () => {
    const red = { ...DEFAULT_STYLE, stroke: '#e03131', size: 9, opacity: 20 };
    const hl = styleForBrush(red, 'highlighter');
    expect(hl).toMatchObject({ stroke: '#e03131', opacity: 35 });
    expect(hl.size).toBe(BRUSHES.find((b) => b.id === 'highlighter')!.size);
    expect(styleForBrush(hl, 'pencil')).toMatchObject({ opacity: 100, size: 1 });
  });
  it('the highlighter is wider and fainter than the pencil', () => {
    const [pencil, , , hl] = BRUSHES;
    expect(hl.size).toBeGreaterThan(pencil.size);
    expect(hl.opacity).toBeLessThan(pencil.opacity);
  });
  it('the saved picture keeps room for the widest stroke (freehand strokes are painted wider than their setting)', () => {
    expect(savePadding([])).toBe(16);
    expect(savePadding([1, 2])).toBe(16);
    expect(savePadding([10])).toBeGreaterThanOrEqual(10 * 4.25 / 2);
    expect(savePadding([20, 4])).toBeGreaterThan(savePadding([10]));
  });
});

describe('the style handed to Excalidraw', () => {
  it('a shape is filled only when it has a fill colour and a fill look', () => {
    const s = { ...DEFAULT_STYLE, fill: '#ffec99', fillStyle: 'solid' as const };
    expect(appStatePatch(s, 'rectangle').currentItemBackgroundColor).toBe('#ffec99');
    expect(appStatePatch(s, 'pencil').currentItemBackgroundColor).toBe('transparent'); // a freehand line has no inside
    expect(appStatePatch({ ...s, fillStyle: 'none' }, 'ellipse').currentItemBackgroundColor).toBe('transparent');
    expect(appStatePatch(s, 'fill').currentItemBackgroundColor).toBe('#ffec99');
  });
  it('always draws plain, smooth lines (no sketchy wobble)', () => {
    expect(appStatePatch(DEFAULT_STYLE, 'pen')).toMatchObject({ currentItemRoughness: 0, currentItemStrokeStyle: 'solid', currentItemStrokeWidth: 2, currentItemOpacity: 100 });
  });
});

describe('changing what is already drawn', () => {
  const style = { ...DEFAULT_STYLE, stroke: '#2f9e44', fill: '#b2f2bb', size: 4, opacity: 60 };
  it('changes only what was asked', () => {
    expect(elementPatch({ type: 'rectangle' }, style, { stroke: true })).toEqual({ strokeColor: '#2f9e44' });
    expect(elementPatch({ type: 'freedraw' }, style, { size: true, opacity: true })).toEqual({ strokeWidth: 4, opacity: 60 });
  });
  it('a line or freehand stroke has no inside to fill', () => {
    expect(elementPatch({ type: 'line' }, style, { fill: true })).toEqual({});
    expect(elementPatch({ type: 'freedraw' }, style, { fill: true, fillStyle: true })).toEqual({});
    expect(elementPatch({ type: 'ellipse' }, style, { fill: true })).toMatchObject({ backgroundColor: '#b2f2bb', fillStyle: 'solid' });
  });
  it('a sticker or text keeps its size when the line width changes', () => {
    expect(elementPatch({ type: 'text' }, style, { size: true })).toEqual({});
  });
  it('reads a stroke\'s look for the panel, repairing what is damaged', () => {
    expect(styleOfElement({ strokeColor: '#e03131', backgroundColor: 'transparent', fillStyle: 'hachure', strokeWidth: 6, opacity: 50 }, DEFAULT_STYLE)).toEqual({ stroke: '#e03131', fill: 'transparent', fillStyle: 'hachure', size: 6, opacity: 50 });
    expect(styleOfElement({ strokeColor: 'javascript:1', strokeWidth: 'x', opacity: 500 }, DEFAULT_STYLE)).toMatchObject({ stroke: DEFAULT_STYLE.stroke, size: DEFAULT_STYLE.size, opacity: 100 });
  });
});

describe('what is remembered between visits', () => {
  it('colours are plain hex or transparent; anything else is refused', () => {
    expect(cleanColor('#ABC', '#000')).toBe('#abc');
    expect(cleanColor('transparent', '#000')).toBe('transparent');
    for (const bad of ['red', 'url(x)', '#12', '#12345g', 'expression(1)', 5, null, undefined, '"><script>']) expect(cleanColor(bad, '#111')).toBe('#111');
  });
  it('a damaged or unknown saved choice becomes the defaults', () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('{nope')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs(JSON.stringify({ brush: 'airbrush', shape: 'star', sticker: '<img>', style: { size: 9999, opacity: -4, stroke: 'x' } }))).toEqual({
      ...DEFAULT_PREFS,
      style: { ...DEFAULT_STYLE, size: 60, opacity: 10 },
    });
  });
  it('a good saved choice is kept', () => {
    const saved = { brush: 'marker', shape: 'arrow', sticker: STICKERS[1].items[0], style: { stroke: PALETTE[2], fill: PALETTE[4], fillStyle: 'hachure', size: 4, opacity: 70 } };
    expect(parsePrefs(JSON.stringify(saved))).toEqual(saved);
  });
  it('clamps sizes and see-through amounts', () => {
    expect(cleanStyle({ size: 0, opacity: 1000 })).toMatchObject({ size: 1, opacity: 100 });
  });
});

describe('the sticker choice', () => {
  it('is plain emoji in groups, with no repeats', () => {
    const all = STICKERS.flatMap((g) => g.items);
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeGreaterThanOrEqual(50);
    for (const e of all) expect(e).not.toMatch(/[<>&"']/);
  });
});

/* ---- the store: choosing tools and styles reaches Excalidraw and is remembered ---- */

class Mem {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
}

describe('the drawing store', () => {
  let store: typeof import('../src/store/draw');
  let calls: unknown[][];
  beforeEach(async () => {
    vi.resetModules();
    vi.stubGlobal('localStorage', new Mem());
    store = await import('../src/store/draw');
    calls = [];
    store.registerDraw({
      setTool: (t) => calls.push(['tool', t]),
      applyStyle: (s, t) => calls.push(['style', s.stroke, s.size, t]),
      restyleSelected: (s, c) => calls.push(['restyle', s.stroke, Object.keys(c)]),
      addSticker: (e) => calls.push(['sticker', e]),
      deleteSelected: () => calls.push(['delete']),
    });
    calls.length = 0;
    store.closeDraw();
  });
  it('picking a drawing tool opens draw mode and tells Excalidraw; Select leaves it', () => {
    store.pickTool('pen');
    expect(store.useDraw.getState()).toMatchObject({ open: true, tool: 'pen', brush: 'pen' });
    expect(calls[0]).toEqual(['tool', 'freedraw']);
    store.pickTool('select');
    expect(store.useDraw.getState()).toMatchObject({ open: false, tool: 'select' });
  });
  it('a brush brings its own size, a shape is never left see-through by the highlighter', () => {
    store.pickTool('highlighter');
    expect(store.useDraw.getState().style.opacity).toBe(35);
    store.pickTool('rectangle');
    expect(store.useDraw.getState().style).toMatchObject({ opacity: 100, size: 2 });
    expect(store.useDraw.getState().shape).toBe('rectangle');
  });
  it('changing the colour changes what is drawn next, and the picked strokes only when there are some', () => {
    store.pickTool('pencil');
    calls.length = 0;
    store.changeStyle({ stroke: '#e03131' });
    expect(calls).toEqual([['style', '#e03131', 1, 'pencil']]);
    store.reportDraw('pick', { ...store.useDraw.getState().style });
    calls.length = 0;
    store.changeStyle({ size: 3 });
    expect(calls.map((c) => c[0])).toEqual(['style', 'restyle']);
    expect(calls[1][2]).toEqual(['size']);
  });
  it('choosing a fill colour turns a "no fill" look back to solid so the choice shows', () => {
    store.pickTool('rectangle');
    store.changeStyle({ fillStyle: 'none' });
    store.changeStyle({ fill: '#a5d8ff' });
    expect(store.useDraw.getState().style).toMatchObject({ fill: '#a5d8ff', fillStyle: 'solid' });
  });
  it('the Fill tool starts with a colour so it does something at once', () => {
    store.pickTool('fill');
    expect(store.useDraw.getState().style.fill).not.toBe('transparent');
  });
  it('a sticker is added through Excalidraw and remembered', () => {
    store.pickTool('sticker');
    calls.length = 0;
    store.setSticker('✅');
    expect(calls).toEqual([['sticker', '✅']]);
    expect(JSON.parse((localStorage as unknown as Mem).data.get('ui.draw')!).sticker).toBe('✅');
  });
  it('what Excalidraw reports is ignored before the overlay is ready and while draw mode is shut', () => {
    store.reportDraw('pick', null);
    expect(store.useDraw.getState().tool).toBe('select');
    store.pickTool('pen');
    store.reportDraw('eraser', null); // a shortcut key in Excalidraw
    expect(store.useDraw.getState().tool).toBe('eraser');
    store.registerDraw(null);
    store.reportDraw('pick', null);
    expect(store.useDraw.getState().tool).toBe('eraser');
  });
  it('the last brush, shape, sticker and colours are remembered for next time', async () => {
    store.pickTool('marker');
    store.changeStyle({ stroke: '#1971c2' });
    const saved = (localStorage as unknown as Mem).data.get('ui.draw')!;
    vi.resetModules();
    const again = await import('../src/store/draw');
    expect(again.useDraw.getState()).toMatchObject({ brush: 'marker', open: false, tool: 'select' });
    expect(again.useDraw.getState().style.stroke).toBe('#1971c2');
    expect(JSON.parse(saved).brush).toBe('marker');
  });
});
