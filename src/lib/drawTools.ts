/**
 * The drawing tools as the person sees them (pure): the few things on the rail (brushes, shapes, stickers, fill, eraser) and the one
 * style (colour, fill, size, opacity) that every drawing tool shares, the way Sketchpad (sketch.io) does it. Excalidraw does the drawing;
 * this file only says what each tool means to it, so the rules can be tested without a screen.
 */

export type BrushId = 'pencil' | 'pen' | 'marker' | 'highlighter';
export type ShapeId = 'rectangle' | 'ellipse' | 'diamond' | 'line' | 'arrow';
/** What the person can have in hand. `select` is "no drawing tool": the boxes on the page can be moved and typed in again. `pick` selects what was drawn, to move or restyle it. */
export type DrawToolId = 'select' | 'pick' | BrushId | ShapeId | 'sticker' | 'fill' | 'eraser';

export type FillStyle = 'none' | 'solid' | 'hachure' | 'cross-hatch';

export interface DrawStyle {
  /** The colour of lines and outlines. */
  stroke: string;
  /** The colour inside a shape (`transparent` = none). */
  fill: string;
  fillStyle: FillStyle;
  /** Line width. Shapes draw it in pixels; a freehand brush draws it about four times as wide (Excalidraw's pressure-style stroke), so its sizes are small. */
  size: number;
  /** 10..100 (%). */
  opacity: number;
}

export const DEFAULT_STYLE: DrawStyle = { stroke: '#1e1e1e', fill: 'transparent', fillStyle: 'solid', size: 2, opacity: 100 };

export interface BrushInfo {
  id: BrushId;
  label: string;
  hint: string;
  size: number;
  opacity: number;
  /** The widest and narrowest line this brush is meant for. */
  min: number;
  max: number;
}

export const BRUSHES: readonly BrushInfo[] = [
  { id: 'pencil', label: 'Pencil', hint: 'A thin, sharp line', size: 1, opacity: 100, min: 1, max: 3 },
  { id: 'pen', label: 'Pen', hint: 'A smooth, firm line', size: 2, opacity: 100, min: 1, max: 5 },
  { id: 'marker', label: 'Marker', hint: 'A bold line', size: 4, opacity: 90, min: 2, max: 10 },
  { id: 'highlighter', label: 'Highlighter', hint: 'A wide, see-through stripe over your words', size: 10, opacity: 35, min: 5, max: 20 },
];

export const SHAPES: readonly { id: ShapeId; label: string; hint: string }[] = [
  { id: 'rectangle', label: 'Rectangle', hint: 'Drag to draw a box (hold Shift for a square)' },
  { id: 'ellipse', label: 'Circle', hint: 'Drag to draw an oval (hold Shift for a circle)' },
  { id: 'diamond', label: 'Diamond', hint: 'Drag to draw a diamond' },
  { id: 'line', label: 'Line', hint: 'Drag to draw a straight line' },
  { id: 'arrow', label: 'Arrow', hint: 'Drag to draw an arrow' },
];

export const isBrush = (id: string): id is BrushId => BRUSHES.some((b) => b.id === id);
export const isShape = (id: string): id is ShapeId => SHAPES.some((s) => s.id === id);
export const brushInfo = (id: BrushId): BrushInfo => BRUSHES.find((b) => b.id === id) ?? BRUSHES[0];
/** Shapes that can be filled (a line or an arrow only has an outline). */
export const canFill = (id: DrawToolId): boolean => id === 'rectangle' || id === 'ellipse' || id === 'diamond' || id === 'fill';
export const isDrawing = (id: DrawToolId): boolean => id !== 'select';
/** Tools with a style panel (colour, size…). */
export const hasStyle = (id: DrawToolId): boolean => id !== 'select' && id !== 'eraser';

/** Sixteen colours that work on white and on dark paper, plus black, white and "none". */
export const PALETTE: readonly string[] = [
  '#1e1e1e', '#6b7280', '#e03131', '#f08c00', '#fcc419', '#2f9e44', '#0c8599', '#1971c2',
  '#6741d9', '#c2255c', '#ffffff', '#ffc9c9', '#ffec99', '#b2f2bb', '#a5d8ff', '#d0bfff',
];

/** How much wider than its width setting a freehand stroke is painted (Excalidraw). */
export const FREEDRAW_SCALE = 4.25;

/** Space to keep around the strokes when they are saved as a picture, so the widest stroke's rounded ends are not cut off. */
export const savePadding = (widths: readonly number[]): number => Math.max(16, Math.ceil((Math.max(0, ...widths) * FREEDRAW_SCALE) / 2) + 6);

/** Excalidraw's tool for ours. */
export function excalidrawTool(id: DrawToolId): 'selection' | 'freedraw' | 'rectangle' | 'ellipse' | 'diamond' | 'line' | 'arrow' | 'eraser' {
  if (isBrush(id)) return 'freedraw';
  if (isShape(id)) return id;
  if (id === 'eraser') return 'eraser';
  return 'selection';
}

/** The tool on the rail for what Excalidraw says is active (a keyboard shortcut can change it without the rail being clicked). */
export function toolFor(excalidrawType: string, brush: BrushId, current: DrawToolId): DrawToolId {
  switch (excalidrawType) {
    case 'freedraw': return brush;
    case 'rectangle': case 'ellipse': case 'diamond': case 'line': case 'arrow': return excalidrawType;
    case 'eraser': return 'eraser';
    // Placing a sticker and filling are done by our own tools, which keep Excalidraw on its pointer.
    case 'selection': return current === 'sticker' || current === 'fill' ? current : 'pick';
    default: return current;
  }
}

/** The style a brush starts with: its own width and opacity, the colour kept. */
export function styleForBrush(style: DrawStyle, id: BrushId): DrawStyle {
  const b = brushInfo(id);
  return { ...style, size: b.size, opacity: b.opacity, fill: 'transparent' };
}

/** A colour that is safe to store and hand to Excalidraw: `#rgb`/`#rrggbb` or `transparent`; anything else becomes `fallback`. */
export function cleanColor(v: unknown, fallback: string): string {
  if (v === 'transparent') return v;
  return typeof v === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v) ? v.toLowerCase() : fallback;
}

const clamp = (n: unknown, lo: number, hi: number, fallback: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fallback);

export function cleanStyle(v: unknown): DrawStyle {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const fillStyle: FillStyle = o.fillStyle === 'none' || o.fillStyle === 'hachure' || o.fillStyle === 'cross-hatch' || o.fillStyle === 'solid' ? o.fillStyle : DEFAULT_STYLE.fillStyle;
  return {
    stroke: cleanColor(o.stroke, DEFAULT_STYLE.stroke),
    fill: cleanColor(o.fill, DEFAULT_STYLE.fill),
    fillStyle,
    size: clamp(o.size, 1, 60, DEFAULT_STYLE.size),
    opacity: clamp(o.opacity, 10, 100, DEFAULT_STYLE.opacity),
  };
}

export interface DrawPrefs {
  style: DrawStyle;
  brush: BrushId;
  shape: ShapeId;
  sticker: string;
}

export const DEFAULT_PREFS: DrawPrefs = { style: DEFAULT_STYLE, brush: 'pencil', shape: 'rectangle', sticker: '⭐' };

/** What was remembered, repaired (unreadable, or from a version that had other tools = the defaults). */
export function parsePrefs(raw: string | null): DrawPrefs {
  try {
    const o = JSON.parse(raw ?? '') as Record<string, unknown>;
    return {
      style: cleanStyle(o.style),
      brush: typeof o.brush === 'string' && isBrush(o.brush) ? o.brush : DEFAULT_PREFS.brush,
      shape: typeof o.shape === 'string' && isShape(o.shape) ? o.shape : DEFAULT_PREFS.shape,
      sticker: typeof o.sticker === 'string' && STICKERS.some((g) => g.items.includes(o.sticker as string)) ? (o.sticker as string) : DEFAULT_PREFS.sticker,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

/** What to tell Excalidraw so the next thing drawn looks like `style` (its "current item" settings). */
export function appStatePatch(style: DrawStyle, tool: DrawToolId) {
  const filled = canFill(tool) && style.fill !== 'transparent' && style.fillStyle !== 'none';
  return {
    currentItemStrokeColor: style.stroke,
    currentItemBackgroundColor: filled ? style.fill : 'transparent',
    currentItemFillStyle: style.fillStyle === 'none' ? 'solid' : style.fillStyle,
    currentItemStrokeWidth: style.size,
    currentItemOpacity: style.opacity,
    currentItemStrokeStyle: 'solid' as const,
    currentItemRoughness: 0,
    currentItemRoundness: 'round' as const,
  };
}

/** The fields of one stroke to change so it takes `style` (a text keeps its size; a line has no inside). Only fields that really change are listed. */
export function elementPatch(el: { type: string }, style: DrawStyle, change: Partial<Record<keyof DrawStyle, true>>): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  const t = el.type;
  if (change.stroke) patch.strokeColor = style.stroke;
  if (change.opacity) patch.opacity = style.opacity;
  if (t !== 'text' && change.size) patch.strokeWidth = style.size;
  if (t === 'rectangle' || t === 'ellipse' || t === 'diamond') {
    if (change.fill || change.fillStyle) {
      const none = style.fill === 'transparent' || style.fillStyle === 'none';
      patch.backgroundColor = none ? 'transparent' : style.fill;
      patch.fillStyle = style.fillStyle === 'none' ? 'solid' : style.fillStyle;
    }
  }
  return patch;
}

/** The style a stroke already has, to show in the panel when it is selected. */
export function styleOfElement(el: Record<string, unknown>, fallback: DrawStyle): DrawStyle {
  const fs = el.fillStyle;
  return {
    stroke: cleanColor(el.strokeColor, fallback.stroke),
    fill: cleanColor(el.backgroundColor, 'transparent'),
    fillStyle: fs === 'hachure' || fs === 'cross-hatch' || fs === 'solid' ? fs : fallback.fillStyle,
    size: clamp(el.strokeWidth, 1, 60, fallback.size),
    opacity: clamp(el.opacity, 10, 100, fallback.opacity),
  };
}

/** Pictures to stamp on the page (Sketchpad's "clipart"): plain emoji, in groups, so they need no files and work in every export. */
export const STICKERS: readonly { name: string; items: string[] }[] = [
  { name: 'Marks', items: ['⭐', '✅', '❌', '❗', '❓', '💡', '🔥', '❤️', '👍', '👎', '🎯', '📌'] },
  { name: 'Faces', items: ['😀', '😂', '😍', '🤔', '😎', '😴', '😡', '😭', '🥳', '🙌', '👀', '🤯'] },
  { name: 'Arrows', items: ['➡️', '⬅️', '⬆️', '⬇️', '↗️', '↘️', '🔄', '🔁', '⚠️', '🚫', '➕', '➖'] },
  { name: 'Things', items: ['📅', '⏰', '📎', '✏️', '📚', '💻', '📱', '🔑', '🏠', '🚗', '✈️', '🎁'] },
  { name: 'Nature', items: ['🌞', '🌙', '⛅', '🌧️', '🌈', '🌳', '🌸', '🍎', '☕', '🐶', '🐱', '🐝'] },
];

export const isSticker = (s: string): boolean => STICKERS.some((g) => g.items.includes(s));
/** A sticker's size on the page. */
export const STICKER_PX = 64;
